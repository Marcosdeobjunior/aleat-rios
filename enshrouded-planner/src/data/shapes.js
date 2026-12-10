// Formas de construção. Todo o mundo é uma grade de blocos (voxels) de 0,5 m,
// como no Enshrouded: as formas da marreta são só "carimbos" de blocos.
//
// Custos de referência das formas de 2 m no jogo (blocos):
// Fundação 64 · Parede estreita 32 · Parede 16 · Moldura de janela 26 · Moldura de porta 12
// Coluna 4 · Teto 16 · Escada 12 · Parede em degraus 6 · Degraus invertidos 6.
// As geometrias abaixo reproduzem as medidas (2 m = 4 blocos). Janela, porta e escada
// são aproximações do formato do jogo; o custo mostrado é sempre a contagem real de blocos.

export const VOXEL_M = 0.5;

// Formas de um único bloco
export const S = { CUBE: 0, WEDGE: 1, OUTER: 2, INNER: 3 };

// Rampa (WEDGE) com r=0 é alta no lado -z e desce para +z.
// Rotação r gira 90° por passo: o lado alto vai -z → +x → +z → -x.
const HIGH = { '-z': 0, '+x': 1, '+z': 2, '-x': 3 };

const c = (x, y, z, s = S.CUBE, r = 0) => ({ x, y, z, s, r });

function box(w, h, d, ox = 0, oy = 0, oz = 0) {
  const out = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) out.push(c(ox + x, oy + y, oz + z));
  return out;
}

function minus(cells, pred) {
  return cells.filter((v) => !pred(v));
}

// Telhado inclinado 45°: largura u (x), profundidade u (z); sobe em direção a -z.
function roofStraight(u) {
  const out = [];
  for (let z = 0; z < u; z++) {
    const h = u - 1 - z;
    for (let x = 0; x < u; x++) {
      out.push(c(x, h, z, S.WEDGE, HIGH['-z']));
      if (h > 0) out.push(c(x, h - 1, z));
    }
  }
  return out;
}

// Canto externo (telhado de quatro águas): ponto alto no canto (0,0).
function roofOuter(u) {
  const out = [];
  for (let x = 0; x < u; x++) for (let z = 0; z < u; z++) {
    const h = u - 1 - Math.max(x, z);
    let s = S.WEDGE, r;
    if (x === z) { s = S.OUTER; r = 0; } else if (x > z) r = HIGH['-x']; else r = HIGH['-z'];
    out.push(c(x, h, z, s, r));
    if (h > 0) out.push(c(x, h - 1, z));
  }
  return out;
}

// Canto interno (água furtada / rincão): alto ao longo das bordas x=0 e z=0.
function roofInner(u) {
  const out = [];
  for (let x = 0; x < u; x++) for (let z = 0; z < u; z++) {
    const h = u - 1 - Math.min(x, z);
    let s = S.WEDGE, r;
    if (x === z) { s = S.INNER; r = 0; } else if (x < z) r = HIGH['-x']; else r = HIGH['-z'];
    out.push(c(x, h, z, s, r));
    if (h > 0) out.push(c(x, h - 1, z));
  }
  return out;
}

// Cumeeira: duas rampas costas com costas (topo do telhado).
function roofRidge(u) {
  const out = [];
  for (let x = 0; x < u; x++) {
    out.push(c(x, 0, 0, S.WEDGE, HIGH['+z']));
    out.push(c(x, 0, 1, S.WEDGE, HIGH['-z']));
  }
  return out;
}

