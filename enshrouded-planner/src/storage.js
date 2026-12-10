// Salvar/abrir projetos no navegador (localStorage). Materiais são gravados pelo id.
import { MATERIALS, MAT_INDEX } from './data/materials.js';
import { encode, decode, unkey } from './world.js';

const PREFIX = 'enshrouded-planner:v1:';
const CURRENT = PREFIX + 'current';
const LIST = PREFIX + 'projects';

function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }

export function serialize(world, meta) {
  const used = new Map();
  const cells = [];
  for (const [k, v] of world.cells) {
    const { m, s, r } = decode(v);
    const id = MATERIALS[m]?.id || MATERIALS[0].id;
    if (!used.has(id)) used.set(id, used.size);
    cells.push(...unkey(k), used.get(id), s, r);
  }
  return { v: 1, ...meta, mats: [...used.keys()], cells, savedAt: Date.now() };
}

export function deserialize(data, world) {
  world.clear();
  if (!data || !Array.isArray(data.cells)) return null;
  const map = (data.mats || []).map((id) => MAT_INDEX.get(id) ?? 0);
  const edits = [];
  for (let i = 0; i + 5 < data.cells.length; i += 6) {
    const [x, y, z, m, s, r] = data.cells.slice(i, i + 6);
    edits.push({ x, y, z, v: encode(map[m] ?? 0, s, r) });
  }
  world.apply(edits, false);
  const { cells, mats, ...meta } = data;
  return meta;
}

export const saveCurrent = (data) => write(CURRENT, data);
export const loadCurrent = () => read(CURRENT);

// Cada projeto fica numa chave própria (evita estourar o limite de uma chave só);
// o índice guarda nome, data e quantidade de blocos.
const INDEX = PREFIX + 'index';
const pkey = (name) => PREFIX + 'p:' + name;

function index() {
  let idx = read(INDEX);
  if (idx) return idx;
  idx = {};
  const old = read(LIST); // formato antigo: todos os projetos numa chave
  if (old) {
    for (const [name, d] of Object.entries(old)) if (write(pkey(name), d)) idx[name] = { savedAt: d.savedAt, blocks: (d.cells?.length || 0) / 6 };
    try { localStorage.removeItem(LIST); } catch {}
  }
  write(INDEX, idx);
  return idx;
}

export function listProjects() {
  return Object.entries(index()).map(([name, m]) => ({ name, ...m })).sort((a, b) => b.savedAt - a.savedAt);
}
export function saveProject(name, data) {
  if (!write(pkey(name), data)) return false;
  const idx = index();
  idx[name] = { savedAt: data.savedAt, blocks: data.cells.length / 6 };
  return write(INDEX, idx);
}
export function loadProject(name) { return read(pkey(name)); }
export function deleteProject(name) {
  try { localStorage.removeItem(pkey(name)); } catch {}
  const idx = index();
  delete idx[name];
  return write(INDEX, idx);
}
