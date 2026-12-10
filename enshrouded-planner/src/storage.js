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

export function listProjects() {
  const all = read(LIST) || {};
  return Object.entries(all).map(([name, d]) => ({ name, savedAt: d.savedAt, blocks: (d.cells?.length || 0) / 6 })).sort((a, b) => b.savedAt - a.savedAt);
}
export function saveProject(name, data) { const all = read(LIST) || {}; all[name] = data; return write(LIST, all); }
export function loadProject(name) { return (read(LIST) || {})[name] || null; }
export function deleteProject(name) { const all = read(LIST) || {}; delete all[name]; return write(LIST, all); }
