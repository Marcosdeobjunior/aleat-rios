// Texturas desenhadas por código (canvas) para cada material. 1 ladrilho = 2 m no mundo.

const SIZE = 256;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hashStr(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(hex, f) {
  const [r, g, b] = hexToRgb(hex);
  const t = (c) => Math.max(0, Math.min(255, Math.round(f >= 0 ? c + (255 - c) * f : c * (1 + f))));
  return `rgb(${t(r)},${t(g)},${t(b)})`;
}

function noise(ctx, rand, base, amt, n = 1400, size = 3) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = shade(base, (rand() - 0.5) * amt);
    ctx.fillRect(rand() * SIZE, rand() * SIZE, size * (0.5 + rand()), size * (0.5 + rand()));
  }
}

function blocks(ctx, rand, m, rows, minW, maxW, mortar, grout) {
  const rh = SIZE / rows;
  for (let r = 0; r < rows; r++) {
    let x = -rand() * maxW;
    while (x < SIZE) {
      const w = minW + rand() * (maxW - minW);
      ctx.fillStyle = shade(m.base, (rand() - 0.5) * 0.25);
      ctx.fillRect(x + mortar, r * rh + mortar, w - mortar * 2, rh - mortar * 2);
      // brilho na borda superior
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + mortar, r * rh + mortar, w - mortar * 2, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(x + mortar, r * rh + rh - mortar - 3, w - mortar * 2, 3);
      x += w;
    }
  }
  ctx.fillStyle = grout;
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.globalCompositeOperation = 'source-over';
}