export const TOOLS = [
  // Marreta (formas de 2 m; com "4 m" tudo dobra, menos a espessura)
  { id: 'foundation', name: 'Fundação', group: 'marreta', key: '1', gen: (u) => box(u, u, u), hint: 'Cubo cheio. 2 m: 4×4×4 blocos.' },
  { id: 'narrow_wall', name: 'Parede estreita', group: 'marreta', key: '2', gen: (u) => box(u, u, 2), hint: 'Parede de 1 m de espessura.' },
  { id: 'window', name: 'Moldura de janela', group: 'marreta', key: '3', gen: (u) => minus(box(u, u, 2), (v) => v.x >= u / 4 && v.x < u - u / 4 && v.y >= u / 4 && v.y < u - u / 4), hint: 'Parede de 1 m com abertura central.' },
  { id: 'wall', name: 'Parede', group: 'marreta', key: '4', gen: (u) => box(u, u, 1), hint: 'Parede fina (0,5 m). 2 m: 4×4×1.' },
  { id: 'door', name: 'Moldura de porta', group: 'marreta', key: '5', gen: (u) => minus(box(u, u, 1), (v) => v.x > 0 && v.x < u - 1 && v.y < u - 1), hint: 'Dois pilares e uma verga no topo.' },
  { id: 'column', name: 'Coluna', group: 'marreta', key: '6', gen: (u) => box(1, u, 1), hint: '1×1 bloco de base.' },
  { id: 'ceiling', name: 'Teto / piso', group: 'marreta', key: '7', gen: (u) => box(u, 1, u), hint: 'Laje de 0,5 m. 2 m: 4×1×4.' },
  { id: 'stair', name: 'Escada', group: 'marreta', key: '8', gen: (u) => { const o = []; for (let z = 0; z < u; z++) for (let x = 0; x < u; x++) o.push(c(x, u - 1 - z, z)); return o; }, hint: 'Degraus de 0,5 m, sobe para -z (gire com R).' },
  { id: 'stepped', name: 'Parede em degraus', group: 'marreta', key: '9', gen: (u) => { const o = []; for (let x = 0; x < u; x++) for (let y = 0; y < x; y++) o.push(c(x, y, 0)); return o; }, hint: 'Triângulo em degraus apoiado no chão.' },
  { id: 'stepped_inv', name: 'Degraus invertidos', group: 'marreta', key: '0', gen: (u) => { const o = []; for (let x = 0; x < u; x++) for (let y = 0; y < x; y++) o.push(c(x, u - 1 - y, 0)); return o; }, hint: 'Triângulo em degraus pendurado no topo.' },

  // Telhados (só materiais de telhado)
  { id: 'roof', name: 'Telhado 45°', group: 'telhado', roof: true, gen: roofStraight, hint: 'Água reta de 45°. Sobe para -z.' },
  { id: 'roof_outer', name: 'Canto externo', group: 'telhado', roof: true, gen: roofOuter, hint: 'Canto de telhado de quatro águas.' },
  { id: 'roof_inner', name: 'Canto interno', group: 'telhado', roof: true, gen: roofInner, hint: 'Encontro de telhados em L (rincão).' },
  { id: 'roof_ridge', name: 'Cumeeira', group: 'telhado', roof: true, gen: roofRidge, hint: 'Topo do telhado: duas rampas.' },
  { id: 'roof_flat', name: 'Telhado plano', group: 'telhado', roof: true, gen: (u) => box(u, 1, u), hint: 'Laje de telhado de 0,5 m.' },

  // Voxel (bloco a bloco); "u" aqui é o tamanho do pincel
  { id: 'v_cube', name: 'Bloco', group: 'voxel', key: 'v', gen: (n) => box(n, n, n), hint: 'Bloco de 0,5 m (pincel 1, 2 ou 4).' },
  { id: 'v_wedge', name: 'Rampa', group: 'voxel', gen: () => [c(0, 0, 0, S.WEDGE, 0)], hint: 'Meio bloco inclinado 45°.' },
  { id: 'v_outer', name: 'Canto externo', group: 'voxel', gen: () => [c(0, 0, 0, S.OUTER, 0)], hint: 'Ponta de rampa.' },
  { id: 'v_inner', name: 'Canto interno', group: 'voxel', gen: () => [c(0, 0, 0, S.INNER, 0)], hint: 'Rampa côncava.' },
];

export const TOOL_BY_ID = new Map(TOOLS.map((t) => [t.id, t]));

// Gira um carimbo R×90° em torno do eixo Y, mantendo-o no quadrante positivo.
export function rotateStamp(cells, R) {
  let out = cells;
  for (let i = 0; i < (R & 3); i++) {
    const d = Math.max(...out.map((v) => v.z)) + 1;
    out = out.map((v) => ({ x: d - 1 - v.z, y: v.y, z: v.x, s: v.s, r: (v.r + 1) & 3 }));
  }
  return out;
}

export function stampSize(cells) {
  if (!cells.length) return { w: 0, h: 0, d: 0 };
  let w = 0, h = 0, d = 0;
  for (const v of cells) { w = Math.max(w, v.x + 1); h = Math.max(h, v.y + 1); d = Math.max(d, v.z + 1); }
  return { w, h, d };
}

// Gera o carimbo final de uma ferramenta: u = 4 (2 m) ou 8 (4 m); pincel para voxel.
export function buildStamp(tool, { size = 2, brush = 1, rot = 0 } = {}) {
  const n = tool.group === 'voxel' ? (tool.id === 'v_cube' ? brush : 1) : size === 4 ? 8 : 4;
  return rotateStamp(tool.gen(n), rot);
}
