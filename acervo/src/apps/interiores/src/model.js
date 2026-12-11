// Núcleo sem DOM: ambientes, itens, geometria, verificações e orçamento.
// Coordenadas em metros. Origem no canto superior esquerdo do ambiente,
// x para a direita, y para baixo (como na planta). rot em graus, sentido horário.
// Com rot = 0 a frente do móvel aponta para +y (para dentro do ambiente se ele
// estiver encostado na parede de cima).
import { CATALOG_BY_ID, SHAPE_IDS } from './data/catalog.js';

export const WALL_T = 0.15; // espessura das paredes
export const WALL_NAMES = ['superior', 'direita', 'inferior', 'esquerda'];
export const STATUS = { planned: 'Planejado', bought: 'Comprado' };

let seq = 0;
export const uid = (p = 'i') => `${p}${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

const num = (v, def, min = -Infinity, max = Infinity) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};
const str = (v, def = '') => (typeof v === 'string' ? v : def);
const color = (v, def) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : def);

// ---------- Criação ----------

export function createRoom(name = 'Ambiente', w = 4, l = 3.5) {
  return {
    id: uid('r'), name, width: w, length: l, height: 2.7,
    floorColor: '#c9a77c', wallColor: '#f4f1ea',
    floorPrice: 0, paintPrice: 0, items: [], extras: [],
  };
}

// src: id do catálogo ou um modelo (ex.: um item de "Meus móveis").
export function createItem(src, room, x, y) {
  const c = typeof src === 'string' ? CATALOG_BY_ID.get(src) : src;
  if (!c) throw new Error(`Item de catálogo desconhecido: ${src}`);
  const it = {
    id: uid('i'), catalogId: c.id, name: c.name, shape: c.shape,
    x: x ?? room.width / 2, y: y ?? room.length / 2, rot: 0,
    w: c.w, d: c.d, h: c.h, elev: c.elev || 0, color: c.color,
    price: c.price || 0, status: 'planned', store: c.store || '', notes: '',
    opening: !!c.opening, flip: false,
  };
  if (it.opening) snapOpening(room, it, it.x, it.y);
  return it;
}

// Modelo de "Meus móveis" a partir de dados soltos (formulário, item ou arquivo).
export function makeCustom(raw) {
  return {
    id: str(raw.id) && raw.id.startsWith('u') ? raw.id : uid('u'),
    name: str(raw.name).trim() || 'Meu móvel',
    shape: SHAPE_IDS.has(raw.shape) ? raw.shape : 'cabinet',
    w: num(raw.w, 1, 0.02, 20), d: num(raw.d, 0.5, 0.01, 20), h: num(raw.h, 0.75, 0.005, 10),
    elev: num(raw.elev, 0, 0, 10), color: color(raw.color, '#a27d58'),
    price: num(raw.price, 0, 0), store: str(raw.store), custom: true,
  };
}

export function createProject() {
  const r = createRoom('Sala de estar', 4.6, 3.8);
  r.floorColor = '#c9a77c';
  const add = (id, x, y, rot = 0, patch = {}) => {
    const it = createItem(id, r, x, y);
    Object.assign(it, { rot }, patch);
    if (it.opening) snapOpening(r, it, x, y);
    r.items.push(it);
    return it;
  };
  add('porta', 4.0, 3.8);
  add('janelagrande', 0, 1.7);
  add('tapete', 2.3, 1.75);
  add('sofa3', 2.3, 2.95, 180);
  add('mesacentro', 2.3, 1.75);
  add('poltrona', 0.75, 1.7, 270);
  add('rack', 2.3, 0.25);
  add('tv55', 2.3, 0.2, 0, { elev: 0.55 });
  add('planta', 4.25, 0.35);
  add('luminaria', 0.35, 3.45);
  r.extras.push({ id: uid('e'), desc: 'Iluminação (spots e instalação)', value: 800, status: 'planned' });
  return { version: 1, name: 'Meu apartamento', budgetGoal: 25000, activeRoom: r.id, rooms: [r], custom: [] };
}

// ---------- Geometria ----------

export function corners(it) {
  const t = (it.rot * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const hw = it.w / 2, hd = it.d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, ly]) => [it.x + lx * c - ly * s, it.y + lx * s + ly * c]);
}

export function bounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1 };
}

// Converte um ponto do mundo para o sistema local do item.
export function toLocal(it, px, py) {
  const t = (-it.rot * Math.PI) / 180, dx = px - it.x, dy = py - it.y;
  return [dx * Math.cos(t) - dy * Math.sin(t), dx * Math.sin(t) + dy * Math.cos(t)];
}

export function containsPoint(it, px, py) {
  const [lx, ly] = toLocal(it, px, py);
  return Math.abs(lx) <= it.w / 2 && Math.abs(ly) <= it.d / 2;
}

// Teorema do eixo separador. Retorna a menor penetração (0 se não há sobreposição).
export function overlapDepth(a, b) {
  let min = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
      const proj = (p) => p.map(([x, y]) => x * nx + y * ny);
      const pa = proj(a), pb = proj(b);
      const o = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
      if (o <= 0) return 0;
      min = Math.min(min, o);
    }
  }
  return min;
}

export const wallLength = (room, wall) => (wall % 2 === 0 ? room.width : room.length);

// Encaixa uma porta/janela na parede mais próxima do ponto (px, py).
export function snapOpening(room, it, px, py) {
  const W = room.width, L = room.length;
  const d = [Math.abs(py), Math.abs(W - px), Math.abs(L - py), Math.abs(px)];
  const wall = d.indexOf(Math.min(...d));
  const len = wallLength(room, wall);
  const half = Math.min(it.w / 2, len / 2);
  const pos = Math.min(len - half, Math.max(half, wall % 2 === 0 ? px : py));
  it.wall = wall;
  it.rot = wall * 90;
  it.d = WALL_T;
  if (wall === 0) { it.x = pos; it.y = 0; }
  if (wall === 1) { it.x = W; it.y = pos; }
  if (wall === 2) { it.x = pos; it.y = L; }
  if (wall === 3) { it.x = 0; it.y = pos; }
  return it;
}

export const openingPos = (it) => (it.wall % 2 === 0 ? it.x : it.y);

// Recoloca as aberturas depois de mudar o tamanho do ambiente.
export function resnapOpenings(room) {
  for (const it of room.items) {
    if (!it.opening) continue;
    const px = it.wall === 1 ? room.width : it.wall === 3 ? 0 : it.x;
    const py = it.wall === 2 ? room.length : it.wall === 0 ? 0 : it.y;
    const wall = it.wall;
    snapOpening(room, it, px, py);
    if (it.wall !== wall) { // força a mesma parede
      it.wall = wall; it.rot = wall * 90;
      const len = wallLength(room, wall), pos = Math.min(len - it.w / 2, Math.max(it.w / 2, openingPos(it)));
      if (wall === 0) { it.x = pos; it.y = 0; }
      if (wall === 1) { it.x = room.width; it.y = pos; }
      if (wall === 2) { it.x = pos; it.y = room.length; }
      if (wall === 3) { it.x = 0; it.y = pos; }
    }
  }
}

// Pedaços sólidos das paredes, descontando portas e janelas.
// Cada pedaço: { wall, from, to, bottom, top } medido ao longo da parede.
export function wallSegments(room) {
  const out = [];
  for (let wall = 0; wall < 4; wall++) {
    const len = wallLength(room, wall), H = room.height;
    const ops = room.items.filter((i) => i.opening && i.wall === wall)
      .map((i) => ({ a: Math.max(0, openingPos(i) - i.w / 2), b: Math.min(len, openingPos(i) + i.w / 2), lo: i.elev, hi: Math.min(H, i.elev + i.h) }))
      .sort((p, q) => p.a - q.a);
    let cur = 0;
    for (const o of ops) {
      if (o.a > cur) out.push({ wall, from: cur, to: o.a, bottom: 0, top: H });
      const a = Math.max(o.a, cur);
      if (o.b > a) {
        if (o.lo > 0) out.push({ wall, from: a, to: o.b, bottom: 0, top: o.lo });
        if (o.hi < H) out.push({ wall, from: a, to: o.b, bottom: o.hi, top: H });
      }
      cur = Math.max(cur, o.b);
    }
    if (cur < len) out.push({ wall, from: cur, to: len, bottom: 0, top: H });
  }
  return out;
}

// Área de giro da porta (dentro do ambiente), como polígono.
export function doorSwing(it) {
  if (it.shape !== 'door' && it.shape !== 'door2') return null;
  const depth = it.shape === 'door2' ? it.w / 2 : it.w;
  const probe = { x: it.x, y: it.y, rot: it.rot, w: it.w, d: 0 };
  // centro deslocado para dentro do ambiente (frente local = +y)
  const t = (it.rot * Math.PI) / 180;
  probe.x = it.x - Math.sin(t) * (depth / 2 + 0.01);
  probe.y = it.y + Math.cos(t) * (depth / 2 + 0.01);
  probe.d = depth;
  return corners(probe);
}

// ---------- Verificações ----------

const isFlat = (it) => it.shape === 'rug' || it.h <= 0.02;
const vOverlap = (a, b) => Math.min(a.elev + a.h, b.elev + b.h) - Math.max(a.elev, b.elev) > 0.01;

export function checkRoom(room) {
  const issues = new Map();
  const add = (id, msg) => { if (!issues.has(id)) issues.set(id, []); issues.get(id).push(msg); };
  const tol = 0.01;
  const solids = room.items.filter((i) => !i.opening && !isFlat(i));

  for (const it of room.items) {
    if (it.opening) {
      if (it.elev + it.h > room.height + tol) add(it.id, 'Mais alta que o pé-direito');
      continue;
    }
    const b = bounds(corners(it));
    if (b.x0 < -tol || b.y0 < -tol || b.x1 > room.width + tol || b.y1 > room.length + tol) add(it.id, 'Fora do ambiente');
    if (it.elev + it.h > room.height + tol) add(it.id, 'Mais alto que o pé-direito');
  }
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i], b = solids[j];
      if (!vOverlap(a, b)) continue;
      if (overlapDepth(corners(a), corners(b)) > tol) {
        add(a.id, `Encosta em: ${b.name}`);
        add(b.id, `Encosta em: ${a.name}`);
      }
    }
  }
  const ops = room.items.filter((i) => i.opening);
  for (const door of ops) {
    const sw = doorSwing(door);
    if (sw) {
      for (const s of solids) {
        if (s.elev < 2.0 && overlapDepth(sw, corners(s)) > tol) {
          add(s.id, `Bloqueia a abertura: ${door.name}`);
          add(door.id, `Abertura bloqueada por: ${s.name}`);
        }
      }
    }
  }
  for (let i = 0; i < ops.length; i++) {
    for (let j = i + 1; j < ops.length; j++) {
      const a = ops[i], b = ops[j];
      if (a.wall !== b.wall) continue;
      const gap = Math.abs(openingPos(a) - openingPos(b)) - (a.w + b.w) / 2;
      if (gap < -tol && vOverlap(a, b)) { add(a.id, `Sobrepõe: ${b.name}`); add(b.id, `Sobrepõe: ${a.name}`); }
    }
  }
  return issues;
}

// Procura um lugar livre perto do centro para um item novo (espiral de 10 em 10 cm).
export function findFreeSpot(room, it) {
  const others = room.items.filter((o) => o !== it && !o.opening && !isFlat(o) && vOverlap(o, it));
  const fits = (x, y) => {
    const probe = { ...it, x, y }, b = bounds(corners(probe));
    if (b.x0 < 0 || b.y0 < 0 || b.x1 > room.width || b.y1 > room.length) return false;
    return others.every((o) => overlapDepth(corners(probe), corners(o)) <= 0.001);
  };
  const cx = room.width / 2, cy = room.length / 2, step = 0.1;
  const maxR = Math.ceil(Math.max(room.width, room.length) / step);
  for (let r = 0; r <= maxR; r++) {
    for (let i = -r; i <= r; i++) {
      for (const [dx, dy] of [[i, -r], [i, r], [-r, i], [r, i]]) {
        const x = Math.round((cx + dx * step) * 100) / 100, y = Math.round((cy + dy * step) * 100) / 100;
        if (fits(x, y)) return [x, y];
      }
    }
  }
  return null;
}

// ---------- Medidas ----------

export const floorArea = (room) => room.width * room.length;
export const openingsArea = (room) => room.items.filter((i) => i.opening).reduce((s, i) => s + i.w * Math.min(i.h, room.height - i.elev), 0);
export const wallArea = (room) => Math.max(0, 2 * (room.width + room.length) * room.height - openingsArea(room));

// Distâncias livres do item até as paredes (pela caixa envolvente).
export function clearances(room, it) {
  const b = bounds(corners(it));
  return { left: b.x0, top: b.y0, right: room.width - b.x1, bottom: room.length - b.y1, box: b };
}

// ---------- Orçamento ----------

export function roomBudget(room) {
  const lines = [];
  for (const it of room.items) {
    if (!(it.price > 0)) continue;
    lines.push({ kind: 'item', id: it.id, desc: it.name, value: it.price, status: it.status, store: it.store || '' });
  }
  if (room.floorPrice > 0) lines.push({ kind: 'floor', id: `${room.id}-floor`, desc: `Piso (${fmtNum(floorArea(room))} m²)`, value: round2(floorArea(room) * room.floorPrice), status: room.floorStatus || 'planned', store: '' });
  if (room.paintPrice > 0) lines.push({ kind: 'paint', id: `${room.id}-paint`, desc: `Pintura (${fmtNum(wallArea(room))} m²)`, value: round2(wallArea(room) * room.paintPrice), status: room.paintStatus || 'planned', store: '' });
  for (const e of room.extras) if (e.value > 0 || e.desc) lines.push({ kind: 'extra', id: e.id, desc: e.desc || 'Outro custo', value: e.value || 0, status: e.status, store: '' });
  const total = lines.reduce((s, l) => s + l.value, 0);
  const bought = lines.filter((l) => l.status === 'bought').reduce((s, l) => s + l.value, 0);
  return { room, lines, total, bought, pending: total - bought };
}

export function projectBudget(project) {
  const rooms = project.rooms.map(roomBudget);
  const total = rooms.reduce((s, r) => s + r.total, 0);
  const bought = rooms.reduce((s, r) => s + r.bought, 0);
  return { rooms, total, bought, pending: total - bought, goal: project.budgetGoal || 0 };
}

const round2 = (n) => Math.round(n * 100) / 100;
export const fmtNum = (n, d = 2) => n.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtBRL = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function budgetCSV(project) {
  const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = [['Ambiente', 'Item', 'Valor (R$)', 'Situação', 'Loja/link'].map(esc).join(';')];
  const b = projectBudget(project);
  for (const r of b.rooms) {
    for (const l of r.lines) rows.push([r.room.name, l.desc, fmtNum(l.value), STATUS[l.status] || l.status, l.store].map(esc).join(';'));
  }
  rows.push(['', 'TOTAL', fmtNum(b.total), '', ''].map(esc).join(';'));
  rows.push(['', 'Já comprado', fmtNum(b.bought), '', ''].map(esc).join(';'));
  rows.push(['', 'Falta', fmtNum(b.pending), '', ''].map(esc).join(';'));
  return '﻿' + rows.join('\r\n');
}

// ---------- Salvar / abrir ----------

export const serialize = (project) => JSON.stringify(project);

export function deserialize(text) {
  const raw = typeof text === 'string' ? JSON.parse(text) : text;
  if (!raw || !Array.isArray(raw.rooms)) throw new Error('Arquivo de projeto inválido');
  const rooms = raw.rooms.map((r) => {
    const room = {
      id: str(r.id) || uid('r'), name: str(r.name, 'Ambiente'),
      width: num(r.width, 4, 0.5, 50), length: num(r.length, 3.5, 0.5, 50), height: num(r.height, 2.7, 1.8, 10),
      floorColor: color(r.floorColor, '#c9a77c'), wallColor: color(r.wallColor, '#f4f1ea'),
      floorPrice: num(r.floorPrice, 0, 0), paintPrice: num(r.paintPrice, 0, 0),
      floorStatus: r.floorStatus === 'bought' ? 'bought' : 'planned', paintStatus: r.paintStatus === 'bought' ? 'bought' : 'planned',
      items: [], extras: [],
    };
    for (const i of Array.isArray(r.items) ? r.items : []) {
      const c = CATALOG_BY_ID.get(i.catalogId);
      const it = {
        id: str(i.id) || uid('i'), catalogId: str(i.catalogId, 'custom'), name: str(i.name, c?.name || 'Item'),
        shape: SHAPE_IDS.has(i.shape) || (c && c.shape === i.shape) ? i.shape : c?.shape || 'cabinet',
        x: num(i.x, room.width / 2), y: num(i.y, room.length / 2), rot: num(i.rot, 0) % 360,
        w: num(i.w, c?.w ?? 1, 0.02, 20), d: num(i.d, c?.d ?? 1, 0.01, 20), h: num(i.h, c?.h ?? 1, 0.005, 10),
        elev: num(i.elev, 0, 0, 10), color: color(i.color, c?.color || '#cccccc'),
        price: num(i.price, 0, 0), status: i.status === 'bought' ? 'bought' : 'planned',
        store: str(i.store), notes: str(i.notes), opening: !!(c?.opening ?? i.opening), flip: !!i.flip,
      };
      if (it.opening) { it.wall = num(i.wall, 0, 0, 3) | 0; snapOpening(room, it, it.x, it.y); }
      room.items.push(it);
    }
    for (const e of Array.isArray(r.extras) ? r.extras : []) {
      room.extras.push({ id: str(e.id) || uid('e'), desc: str(e.desc), value: num(e.value, 0, 0), status: e.status === 'bought' ? 'bought' : 'planned' });
    }
    return room;
  });
  if (!rooms.length) rooms.push(createRoom('Sala'));
  const active = rooms.some((r) => r.id === raw.activeRoom) ? raw.activeRoom : rooms[0].id;
  const custom = (Array.isArray(raw.custom) ? raw.custom : []).map(makeCustom);
  return { version: 1, name: str(raw.name, 'Projeto'), budgetGoal: num(raw.budgetGoal, 0, 0), activeRoom: active, rooms, custom };
}