const PAINTERS = {
  logs(ctx, r, m) {
    const n = 4, h = SIZE / n;
    for (let i = 0; i < n; i++) {
      const g = ctx.createLinearGradient(0, i * h, 0, i * h + h);
      g.addColorStop(0, shade(m.base, -0.35)); g.addColorStop(0.25, shade(m.base, 0.08)); g.addColorStop(0.75, m.base); g.addColorStop(1, shade(m.base, -0.45));
      ctx.fillStyle = g; ctx.fillRect(0, i * h, SIZE, h);
      ctx.strokeStyle = shade(m.accent, 0); ctx.lineWidth = 1; ctx.globalAlpha = 0.35;
      for (let k = 0; k < 6; k++) { const y = i * h + 6 + r() * (h - 12); ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(80, y + 2, 170, y - 2, SIZE, y); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
  },
  planks(ctx, r, m) {
    const n = 8, h = SIZE / n;
    for (let i = 0; i < n; i++) {
      let x = -r() * 120;
      while (x < SIZE) {
        const w = 90 + r() * 80;
        ctx.fillStyle = shade(m.base, (r() - 0.5) * 0.22);
        ctx.fillRect(x, i * h, w, h - 2);
        ctx.fillStyle = shade(m.accent, -0.2); ctx.fillRect(x + w - 2, i * h, 2, h);
        ctx.globalAlpha = 0.25; ctx.fillStyle = m.accent;
        for (let k = 0; k < 4; k++) ctx.fillRect(x, i * h + 3 + r() * (h - 8), w, 1);
        ctx.globalAlpha = 1;
        x += w;
      }
      ctx.fillStyle = shade(m.accent, -0.35); ctx.fillRect(0, i * h + h - 2, SIZE, 2);
    }
  },
  timber(ctx, r, m) {
    ctx.fillStyle = m.base; ctx.fillRect(0, 0, SIZE, SIZE);
    noise(ctx, r, m.base, 0.12, 1200, 4);
    ctx.fillStyle = m.accent; const b = 22;
    ctx.fillRect(0, 0, SIZE, b); ctx.fillRect(0, SIZE - b, SIZE, b); ctx.fillRect(0, 0, b, SIZE); ctx.fillRect(SIZE - b, 0, b, SIZE);
    ctx.fillRect(SIZE / 2 - b / 2, 0, b, SIZE);
    ctx.save(); ctx.lineWidth = b; ctx.strokeStyle = m.accent; ctx.beginPath();
    ctx.moveTo(b, SIZE - b); ctx.lineTo(SIZE / 2, b); ctx.moveTo(SIZE / 2, b); ctx.lineTo(SIZE - b, SIZE - b); ctx.stroke(); ctx.restore();
  },
  brick_timber(ctx, r, m) {
    blocks(ctx, r, m, 10, 40, 56, 2, '#d6c9b0');
    ctx.fillStyle = m.accent; const b = 22;
    ctx.fillRect(0, 0, SIZE, b); ctx.fillRect(0, SIZE - b, SIZE, b); ctx.fillRect(0, 0, b, SIZE); ctx.fillRect(SIZE - b, 0, b, SIZE);
    ctx.save(); ctx.lineWidth = b; ctx.strokeStyle = m.accent; ctx.beginPath(); ctx.moveTo(0, SIZE); ctx.lineTo(SIZE, 0); ctx.stroke(); ctx.restore();
  },
  rough(ctx, r, m) {
    ctx.fillStyle = m.base; ctx.fillRect(0, 0, SIZE, SIZE);
    noise(ctx, r, m.base, 0.4, 2500, 6);
    ctx.strokeStyle = shade(m.accent, -0.3); ctx.lineWidth = 2; ctx.globalAlpha = 0.6;
    for (let i = 0; i < 9; i++) { let x = r() * SIZE, y = r() * SIZE; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; ctx.lineTo(x, y); } ctx.stroke(); }
    ctx.globalAlpha = 1;
  },
  stoneblocks(ctx, r, m) { blocks(ctx, r, m, 4, 70, 150, 3, shade(m.accent, -0.3)); noise(ctx, r, m.base, 0.18, 900, 3); },
  castle(ctx, r, m) { blocks(ctx, r, m, 4, 110, 140, 4, shade(m.accent, -0.4)); noise(ctx, r, m.base, 0.2, 900, 3); },
  mossy(ctx, r, m) {
    blocks(ctx, r, m, 4, 70, 140, 3, shade(m.accent, -0.35));
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < 260; i++) { ctx.fillStyle = shade(m.accent, (r() - 0.5) * 0.4); ctx.beginPath(); ctx.arc(r() * SIZE, r() * SIZE * (r() < 0.6 ? 0.4 : 1), 2 + r() * 6, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  },
  ornate(ctx, r, m) {
    blocks(ctx, r, m, 4, 128, 128, 3, shade(m.accent, -0.2));
    ctx.strokeStyle = shade(m.accent, -0.1); ctx.lineWidth = 3;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { ctx.strokeRect(x * 128 + 24, y * 64 + 14, 80, 36); }
  },
  bricks(ctx, r, m) { blocks(ctx, r, m, 10, 48, 60, 2, m.accent); noise(ctx, r, m.base, 0.15, 600, 2); },
  bricks_light(ctx, r, m) { blocks(ctx, r, m, 6, 70, 90, 2, m.accent); noise(ctx, r, m.base, 0.12, 900, 2); },
  sand(ctx, r, m) {
    ctx.fillStyle = m.base; ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 8; i++) { ctx.fillStyle = shade(m.base, (r() - 0.5) * 0.12); ctx.fillRect(0, i * 32, SIZE, 32); }
    noise(ctx, r, m.base, 0.2, 3000, 2);
  },
  circles(ctx, r, m) {
    blocks(ctx, r, m, 2, 128, 128, 4, shade(m.base, -0.45));
    ctx.strokeStyle = m.accent; ctx.lineWidth = 4;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const cx = x * 128 + 64, cy = y * 128 + 64; for (const rad of [40, 24, 8]) { ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 7); ctx.stroke(); } }
  },
  gold(ctx, r, m) {
    blocks(ctx, r, m, 4, 128, 128, 3, shade(m.accent, -0.3));
    ctx.strokeStyle = shade(m.base, 0.4); ctx.lineWidth = 3;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { ctx.beginPath(); ctx.moveTo(x * 128 + 64, y * 64 + 12); ctx.lineTo(x * 128 + 92, y * 64 + 32); ctx.lineTo(x * 128 + 64, y * 64 + 52); ctx.lineTo(x * 128 + 36, y * 64 + 32); ctx.closePath(); ctx.stroke(); }
  },
  glow(ctx, r, m) {
    blocks(ctx, r, m, 4, 128, 128, 6, shade(m.base, -0.6));
    const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 180);
    g.addColorStop(0, m.accent); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.5; ctx.fillStyle = g; ctx.fillRect(0, 0, SIZE, SIZE); ctx.globalAlpha = 1;
  },
  glow_runes(ctx, r, m) {
    blocks(ctx, r, m, 4, 128, 128, 4, shade(m.base, -0.5));
    ctx.strokeStyle = m.accent; ctx.lineWidth = 4;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) { const cx = x * 128 + 64, cy = y * 64 + 32; ctx.beginPath(); ctx.moveTo(cx - 18, cy); ctx.lineTo(cx, cy - 16); ctx.lineTo(cx + 18, cy); ctx.lineTo(cx, cy + 16); ctx.closePath(); ctx.stroke(); }
  },
  dirt(ctx, r, m) { ctx.fillStyle = m.base; ctx.fillRect(0, 0, SIZE, SIZE); noise(ctx, r, m.base, 0.35, 3500, 4); noise(ctx, r, m.accent, 0.2, 500, 3); },
  thatch(ctx, r, m) {
    ctx.fillStyle = shade(m.base, -0.3); ctx.fillRect(0, 0, SIZE, SIZE);
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 260; i++) {
        const x = r() * SIZE, y = row * 64 + r() * 10;
        ctx.strokeStyle = shade(m.base, (r() - 0.4) * 0.5); ctx.lineWidth = 1 + r() * 1.5;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 6, y + 58 + r() * 10); ctx.stroke();
      }
      ctx.fillStyle = shade(m.accent, -0.2); ctx.fillRect(0, row * 64 + 60, SIZE, 4);
    }
  },
  shingles(ctx, r, m) {
    const rows = 8, h = SIZE / rows;
    ctx.fillStyle = shade(m.accent, -0.3); ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < rows; i++) {
      let x = (i % 2) * -16 - r() * 10;
      while (x < SIZE) {
        const w = 26 + r() * 14;
        ctx.fillStyle = shade(m.base, (r() - 0.5) * 0.3);
        ctx.fillRect(x + 1, i * h + 1, w - 2, h - 2);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + 1, i * h + h - 5, w - 2, 4);
        x += w;
      }
    }
  },
  tiles(ctx, r, m) {
    const rows = 8, h = SIZE / rows, w = 32;
    ctx.fillStyle = shade(m.base, -0.45); ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < rows; i++) {
      for (let x = (i % 2) * (w / 2) - w; x < SIZE + w; x += w) {
        const g = ctx.createLinearGradient(x, 0, x + w, 0);
        const c = (r() - 0.5) * 0.2;
        g.addColorStop(0, shade(m.base, c - 0.25)); g.addColorStop(0.5, shade(m.base, c + 0.15)); g.addColorStop(1, shade(m.base, c - 0.3));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(x + 2, i * h); ctx.lineTo(x + w - 2, i * h); ctx.lineTo(x + w - 2, i * h + h - 8);
        ctx.quadraticCurveTo(x + w / 2, i * h + h + 4, x + 2, i * h + h - 8); ctx.closePath(); ctx.fill();
      }
      if (m.accent && m.id === 'roof_desert_shingle' && i % 3 === 0) { ctx.fillStyle = m.accent; ctx.globalAlpha = 0.6; ctx.fillRect(0, i * h + h - 6, SIZE, 4); ctx.globalAlpha = 1; }
    }
  },
  scales(ctx, r, m) {
    const rows = 8, h = SIZE / rows, w = 32;
    ctx.fillStyle = shade(m.base, -0.5); ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < rows; i++) {
      for (let x = (i % 2) * (w / 2) - w; x < SIZE + w; x += w) {
        ctx.fillStyle = shade(m.base, (r() - 0.5) * 0.25);
        ctx.beginPath(); ctx.moveTo(x, i * h); ctx.lineTo(x + w, i * h); ctx.lineTo(x + w, i * h + h * 0.6); ctx.arc(x + w / 2, i * h + h * 0.6, w / 2, 0, Math.PI); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = m.accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
  },
  leaves(ctx, r, m) {
    ctx.fillStyle = shade(m.base, -0.4); ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 160; i++) {
      const x = r() * SIZE, y = r() * SIZE, a = (r() - 0.5) * 0.8 + Math.PI / 2;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = shade(m.base, (r() - 0.5) * 0.4);
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 7, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = shade(m.accent, -0.2); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(34, 0); ctx.stroke();
      ctx.restore();
    }
  },
};

export function paintMaterial(mat) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  const paint = PAINTERS[mat.pattern] || PAINTERS.rough;
  paint(ctx, rng(hashStr(mat.id)), mat);
  return canvas;
}

export function swatch(canvas, px = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  c.getContext('2d').drawImage(canvas, 0, 0, SIZE / 2, SIZE / 2, 0, 0, px, px);
  return c.toDataURL('image/png');
}
