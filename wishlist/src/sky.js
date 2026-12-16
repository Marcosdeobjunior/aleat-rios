// Desenho do céu de desejos em SVG e a interação com as estrelas.
import { SKY, hash01, constBox } from './skyLayout.js';

const BG_COUNT = 120; // estrelas de fundo dentro do quadro
const BG_EDGE = 60; // e mais algumas fora dele, para telas mais largas que o quadro
const LABEL_GAP = 7;
const CAPTION = 'Constelação dos realizados';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = (v) => Math.round(v * 10) / 10;

function bgStarsMarkup() {
  let out = '';
  for (let i = 0; i < BG_COUNT + BG_EDGE; i++) {
    const key = `bg${i}`;
    const inside = i < BG_COUNT;
    const x = inside ? hash01(key, 1) * SKY.W : -600 + hash01(key, 1) * (SKY.W + 1200);
    const y = inside ? hash01(key, 2) * SKY.H : -320 + hash01(key, 2) * (SKY.H + 640);
    if (!inside && x > 0 && x < SKY.W && y > 0 && y < SKY.H) continue;
    const r = 0.5 + 1.3 * hash01(key, 3) ** 2;
    const o = 0.22 + 0.6 * hash01(key, 4);
    const dur = 3 + 5 * hash01(key, 5);
    const delay = -dur * hash01(key, 6);
    const cool = hash01(key, 7) < 0.18 ? ' cool' : '';
    out += `<circle class="bg-star${cool}" cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" style="--o:${o.toFixed(2)};animation-duration:${dur.toFixed(1)}s;animation-delay:${delay.toFixed(1)}s"/>`;
  }
  return out;
}

/** Escala atual do viewBox na tela (preserveAspectRatio "meet"). */
function viewScale(svg) {
  const { width, height } = svg.getBoundingClientRect();
  if (!width || !height) return 0.9;
  return Math.min(width / SKY.W, height / SKY.H);
}

const textWidth = (text, fs) => [...text].length * fs * 0.56 + 4;

