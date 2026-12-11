// Construções: cada bloco guarda o número da construção a que pertence
// (bits acima do código de material/forma/rotação). Aqui ficam as contas puras:
// girar/mover uma construção inteira e achar espaço livre na área do altar.

export const BSHIFT = 15;
export const MAX_BUILDINGS = 250;
export const CODE_MASK = (1 << BSHIFT) - 1;
export const bOf = (v) => v >>> BSHIFT;
export const withB = (v, b) => (v & CODE_MASK) + b * (1 << BSHIFT);

// Gira cells ({x,y,z,v}) em passos de 90° em torno do canto mínimo e desloca.
// A regra de giro é a mesma de rotateStamp: (x, z) -> (d-1-z, x), rotação +1.
export function transformCells(cells, rot, dx = 0, dy = 0, dz = 0) {
  if (!cells.length) return [];
  let mn = [Infinity, Infinity, Infinity];
  for (const c of cells) mn = [Math.min(mn[0], c.x), Math.min(mn[1], c.y), Math.min(mn[2], c.z)];
  let out = cells.map((c) => ({ x: c.x - mn[0], y: c.y - mn[1], z: c.z - mn[2], v: c.v }));
  for (let i = 0; i < (rot & 3); i++) {
    const d = Math.max(...out.map((c) => c.z)) + 1;
    out = out.map((c) => {
      const r = (c.v >> 13) & 3;
      return { x: d - 1 - c.z, y: c.y, z: c.x, v: c.v - (r << 13) + (((r + 1) & 3) << 13) };
    });
  }
  return out.map((c) => ({ x: c.x + dx, y: c.y + dy, z: c.z + dz, v: c.v }));
}

export function boundsOf(cells) {
  if (!cells.length) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const c of cells) {
    if (c.x < min[0]) min[0] = c.x; if (c.y < min[1]) min[1] = c.y; if (c.z < min[2]) min[2] = c.z;
    if (c.x > max[0]) max[0] = c.x; if (c.y > max[1]) max[1] = c.y; if (c.z > max[2]) max[2] = c.z;
  }
  return { min, max };
}

// Grade 2D (vista de cima) das colunas ocupadas dentro de uma região.
// region: {x0, z0, w, d} em blocos. columns: iterável de [x, z].
export function occupancy(region, columns) {
  const { x0, z0, w, d } = region;
  const grid = new Uint8Array(w * d);
  for (const [x, z] of columns) {
    const i = x - x0, j = z - z0;
    if (i >= 0 && j >= 0 && i < w && j < d) grid[j * w + i] = 1;
  }
  // soma acumulada para testar retângulos em O(1)
  const sum = new Int32Array((w + 1) * (d + 1));
  for (let j = 0; j < d; j++) for (let i = 0; i < w; i++)
    sum[(j + 1) * (w + 1) + i + 1] = grid[j * w + i] + sum[j * (w + 1) + i + 1] + sum[(j + 1) * (w + 1) + i] - sum[j * (w + 1) + i];
  const busy = (i, j, rw, rd) => sum[(j + rd) * (w + 1) + i + rw] - sum[j * (w + 1) + i + rw] - sum[(j + rd) * (w + 1) + i] + sum[j * (w + 1) + i];
  return { ...region, grid, busy };
}

// Acha onde pôr um retângulo de size [w, d] blocos sem encostar em nada
// (com folga `gap` em volta), o mais perto possível de `near` [x, z].
// Procura em passos de `step` (4 = grade de 2 m). Devolve [x, z] do canto ou null.
export function findSpot(occ, size, near, { gap = 2, step = 4 } = {}) {
  const [sw, sd] = size;
  let best = null, bestD = Infinity;
  for (let j = 0; j + sd <= occ.d; j++) for (let i = 0; i + sw <= occ.w; i++) {
    const x = occ.x0 + i, z = occ.z0 + j;
    if (step > 1 && (((x % step) + step) % step || ((z % step) + step) % step)) continue;
    // folga só dentro da região (a borda da área não precisa de folga)
    const gi = Math.max(0, i - gap), gj = Math.max(0, j - gap);
    const gw = Math.min(occ.w, i + sw + gap) - gi, gd = Math.min(occ.d, j + sd + gap) - gj;
    if (occ.busy(gi, gj, gw, gd)) continue;
    const dx = x + sw / 2 - near[0], dz = z + sd / 2 - near[1];
    const dist = dx * dx + dz * dz;
    if (dist < bestD) { bestD = dist; best = [x, z]; }
  }
  return best;
}

// Maior retângulo livre (em blocos) da grade: [w, d, x, z].
export function maxFreeRect(occ) {
  const { w, d, grid } = occ;
  const h = new Int32Array(w);
  let best = [0, 0, occ.x0, occ.z0];
  for (let j = 0; j < d; j++) {
    for (let i = 0; i < w; i++) h[i] = grid[j * w + i] ? 0 : h[i] + 1;
    const stack = [];
    for (let i = 0; i <= w; i++) {
      const cur = i === w ? 0 : h[i];
      let start = i;
      while (stack.length && stack[stack.length - 1][1] >= cur) {
        const [si, sh] = stack.pop();
        if (sh * (i - si) > best[0] * best[1]) best = [i - si, sh, occ.x0 + si, occ.z0 + j - sh + 1];
        start = si;
      }
      stack.push([start, cur]);
    }
  }
  return best;
}
