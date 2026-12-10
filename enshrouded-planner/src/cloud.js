// Projetos salvos na conta do claude.ai (capacidade "db" do artifact).
// Cada pessoa tem uma área privada em data/users/<id>. Cada projeto é um
// documento de resumo + pedaços (chunks) com os blocos compactados, porque
// um documento aceita no máximo 256 KiB.

import { strideOf } from './storage.js';

// ---------- compactação (pura, testada em tests/) ----------
// Os blocos viram "corridas" ao longo do eixo x: blocos vizinhos iguais
// formam uma corrida só. Cada corrida ocupa 10 bytes (formato 2):
// x, y, z (int16), comprimento, material, forma*4+rotação, construção (uint8).
// O formato 1 (9 bytes, sem construção) ainda é lido.
const REC = 10;
const CHUNK_RUNS = 18000; // ~162 KB binários, ~216 KB em base64 por pedaço
export const MAX_CHUNKS = 40;

export function packCells(cells) {
  const n = Math.floor(cells.length / 7);
  const idx = Array.from({ length: n }, (_, i) => i * 7);
  idx.sort((a, b) => cells[a + 1] - cells[b + 1] || cells[a + 2] - cells[b + 2] || cells[a] - cells[b]);
  const runs = [];
  let cur = null;
  for (const i of idx) {
    const [x, y, z, m, s, r, b] = cells.slice(i, i + 7);
    const sr = s * 4 + r;
    if (cur && cur.y === y && cur.z === z && cur.x + cur.len === x && cur.m === m && cur.sr === sr && cur.b === b && cur.len < 255) { cur.len++; continue; }
    cur = { x, y, z, len: 1, m, sr, b };
    runs.push(cur);
  }
  const parts = [];
  for (let p = 0; p < runs.length || p === 0; p += CHUNK_RUNS) {
    const slice = runs.slice(p, p + CHUNK_RUNS);
    const buf = new DataView(new ArrayBuffer(slice.length * REC));
    slice.forEach((r, j) => {
      const o = j * REC;
      buf.setInt16(o, r.x); buf.setInt16(o + 2, r.y); buf.setInt16(o + 4, r.z);
      buf.setUint8(o + 6, r.len); buf.setUint8(o + 7, r.m); buf.setUint8(o + 8, r.sr); buf.setUint8(o + 9, r.b);
    });
    parts.push(toB64(new Uint8Array(buf.buffer)));
    if (!runs.length) break;
  }
  return parts;
}

export function unpackCells(parts, fmt = 2) {
  const REC = fmt >= 2 ? 10 : 9;
  const cells = [];
  for (const p of parts) {
    const bytes = fromB64(p);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let o = 0; o + REC <= bytes.length; o += REC) {
      const x = dv.getInt16(o), y = dv.getInt16(o + 2), z = dv.getInt16(o + 4);
      const len = dv.getUint8(o + 6), m = dv.getUint8(o + 7), sr = dv.getUint8(o + 8), b = REC === 10 ? dv.getUint8(o + 9) : 1;
      for (let k = 0; k < len; k++) cells.push(x + k, y, z, m, sr >> 2, sr & 3, b);
    }
  }
  return cells;
}

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// Nome do projeto -> id de documento válido (letras, números, _ e -).
export function projectId(name) {
  const bytes = new TextEncoder().encode(name);
  return 'p_' + toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const CURRENT_ID = 'atual';

// ---------- conexão ----------
const LOAD_TIMEOUT = 10000;
const withTimeout = (p, ms = LOAD_TIMEOUT) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), ms))]);

export async function connectCloud() {
  if (!window.claude?.use) return null;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return null;
    const uid = await user.id();
    if (!uid) return null;
    return new Cloud(db, uid);
  } catch { return null; }
}

export class Cloud {
  constructor(db, uid) {
    this.db = db;
    this.col = db.collection('data/users/' + uid);
    this.uid = uid;
    this.queue = new Map(); // uma gravação por vez em cada projeto
  }

  meta(id) { return this.col.doc(id); }
  chunk(id, i) { return this.col.doc(id).collection('chunks').doc(String(i)); }

