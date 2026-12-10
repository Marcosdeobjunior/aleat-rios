// Transforma blocos em triângulos (sem depender do three.js), escondendo faces encostadas.
import { S, VOXEL_M } from './data/shapes.js';
import { decode, unkey } from './world.js';

const DIRS = {
  px: [1, 0, 0], nx: [-1, 0, 0], py: [0, 1, 0], ny: [0, -1, 0], pz: [0, 0, 1], nz: [0, 0, -1],
};
const OPP = { px: 'nx', nx: 'px', py: 'ny', ny: 'py', pz: 'nz', nz: 'pz' };

// Faces de cada forma com r=0, em coordenadas do cubo unitário.
const Q = (...v) => v;
const BASE = {
  [S.CUBE]: {
    full: ['px', 'nx', 'py', 'ny', 'pz', 'nz'],
    center: [0.5, 0.5, 0.5],
    faces: [
      { dir: 'px', v: Q([1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]) },
      { dir: 'nx', v: Q([0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]) },
      { dir: 'py', v: Q([0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]) },
      { dir: 'ny', v: Q([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]) },
      { dir: 'pz', v: Q([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]) },
      { dir: 'nz', v: Q([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]) },
    ],
  },
  [S.WEDGE]: {
    full: ['ny', 'nz'],
    center: [0.5, 0.33, 0.33],
    faces: [
      { dir: 'ny', v: Q([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]) },
      { dir: 'nz', v: Q([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]) },
      { dir: 'nx', v: Q([0, 0, 0], [0, 0, 1], [0, 1, 0]) },
      { dir: 'px', v: Q([1, 0, 0], [1, 1, 0], [1, 0, 1]) },
      { dir: null, v: Q([0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 0]) },
    ],
  },
  [S.OUTER]: {
    full: ['ny'],
    center: [0.35, 0.25, 0.35],
    faces: [
      { dir: 'ny', v: Q([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]) },
      { dir: 'nz', v: Q([0, 0, 0], [0, 1, 0], [1, 0, 0]) },
      { dir: 'nx', v: Q([0, 0, 0], [0, 0, 1], [0, 1, 0]) },
      { dir: null, v: Q([0, 1, 0], [1, 0, 1], [1, 0, 0]) },
      { dir: null, v: Q([0, 1, 0], [0, 0, 1], [1, 0, 1]) },
    ],
  },
  [S.INNER]: {
    full: ['ny', 'nz', 'nx'],
    center: [0.4, 0.4, 0.4],
    faces: [
      { dir: 'ny', v: Q([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]) },
      { dir: 'nz', v: Q([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]) },
      { dir: 'nx', v: Q([0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]) },
      { dir: 'pz', v: Q([0, 0, 1], [1, 0, 1], [0, 1, 1]) },
      { dir: 'px', v: Q([1, 0, 0], [1, 1, 0], [1, 0, 1]) },
      { dir: null, v: Q([0, 1, 0], [0, 1, 1], [1, 0, 1]) },
      { dir: null, v: Q([0, 1, 0], [1, 0, 1], [1, 1, 0]) },
    ],
  },
};

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// gira um ponto do cubo unitário 90° (mesma convenção de rotateStamp): (x,z) -> (1-z, x)
const rotP = (p) => [1 - p[2], p[1], p[0]];
const rotV = (d) => [-d[2], d[1], d[0]];
const dirName = (v) => Object.keys(DIRS).find((k) => DIRS[k][0] === v[0] && DIRS[k][1] === v[1] && DIRS[k][2] === v[2]);

// Pré-calcula formas × rotações: triângulos com normal para fora.
const SHAPES = {};
for (const s of Object.keys(BASE)) {
  SHAPES[s] = [];
  for (let r = 0; r < 4; r++) {
    const b = BASE[s];
    let center = b.center;
    for (let i = 0; i < r; i++) center = rotP(center);
    const faces = b.faces.map((f) => {
      let verts = f.v, dir = f.dir ? DIRS[f.dir] : null;
      for (let i = 0; i < r; i++) { verts = verts.map(rotP); if (dir) dir = rotV(dir); }
      const fc = verts.reduce((a, p) => [a[0] + p[0] / verts.length, a[1] + p[1] / verts.length, a[2] + p[2] / verts.length], [0, 0, 0]);
      let n = norm(cross(sub(verts[1], verts[0]), sub(verts[2], verts[0])));
      const want = dir || (dot(n, sub(fc, center)) >= 0 ? n : n.map((x) => -x));
      if (dot(n, want) < 0) { verts = [...verts].reverse(); n = n.map((x) => -x); }
      const tris = verts.length === 4 ? [[verts[0], verts[1], verts[2]], [verts[0], verts[2], verts[3]]] : [verts];
      return { dir: dir ? dirName(dir) : null, n, tris };
    });
    let full = b.full.map((d) => DIRS[d]);
    for (let i = 0; i < r; i++) full = full.map(rotV);
    SHAPES[s].push({ faces, full: new Set(full.map(dirName)) });
  }
}

export function shapeInfo(s, r) { return SHAPES[s][r]; }

// Constrói a malha de um conjunto de chaves.
// getCell(x,y,z) -> código ou undefined (para esconder faces encostadas).
// Retorna Map material -> { pos:[], nor:[], uv:[] } em metros.
export function meshCells(keys, getCell, { uvScale = 0.5 } = {}) {
  const out = new Map();
  for (const k of keys) {
    const [x, y, z] = unkey(k);
    const code = getCell(x, y, z);
    if (code === undefined) continue;
    const { m, s, r } = decode(code);
    const shape = SHAPES[s][r];
    let buf = out.get(m);
    if (!buf) out.set(m, (buf = { pos: [], nor: [], uv: [] }));
    for (const f of shape.faces) {
      if (f.dir) {
        const d = DIRS[f.dir];
        const nb = getCell(x + d[0], y + d[1], z + d[2]);
        if (nb !== undefined) {
          const nd = decode(nb);
          if (SHAPES[nd.s][nd.r].full.has(OPP[f.dir])) continue;
        }
      }
      const [nx, ny, nz] = f.n;
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      for (const t of f.tris) {
        for (const p of t) {
          const wx = (x + p[0]) * VOXEL_M, wy = (y + p[1]) * VOXEL_M, wz = (z + p[2]) * VOXEL_M;
          buf.pos.push(wx, wy, wz);
          buf.nor.push(nx, ny, nz);
          // em rampas, a coordenada v acompanha a descida (fileiras de telha na horizontal)
          if (ay >= ax && ay >= az) {
            if (ax > az + 1e-3) buf.uv.push(wz * uvScale, -Math.sign(nx) * wx * uvScale);
            else if (az > 1e-3) buf.uv.push(wx * uvScale, -Math.sign(nz) * wz * uvScale);
            else buf.uv.push(wx * uvScale, wz * uvScale);
          }
          else if (ax >= az) buf.uv.push(wz * uvScale, wy * uvScale);
          else buf.uv.push(wx * uvScale, wy * uvScale);
        }
      }
    }
  }
  return out;
}


