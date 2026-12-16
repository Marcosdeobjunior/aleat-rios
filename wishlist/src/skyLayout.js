// Posições do céu de desejos: cada desejo é uma estrela. Puro, sem DOM, para testar no Node.
import { progress } from './model.js';

export const SKY = { W: 1000, H: 620, CONST_BOX: { x: 770, y: 40, w: 200, h: 150 } };

const CENTER = { x: 500, y: 330 };
const SPREAD = { x: 440, y: 270 };
const MARGIN = 24; // distância mínima das estrelas à borda do quadro
const GAP = 14; // folga entre estrelas vizinhas
const BOX_PAD = 16; // folga em volta da constelação
const CAPTION_ROOM = 44; // espaço abaixo da constelação para a legenda "Realizados" (letra maior no celular)
const MAX_ROUNDS = 60;
const MAX_LABELS = 6;

// Constelação: até 6 estrelas numa fileira solta; depois, fileiras em zigue-zague que crescem para baixo.
const C_PAD = 16; // folga entre a borda da caixa e as estrelas
const C_RIGHT = SKY.CONST_BOX.x + SKY.CONST_BOX.w; // a caixa fica presa no canto de cima, à direita
const C_COL = 44; // distância entre colunas: halos (2 × 8) quase sem se tocar, com folga para a tremida
const C_ROW = 46; // distância entre fileiras
const C_ARC = 8; // curvatura suave de cada fileira
const C_JIT = 3; // tremida estável, para não parecer uma grade
const C_ONE_ROW = 6;
const LABEL_MAX = 22;

// Faixa de distância normalizada ao centro, por prioridade.
const BANDS = { 3: [0.12, 0.32], 2: [0.36, 0.58], 1: [0.62, 0.86] };

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Número em [0,1) calculado de forma estável (FNV-1a de 32 bits, com mistura final). */
export function hash01(str, salt = 0) {
  let h = 0x811c9dc5;
  for (const ch of `${salt}:${str}`) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Raio da estrela: escala logarítmica do preço, de 4 a 16. */
export function starSize(price) {
  return 4 + 12 * clamp((Math.log10(Math.max(price, 10)) - 1) / 3, 0, 1);
}

/** Corta o nome em 22 caracteres (contando emoji como um só), com "…" no fim quando passa disso. */
export function labelText(name) {
  const chars = [...String(name)];
  return chars.length > LABEL_MAX ? `${chars.slice(0, LABEL_MAX - 1).join('').trimEnd()}…` : chars.join('');
}

function baseStar(item) {
  const prog = progress(item);
  return {
    id: item.id,
    r: starSize(item.price),
    glow: 0.35 + 0.65 * prog,
    hue: 30 + 25 * hash01(item.id, 3),
    ready: prog >= 1,
    label: null,
  };
}

function constGrid(n) {
  if (n <= C_ONE_ROW) return { cols: Math.max(n, 1), rows: 1 };
  // Mais ou menos quadrada; com muitas, alarga em vez de passar da borda de baixo (no máximo 12 fileiras).
  const cols = Math.min(24, Math.max(C_ONE_ROW, Math.ceil(Math.sqrt(n * 1.4)), Math.ceil(n / 12)));
  return { cols, rows: Math.ceil(n / cols) };
}

/** Caixa ocupada pela constelação com `n` estrelas (cresce com n; nunca menor que CONST_BOX). */
export function constBox(n) {
  const base = SKY.CONST_BOX;
  if (n <= C_ONE_ROW) return { ...base };
  const { cols, rows } = constGrid(n);
  const w = Math.max(base.w, 2 * C_PAD + (cols - 1) * C_COL + 2 * C_JIT);
  const h = Math.max(base.h, 2 * C_PAD + (rows - 1) * C_ROW + C_ARC + 2 * C_JIT);
  return { x: C_RIGHT - w, y: base.y, w, h };
}

function inflatedBox(r, box) {
  const { x, y, w, h } = box;
  const p = BOX_PAD + r;
  return { x0: x - p, y0: y - p, x1: x + w + p, y1: y + h + p + CAPTION_ROOM };
}

/** Empurra a estrela para fora da constelação pelo lado mais próximo que ainda caiba no quadro. */
function pushOutOfBox(s, box) {
  const b = inflatedBox(s.r, box);
  if (s.x <= b.x0 || s.x >= b.x1 || s.y <= b.y0 || s.y >= b.y1) return false;
  const opts = [
    { d: s.x - b.x0, set: () => { s.x = b.x0; } },
    { d: b.x1 - s.x, set: () => { s.x = b.x1; } },
    { d: s.y - b.y0, set: () => { s.y = b.y0; } },
    { d: b.y1 - s.y, set: () => { s.y = b.y1; } },
  ].sort((a, c) => a.d - c.d);
  opts[0].set();
  return true;
}

function clampToFrame(s) {
  s.x = clamp(s.x, MARGIN, SKY.W - MARGIN);
  s.y = clamp(s.y, MARGIN, SKY.H - MARGIN);
}

/** Afasta estrelas sobrepostas, prende ao quadro e tira do caminho da constelação. */
function relax(stars, box) {
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < stars.length; i++) {
      for (let j = i + 1; j < stars.length; j++) {
        const a = stars[i];
        const b = stars[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        const min = a.r + b.r + GAP;
        if (d >= min) continue;
        if (d < 1e-6) { // exatamente em cima: separa por um ângulo estável
          const ang = 2 * Math.PI * hash01(a.id + b.id, 9);
          dx = Math.cos(ang);
          dy = Math.sin(ang);
          d = 1;
        }
        const push = (min - d) / 2;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
        moved = true;
      }
    }
    for (const s of stars) {
      const { x, y } = s;
      clampToFrame(s);
      if (pushOutOfBox(s, box)) clampToFrame(s);
      if (s.x !== x || s.y !== y) moved = true;
    }
    if (!moved) break;
  }
}

