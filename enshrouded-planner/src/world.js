// Armazenamento dos blocos (voxels), em pedaços (chunks) de 16³, com desfazer/refazer.

export const CHUNK = 16;
const SPAN = 4096;
const OFF = 2048;

export const key = (x, y, z) => ((x + OFF) * SPAN + (y + OFF)) * SPAN + (z + OFF);
export function unkey(k) {
  const z = (k % SPAN) - OFF;
  const t = Math.floor(k / SPAN);
  return [Math.floor(t / SPAN) - OFF, (t % SPAN) - OFF, z];
}

// código de um bloco: material (10 bits) | forma (3 bits) | rotação (2 bits)
export const encode = (m, s, r) => m | (s << 10) | ((r & 3) << 13);
export const decode = (v) => ({ m: v & 1023, s: (v >> 10) & 7, r: (v >> 13) & 3 });

const ckey = (cx, cy, cz) => `${cx},${cy},${cz}`;

export class World {
  constructor() {
    this.cells = new Map();
    this.chunks = new Map(); // chave do chunk -> Set de chaves de blocos
    this.dirty = new Set();
    this.undoStack = [];
    this.redoStack = [];
    this.onChange = null;
  }

  get size() { return this.cells.size; }
  get(x, y, z) { return this.cells.get(key(x, y, z)); }

  _set(x, y, z, v) {
    const k = key(x, y, z);
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), cz = Math.floor(z / CHUNK);
    const ck = ckey(cx, cy, cz);
    if (v === undefined) {
      this.cells.delete(k);
      const set = this.chunks.get(ck);
      if (set) { set.delete(k); if (!set.size) this.chunks.delete(ck); }
    } else {
      this.cells.set(k, v);
      let set = this.chunks.get(ck);
      if (!set) this.chunks.set(ck, (set = new Set()));
      set.add(k);
    }
    this.dirty.add(ck);
    // vizinhos precisam refazer as faces escondidas
    const lx = x - cx * CHUNK, ly = y - cy * CHUNK, lz = z - cz * CHUNK;
    if (lx === 0) this.dirty.add(ckey(cx - 1, cy, cz));
    if (lx === CHUNK - 1) this.dirty.add(ckey(cx + 1, cy, cz));
    if (ly === 0) this.dirty.add(ckey(cx, cy - 1, cz));
    if (ly === CHUNK - 1) this.dirty.add(ckey(cx, cy + 1, cz));
    if (lz === 0) this.dirty.add(ckey(cx, cy, cz - 1));
    if (lz === CHUNK - 1) this.dirty.add(ckey(cx, cy, cz + 1));
  }

  // edits: [{x,y,z,v}] onde v undefined = apagar. Vira uma única ação de desfazer.
  apply(edits, record = true) {
    const ops = [];
    const seen = new Map();
    for (const e of edits) seen.set(key(e.x, e.y, e.z), e); // o último vence
    for (const [k, e] of seen) {
      const before = this.cells.get(k);
      if (before === e.v) continue;
      ops.push({ x: e.x, y: e.y, z: e.z, before, after: e.v });
      this._set(e.x, e.y, e.z, e.v);
    }
    if (record && ops.length) {
      this.undoStack.push(ops);
      if (this.undoStack.length > 300) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    if (ops.length && this.onChange) this.onChange();
    return ops.length;
  }

  undo() {
    const ops = this.undoStack.pop();
    if (!ops) return false;
    for (const o of ops) this._set(o.x, o.y, o.z, o.before);
    this.redoStack.push(ops);
    if (this.onChange) this.onChange();
    return true;
  }

  redo() {
    const ops = this.redoStack.pop();
    if (!ops) return false;
    for (const o of ops) this._set(o.x, o.y, o.z, o.after);
    this.undoStack.push(ops);
    if (this.onChange) this.onChange();
    return true;
  }

  clear() {
    for (const ck of this.chunks.keys()) this.dirty.add(ck);
    this.cells.clear();
    this.chunks.clear();
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    if (this.onChange) this.onChange();
  }

  takeDirty() {
    const d = [...this.dirty];
    this.dirty.clear();
    return d;
  }

  chunkCells(ck) { return this.chunks.get(ck); }

  bounds() {
    if (!this.cells.size) return null;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const k of this.cells.keys()) {
      const p = unkey(k);
      for (let i = 0; i < 3; i++) { if (p[i] < min[i]) min[i] = p[i]; if (p[i] > max[i]) max[i] = p[i]; }
    }
    return { min, max };
  }
}