  async list() {
    const snap = await withTimeout(this.col.where('kind', '==', 'project').get());
    return snap.docs.map((d) => ({ ...d.data(), id: d.id }))
      .map(({ name, savedAt, blocks, id }) => ({ name, savedAt, blocks, id }))
      .sort((a, b) => b.savedAt - a.savedAt);
  }

  // Lê um projeto completo no formato de storage.serialize (ou null se não existir).
  async load(id) {
    const m = await withTimeout(this.meta(id).get());
    if (!m.exists) return { found: false, fromCache: m.metadata?.fromCache };
    const meta = m.data();
    const parts = await withTimeout(Promise.all(Array.from({ length: meta.chunks }, (_, i) => this.chunk(id, i).get())));
    if (parts.some((p) => !p.exists || p.data().gen !== meta.gen)) throw { code: 'incomplete' };
    const { kind, chunks, gen, fmt, ...rest } = meta;
    return { found: true, data: { ...rest, v: 2, cells: unpackCells(parts.map((p) => p.data().b), fmt || 1) } };
  }

  // Grava; se já houver gravação em andamento deste id, guarda só a mais nova.
  save(id, data, kind = 'project') {
    let q = this.queue.get(id);
    if (!q) { q = { running: null, next: null }; this.queue.set(id, q); }
    return new Promise((resolve, reject) => {
      if (q.next) q.next.resolve(false); // substituída por uma mais nova
      q.next = { data, kind, resolve, reject };
      if (!q.running) this._drain(id, q);
    });
  }

  async _drain(id, q) {
    while (q.next) {
      const job = q.next; q.next = null;
      q.running = this._write(id, job.data, job.kind);
      try { await q.running; job.resolve(true); } catch (e) { job.reject(e); }
      q.running = null;
    }
  }

  async _write(id, data, kind) {
    let { cells, ...rest } = data;
    if (strideOf(data) === 6) { // projeto antigo: põe tudo na construção 1
      const c7 = [];
      for (let i = 0; i + 6 <= cells.length; i += 6) c7.push(...cells.slice(i, i + 6), 1);
      cells = c7;
    }
    const parts = packCells(cells || []);
    if (parts.length > MAX_CHUNKS) throw { code: 'too_big' };
    const old = await this.meta(id).get().catch(() => null);
    const oldChunks = old?.exists ? old.data().chunks || 0 : 0;
    const gen = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    for (let i = 0; i < parts.length; i++) await retry(() => this.chunk(id, i).set({ gen, b: parts[i] }));
    await retry(() => this.meta(id).set(clean({ ...rest, kind, gen, fmt: 2, v: 2, chunks: parts.length, blocks: (cells?.length || 0) / 7 })));
    for (let i = parts.length; i < oldChunks; i++) await this.chunk(id, i).delete().catch(() => {});
  }

  async remove(id) {
    const old = await this.meta(id).get();
    const n = old.exists ? old.data().chunks || 0 : 0;
    await retry(() => this.meta(id).delete());
    for (let i = 0; i < n; i++) await this.chunk(id, i).delete().catch(() => {});
  }
}

// Tira valores undefined (o banco só aceita JSON).
const clean = (o) => JSON.parse(JSON.stringify(o));

async function retry(fn) {
  try { return await fn(); } catch (e) {
    if (e?.code !== 'unavailable') throw e;
    await new Promise((r) => setTimeout(r, 400 + Math.random() * 800));
    return fn();
  }
}

export function cloudError(e) {
  switch (e?.code) {
    case 'too_big': return 'o projeto é grande demais para a conta';
    case 'quota_exceeded': return 'o espaço da conta para este planejador está cheio; exclua projetos antigos';
    case 'timeout': case 'unavailable': return 'sem resposta do servidor; tente de novo em instantes';
    case 'incomplete': return 'o projeto está sendo salvo por outro PC agora; tente de novo';
    case 'invalid_argument': case 'not_granted': case 'revoked': return 'sua conta não permite salvar aqui';
    default: return 'erro ao acessar a conta';
  }
}
