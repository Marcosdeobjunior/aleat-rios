// Efeitos visuais: confete, contagem animada e moedinhas.

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const canvas = document.getElementById('confetti');
const ctx = canvas.getContext('2d');
let parts = [];
let raf = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

const COLORS = ['#ff7a8a', '#a98bff', '#ffb547', '#7ee0b5', '#6cc6ff', '#ff8bd8', '#ffffff'];

export function confetti(x = innerWidth / 2, y = innerHeight / 2, amount = 140) {
  if (reduced()) return;
  for (let i = 0; i < amount; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 4 + Math.random() * 9;
    parts.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 6,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      r: Math.random() * Math.PI,
      vr: (Math.random() - .5) * .4,
      c: COLORS[(Math.random() * COLORS.length) | 0],
      life: 1,
      shape: Math.random() < .25 ? 'circle' : 'rect',
    });
  }
  if (!raf) raf = requestAnimationFrame(tick);
}

function tick() {
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => p.life > 0 && p.y < innerHeight + 40);
  for (const p of parts) {
    p.vy += .32;
    p.vx *= .985;
    p.vy *= .985;
    p.x += p.vx;
    p.y += p.vy;
    p.r += p.vr;
    p.life -= .006;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.6));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.r);
    ctx.fillStyle = p.c;
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.scale(1, Math.cos(p.r * 2)); // "vira" no ar
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    }
    ctx.restore();
  }
  raf = parts.length ? requestAnimationFrame(tick) : 0;
  if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
}

const tweens = new WeakMap();
/** Anima o texto de `el` de seu valor anterior até `to`, usando `fmt` para formatar. */
export function countTo(el, to, fmt) {
  const from = tweens.get(el) ?? 0;
  tweens.set(el, to);
  if (reduced() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const dur = 900;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - k, 4);
    el.textContent = fmt(from + (to - from) * e);
    if (k < 1 && tweens.get(el) === to) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function coins(x, y, n = 5) {
  if (reduced()) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement('span');
    s.className = 'coin';
    s.textContent = i % 2 ? '🪙' : '✨';
    s.style.left = `${x + (Math.random() - .5) * 60}px`;
    s.style.top = `${y + (Math.random() - .5) * 20}px`;
    s.style.animationDelay = `${i * 70}ms`;
    document.body.append(s);
    s.addEventListener('animationend', () => s.remove());
  }
}