/** Estrelas dos desejos ainda não conquistados. */
export function layoutStars(items) {
  const wanted = items.filter((i) => i.status !== 'bought');
  const stars = wanted.map((item) => {
    const [lo, hi] = BANDS[item.priority] || BANDS[2];
    const d = lo + (hi - lo) * hash01(item.id, 2);
    const ang = 2 * Math.PI * hash01(item.id, 1);
    return {
      ...baseStar(item),
      x: CENTER.x + d * SPREAD.x * Math.cos(ang),
      y: CENTER.y + d * SPREAD.y * Math.sin(ang),
    };
  });
  relax(stars, constBox(items.length - wanted.length));

  const top = [...wanted]
    .sort((a, b) => b.priority - a.priority || b.createdAt - a.createdAt)
    .slice(0, MAX_LABELS);
  for (const item of top) {
    stars[wanted.indexOf(item)].label = labelText(item.name);
  }
  return stars;
}

/**
 * Estrelas dos desejos conquistados, em ordem de compra, dentro de constBox(n).
 * Poucas: uma fileira com alturas soltas. Muitas: fileiras em zigue-zague (a linha não se cruza),
 * cada uma num arco suave, com espaço mínimo entre vizinhas.
 */
export function layoutConstellation(items) {
  const bought = items
    .filter((i) => i.status === 'bought')
    .sort((a, b) => (a.boughtAt ?? 0) - (b.boughtAt ?? 0));
  const n = bought.length;
  const box = constBox(n);
  const { cols } = constGrid(n);
  const innerW = box.w - 2 * C_PAD;
  return bought.map((item, k) => {
    const star = baseStar(item);
    let x;
    let y;
    if (n <= C_ONE_ROW) {
      const t = n > 1 ? k / (n - 1) : 0.5;
      x = box.x + C_PAD + t * innerW;
      y = box.y + C_PAD + hash01(item.id, 4) * (box.h - 2 * C_PAD);
    } else {
      const row = Math.floor(k / cols);
      const pos = k % cols;
      const col = row % 2 ? cols - 1 - pos : pos;
      const t = col / (cols - 1);
      x = box.x + C_PAD + C_JIT + col * C_COL + C_JIT * (2 * hash01(item.id, 5) - 1);
      y = box.y + C_PAD + C_JIT + row * C_ROW + C_ARC * (1 - Math.sin(Math.PI * t))
        + C_JIT * (2 * hash01(item.id, 4) - 1);
    }
    return { ...star, r: Math.min(star.r, 8), x, y, glow: 1, ready: true };
  });
}