function overlapArea(a, b) {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * Escolhe onde vai o nome de cada estrela (abaixo, acima, à direita ou à esquerda),
 * evitando outros nomes, outras estrelas e a constelação. Devolve id -> { dx, dy, anchor }.
 */
function placeLabels(stars, obstacles, fs) {
  const placed = [];
  const out = new Map();
  const h = fs * 1.25;
  for (const s of stars) {
    const w = textWidth(s.text, fs);
    const g = s.r + LABEL_GAP;
    const cands = [
      { anchor: 'middle', x0: s.x - w / 2, y0: s.y + g, by: g + fs * 0.85 },
      { anchor: 'middle', x0: s.x - w / 2, y0: s.y - g - h, by: -g - fs * 0.3 },
      { anchor: 'start', x0: s.x + g, y0: s.y - h / 2, by: fs * 0.35 },
      { anchor: 'end', x0: s.x - g - w, y0: s.y - h / 2, by: fs * 0.35 },
    ];
    let best = null;
    for (const [k, c] of cands.entries()) {
      let { x0 } = c;
      let penalty = 0;
      if (c.anchor === 'middle') x0 = Math.min(Math.max(x0, 6), SKY.W - 6 - w);
      else if (x0 < 4 || x0 + w > SKY.W - 4) penalty += 1e6;
      if (c.y0 < 2 || c.y0 + h > SKY.H - 2) penalty += 1e6;
      const rect = { x0, y0: c.y0, x1: x0 + w, y1: c.y0 + h };
      let score = penalty + k; // empate: prefere a ordem da lista
      for (const p of placed) score += overlapArea(rect, p) * 4;
      for (const o of obstacles) if (o.id !== s.id) score += overlapArea(rect, o);
      if (!best || score < best.score) best = { score, rect, c };
    }
    placed.push(best.rect);
    const { rect, c } = best;
    const ax = c.anchor === 'middle' ? (rect.x0 + rect.x1) / 2 : c.anchor === 'start' ? rect.x0 : rect.x1;
    out.set(s.id, { dx: ax - s.x, dy: c.by, anchor: c.anchor });
  }
  return out;
}

// Estrela apagada pelo filtro: fora do Tab, sem clique, e o leitor de tela sabe por quê.
const focusAttrs = (s, dimmed) => `tabindex="${dimmed ? -1 : 0}" role="button" aria-label="${esc(`${s.aria || s.text}${dimmed ? ', fora do filtro' : ''}`)}"${dimmed ? ' aria-disabled="true"' : ''}`;

function starMarkup(s, { boost, hitR, dimmed, selected, label, fs }) {
  const cls = ['star', s.ready && 'ready', dimmed && 'dimmed', selected && 'selected'].filter(Boolean).join(' ');
  const r = s.r;
  const spike = r * 2.6;
  const delay = -(6 * hash01(s.id, 11)).toFixed(2);
  const text = label
    ? `<text class="label ${s.label ? 'always' : 'hover'}" x="${n1(label.dx)}" y="${n1(label.dy)}" text-anchor="${label.anchor}" font-size="${n1(fs)}">${esc(s.text)}</text>`
    : '';
  return `<g class="${cls}" data-id="${esc(s.id)}" data-x="${n1(s.x)}" data-y="${n1(s.y)}" data-hit="${n1(hitR)}" transform="translate(${n1(s.x)} ${n1(s.y)})" ${focusAttrs(s, dimmed)} aria-pressed="${selected}" style="--hue:${s.hue.toFixed(1)};--glow:${s.glow.toFixed(2)};--boost:${boost.toFixed(2)};--d:${delay}s">`
    + `<circle class="hit" r="${n1(hitR)}"/>`
    + `<circle class="ring" r="${n1(r * boost + 8)}"/>`
    + '<g class="twk">'
    + `<circle class="halo" r="${n1(r * 1.7 + 6)}"/>`
    + `<path class="spike" d="M${n1(-spike)} 0H${n1(spike)}M0 ${n1(-spike)}V${n1(spike)}"/>`
    + `<circle class="body" r="${n1(r)}"/>`
    + `<circle class="core" r="${n1(r * 0.45)}"/>`
    + '</g>'
    + text
    + '</g>';
}

function cstarMarkup(s, { boost, hitR, dimmed, selected }) {
  const cls = ['cstar', dimmed && 'dimmed', selected && 'selected'].filter(Boolean).join(' ');
  return `<g class="${cls}" data-id="${esc(s.id)}" data-x="${n1(s.x)}" data-y="${n1(s.y)}" data-hit="${n1(hitR)}" transform="translate(${n1(s.x)} ${n1(s.y)})" ${focusAttrs(s, dimmed)} aria-pressed="${selected}" style="--hue:${s.hue.toFixed(1)};--boost:${boost.toFixed(2)}">`
    + `<circle class="hit" r="${n1(hitR)}"/>`
    + `<circle class="ring" r="${n1(s.r * boost + 6)}"/>`
    + '<g class="twk">'
    + `<circle class="halo" r="${n1(s.r * 2)}"/>`
    + `<circle class="core" r="${n1(Math.max(2.2, s.r * 0.5))}"/>`
    + '</g></g>';
}

/** Ponto da tela em unidades do viewBox. */
function toView(svg, clientX, clientY) {
  const m = svg.getScreenCTM();
  if (!m) return null;
  const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

/**
 * Estrela sob o toque: a acesa de centro mais próximo, entre as que têm o ponto dentro da área de toque.
 * As áreas se sobrepõem em telas pequenas; decidir pela distância evita abrir a vizinha.
 */
function nearestStar(svg, pt) {
  let best = null;
  let bestD = Infinity;
  for (const el of svg.querySelectorAll('.star:not(.dimmed), .cstar:not(.dimmed)')) {
    const d = Math.hypot(pt.x - +el.dataset.x, pt.y - +el.dataset.y);
    if (d <= +el.dataset.hit && d < bestD) { best = el; bestD = d; }
  }
  return best;
}

function bind(svg) {
  const pick = (target) => target.closest?.('.star, .cstar');
  const select = (el) => svg.dispatchEvent(new CustomEvent('star:select', { detail: { id: el.dataset.id } }));
  svg.addEventListener('click', (e) => {
    // Nome sempre visível: é da sua estrela. Fora dele, vale a estrela de centro mais próximo.
    const label = e.target.closest?.('.label.always');
    const pt = toView(svg, e.clientX, e.clientY);
    const el = label ? pick(label) : (pt && nearestStar(svg, pt)) || pick(e.target);
    if (el?.classList.contains('dimmed')) return;
    if (el) select(el);
    else svg.dispatchEvent(new CustomEvent('sky:blank'));
  });
  svg.addEventListener('keydown', (e) => {
    const el = pick(e.target);
    if (!el || el.classList.contains('dimmed') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    select(el);
  });
}

/**
 * Desenha as estrelas e a constelação. As estrelas de fundo são criadas uma vez só.
 * Cada estrela pode trazer `text` (nome curto para o rótulo) e `aria` (texto para leitores de tela).
 */
export function renderSky(svg, { stars, constellation, dimmedIds = new Set(), selectedId = null }) {
  if (!svg.querySelector('.bg-layer')) {
    svg.innerHTML = `<g class="bg-layer" aria-hidden="true">${bgStarsMarkup()}</g><g class="const-layer"></g><g class="star-layer"></g>`;
    bind(svg);
  }
  const k = viewScale(svg);
  const fs = Math.max(13, 11.5 / k); // nome com ~11,5 px na tela, no mínimo
  const boost = Math.min(1.5, Math.max(1, 0.55 / k)); // estrelas um pouco maiores em telas pequenas
  const hitR = (r) => Math.max(r * boost + 6, 15 / k);

  // Constelação: linhas na ordem da conquista, legenda discreta.
  const { x, y, w, h } = constBox(constellation.length);
  let cHTML = '';
  if (constellation.length) {
    const pts = constellation.map((s) => `${n1(s.x)},${n1(s.y)}`).join(' ');
    const cfs = Math.max(10.5, 9.5 / k);
    const caption = k < 0.6 ? 'Realizados' : CAPTION;
    // A legenda fica logo abaixo das estrelas conquistadas, centrada nelas.
    const xs = constellation.map((s) => s.x);
    const half = textWidth(caption, cfs * 1.15) / 2;
    const capX = Math.min(Math.max((Math.min(...xs) + Math.max(...xs)) / 2, half + 8), SKY.W - 8 - half);
    const capY = Math.max(...constellation.map((s) => s.y + s.r * boost)) + cfs + 14;
    cHTML += `<polyline class="c-line" points="${pts}"/>`;
    cHTML += `<text class="c-caption" x="${n1(capX)}" y="${n1(capY)}" text-anchor="middle" font-size="${n1(cfs)}" aria-hidden="true">${caption}</text>`;
    cHTML += constellation.map((s) => cstarMarkup(s, {
      boost, hitR: hitR(s.r), dimmed: dimmedIds.has(s.id), selected: s.id === selectedId,
    })).join('');
  }
  svg.querySelector('.const-layer').innerHTML = cHTML;

  // Rótulos: primeiro os sempre visíveis, depois os de passar o mouse.
  const obstacles = [
    ...stars.map((s) => ({ id: s.id, x0: s.x - s.r * boost - 3, y0: s.y - s.r * boost - 3, x1: s.x + s.r * boost + 3, y1: s.y + s.r * boost + 3 })),
    ...(constellation.length ? [{ id: '__const', x0: x - 8, y0: y - 8, x1: x + w + 8, y1: y + h + 36 }] : []),
  ];
  const withText = stars.filter((s) => s.text);
  const order = [...withText.filter((s) => s.label), ...withText.filter((s) => !s.label)];
  const labels = placeLabels(order.map((s) => ({ ...s, text: s.label || s.text })), obstacles, fs);

  svg.querySelector('.star-layer').innerHTML = stars.map((s) => starMarkup(
    { ...s, text: s.label || s.text },
    { boost, hitR: hitR(s.r), dimmed: dimmedIds.has(s.id), selected: s.id === selectedId, label: labels.get(s.id), fs },
  )).join('');
}

const SHOOT_MS = 900;
const SHOOT_EASE = 'cubic-bezier(.22,1,.36,1)';
const TRAIL = 110;

/**
 * Estrela cadente: um traço com rastro vai de `from` até `to` (unidades do viewBox) em 900 ms.
 * Com movimento reduzido, resolve na hora sem desenhar nada.
 */
export function shootingStar(svg, from, to) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const ns = 'http://www.w3.org/2000/svg';
  const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  const len = Math.min(TRAIL, Math.max(40, Math.hypot(to.x - from.x, to.y - from.y) * 0.5));
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('class', 'shoot');
  g.setAttribute('aria-hidden', 'true');
  g.style.pointerEvents = 'none';
  g.innerHTML = `<defs><linearGradient id="shoot-grad" gradientUnits="userSpaceOnUse" x1="${-len}" y1="0" x2="0" y2="0">`
    + '<stop offset="0" stop-color="#ffd9a0" stop-opacity="0"/><stop offset="1" stop-color="#fff6e4" stop-opacity=".95"/></linearGradient></defs>'
    + `<path d="M${-len} 0L0 -1.8V1.8Z" fill="url(#shoot-grad)"/>`
    + '<circle r="9" fill="#ffd9a0" opacity=".35" style="filter:blur(4px)"/><circle r="3.2" fill="#fffaf0"/>';
  svg.appendChild(g);
  const pose = (p) => `translate(${p.x}px, ${p.y}px) rotate(${angle}deg)`;
  const anim = g.animate(
    [{ transform: pose(from), opacity: 1 }, { transform: pose(to), opacity: 1, offset: 0.8 }, { transform: pose(to), opacity: 0 }],
    { duration: SHOOT_MS, easing: SHOOT_EASE, fill: 'forwards' },
  );
  return anim.finished.catch(() => {}).then(() => g.remove());
}
