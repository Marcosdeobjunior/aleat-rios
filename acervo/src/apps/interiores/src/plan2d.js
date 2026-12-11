// Planta 2D em canvas: desenho, zoom, pan, arrastar, girar e cotas.
import { corners, bounds, containsPoint, snapOpening, clearances, WALL_T, fmtNum } from './model.js';

const SNAP = 0.05;

export class Plan2D {
  constructor(canvas, app) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.app = app; // { room(), selected(), select(id), changed(commit), issues() }
    this.scale = 100; // px por metro
    this.ox = 60; this.oy = 60;
    this.snap = true;
    this.drag = null;
    this.hover = null;
    this.cursor = null;
    this._bind();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.resize();
  }

  resize() {
    const r = this.cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.cv.width = Math.max(1, r.width * dpr); this.cv.height = Math.max(1, r.height * dpr);
    this.cv.style.width = `${r.width}px`; this.cv.style.height = `${r.height}px`;
    this.dpr = dpr; this.w = r.width; this.h = r.height;
    if (!this._fitted && r.width > 0) { this.fit(); this._fitted = true; }
    this.draw();
  }

  fit() {
    const room = this.app.room();
    if (!room || !this.w) return;
    const pad = 70;
    this.scale = Math.min((this.w - pad * 2) / room.width, (this.h - pad * 2) / room.length);
    this.scale = Math.max(20, Math.min(400, this.scale));
    this.ox = (this.w - room.width * this.scale) / 2;
    this.oy = (this.h - room.length * this.scale) / 2;
    this.draw();
  }

  toWorld(px, py) { return [(px - this.ox) / this.scale, (py - this.oy) / this.scale]; }
  toScreen(x, y) { return [this.ox + x * this.scale, this.oy + y * this.scale]; }
  snapV(v) { return this.snap ? Math.round(v / SNAP) * SNAP : v; }

  hit(x, y) {
    const room = this.app.room();
    const sel = this.app.selected();
    // alça de giro do selecionado
    if (sel && !sel.opening) {
      const [hx, hy] = this.rotHandle(sel);
      const [sx, sy] = this.toScreen(x, y);
      if (Math.hypot(sx - hx, sy - hy) < 10) return { item: sel, mode: 'rotate' };
    }
    // de cima para baixo: aberturas, objetos altos, tapetes por último
    const order = [...room.items].sort((a, b) => zOrder(b) - zOrder(a));
    for (const it of order) {
      const probe = it.opening ? { ...it, d: Math.max(it.d, 0.3) } : it;
      if (containsPoint(probe, x, y)) return { item: it, mode: 'move' };
    }
    return null;
  }

  rotHandle(it) {
    const t = (it.rot * Math.PI) / 180;
    const off = it.d / 2 + 22 / this.scale;
    const [x, y] = [it.x + Math.sin(t) * off, it.y - Math.cos(t) * off];
    return this.toScreen(x, y);
  }

  _bind() {
    const cv = this.cv;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      const [px, py] = pos(e);
      const [x, y] = this.toWorld(px, py);
      if (e.button === 1 || e.button === 2 || this.spaceDown) {
        this.drag = { mode: 'pan', px, py, ox: this.ox, oy: this.oy };
        return;
      }
      const h = this.hit(x, y);
      if (!h) { this.app.select(null); this.drag = { mode: 'pan', px, py, ox: this.ox, oy: this.oy }; return; }
      this.app.select(h.item.id);
      if (e.altKey && h.mode === 'move') { // Alt+arrastar duplica
        const copy = this.app.duplicate(h.item.id, 0, 0);
        if (copy) h.item = copy;
      }
      this.drag = { mode: h.mode, item: h.item, dx: h.item.x - x, dy: h.item.y - y, moved: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const [px, py] = pos(e);
      const [x, y] = this.toWorld(px, py);
      this.cursor = [x, y];
      this.app.cursor(x, y);
      const d = this.drag;
      if (!d) {
        const h = this.hit(x, y);
        this.hover = h?.item.id || null;
        cv.style.cursor = h ? (h.mode === 'rotate' ? 'grab' : 'move') : 'default';
        this.draw();
        return;
      }
      if (d.mode === 'pan') { this.ox = d.ox + px - d.px; this.oy = d.oy + py - d.py; this.draw(); return; }
      const it = d.item, room = this.app.room();
      d.moved = true;
      if (d.mode === 'move') {
        let nx = this.snapV(x + d.dx), ny = this.snapV(y + d.dy);
        if (it.opening) { snapOpening(room, it, nx, ny); }
        else {
          [nx, ny] = this.snapToWalls(room, it, nx, ny);
          it.x = nx; it.y = ny;
        }
      } else if (d.mode === 'rotate') {
        let a = (Math.atan2(x - it.x, -(y - it.y)) * 180) / Math.PI;
        a = e.shiftKey ? Math.round(a) : Math.round(a / 15) * 15;
        it.rot = ((a % 360) + 360) % 360;
      }
      this.app.changed(false);
    });
    const end = () => {
      if (this.drag && this.drag.mode !== 'pan' && this.drag.moved) this.app.changed(true);
      this.drag = null;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { this.cursor = null; this.hover = null; this.draw(); });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('dblclick', () => this.app.focusProps());
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [px, py] = pos(e);
      const [x, y] = this.toWorld(px, py);
      const f = Math.exp(-e.deltaY * 0.0015);
      this.scale = Math.max(15, Math.min(600, this.scale * f));
      this.ox = px - x * this.scale; this.oy = py - y * this.scale;
      this.draw();
    }, { passive: false });
    // soltar itens do catálogo
    cv.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    cv.addEventListener('drop', (e) => {
      e.preventDefault();
      const id = e.dataTransfer.getData('text/catalog');
      if (!id) return;
      const [px, py] = pos(e);
      const [x, y] = this.toWorld(px, py);
      this.app.addItem(id, this.snapV(x), this.snapV(y));
    });
  }

  // Encosta o móvel na parede quando chega a menos de 8 cm dela.
  snapToWalls(room, it, nx, ny) {
    const probe = { ...it, x: nx, y: ny };
    const b = bounds(corners(probe));
    const m = 0.08;
    if (Math.abs(b.x0) < m) nx -= b.x0; else if (Math.abs(room.width - b.x1) < m) nx += room.width - b.x1;
    if (Math.abs(b.y0) < m) ny -= b.y0; else if (Math.abs(room.length - b.y1) < m) ny += room.length - b.y1;
    return [nx, ny];
  }

  draw() {
    const room = this.app.room();
    const c = this.ctx, s = this.scale;
    if (!room) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#efebe4';
    c.fillRect(0, 0, this.w, this.h);
    this.drawGrid(room);

    c.save();
    c.translate(this.ox, this.oy);
    c.scale(s, s);
    // piso
    c.fillStyle = room.floorColor;
    c.fillRect(0, 0, room.width, room.length);
    drawFloorPattern(c, room, s);
    // paredes
    const T = WALL_T;
    c.fillStyle = '#3b3631';
    c.fillRect(-T, -T, room.width + 2 * T, T);
    c.fillRect(-T, room.length, room.width + 2 * T, T);
    c.fillRect(-T, 0, T, room.length);
    c.fillRect(room.width, 0, T, room.length);

    const issues = this.app.issues();
    const sel = this.app.selected();
    const items = [...room.items].sort((a, b) => zOrder(a) - zOrder(b));
    for (const it of items) this.drawItem(c, it, room, { sel: sel?.id === it.id, hover: this.hover === it.id, bad: issues.has(it.id) });
    for (const it of items) this.drawLabel(c, it);
    c.restore();

    this.drawDims(room);
    if (sel && !sel.opening) this.drawClearances(room, sel);
    if (sel && !sel.opening) {
      const [hx, hy] = this.rotHandle(sel);
      const [cx, cy] = this.toScreen(sel.x, sel.y);
      c.strokeStyle = '#2335c4'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(hx, hy); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(hx, hy, 6.5, 0, Math.PI * 2); c.fill(); c.stroke();
      c.beginPath(); c.arc(hx, hy, 3, -Math.PI * 0.9, Math.PI * 0.4); c.stroke();
    }
    // escala
    this.drawScaleBar();
  }

  drawGrid(room) {
    const c = this.ctx, s = this.scale;
    const step = s > 60 ? 0.5 : 1;
    const [x0, y0] = this.toWorld(0, 0), [x1, y1] = this.toWorld(this.w, this.h);
    c.lineWidth = 1;
    for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) {
      const [sx] = this.toScreen(x, 0);
      c.strokeStyle = Math.abs(x % 1) < 1e-6 ? '#ddd6cb' : '#e8e2d9';
      c.beginPath(); c.moveTo(Math.round(sx) + 0.5, 0); c.lineTo(Math.round(sx) + 0.5, this.h); c.stroke();
    }
    for (let y = Math.floor(y0 / step) * step; y <= y1; y += step) {
      const [, sy] = this.toScreen(0, y);
      c.strokeStyle = Math.abs(y % 1) < 1e-6 ? '#ddd6cb' : '#e8e2d9';
      c.beginPath(); c.moveTo(0, Math.round(sy) + 0.5); c.lineTo(this.w, Math.round(sy) + 0.5); c.stroke();
    }
  }

  drawItem(c, it, room, st) {
    const s = this.scale;
    c.save();
    c.translate(it.x, it.y);
    c.rotate((it.rot * Math.PI) / 180);
    const w = it.w, d = it.d, lw = 1 / s;
    if (it.opening) {
      drawOpening(c, it, room, s);
    } else {
      c.globalAlpha = it.elev >= 1.2 ? 0.55 : 1;
      drawSymbol(c, it, lw);
      c.globalAlpha = 1;
    }
    // contorno de estado
    if (st.sel || st.hover || st.bad) {
      c.lineWidth = (st.sel ? 2.5 : 1.5) * lw;
      c.strokeStyle = st.bad ? '#d03b2f' : st.sel ? '#2335c4' : 'rgba(192,102,63,.6)';
      c.setLineDash(st.bad && !st.sel ? [5 * lw, 3 * lw] : []);
      const pad = 3 * lw, dd = it.opening ? Math.max(d, 0.2) : d;
      c.strokeRect(-w / 2 - pad, -dd / 2 - pad, w + pad * 2, dd + pad * 2);
      c.setLineDash([]);
    }
    c.restore();
  }

  drawLabel(c, it) {
    const s = this.scale, w = it.w, d = it.d;
    c.save();
    c.translate(it.x, it.y);
    if (!it.opening && s * Math.min(w, d) > 34 && !['tv', 'frame', 'rug', 'pendant'].includes(it.shape)) {
      const fs = Math.min(12, Math.max(9, s * 0.11));
      const t = (it.rot * Math.PI) / 180;
      const span = s * (Math.abs(w * Math.cos(t)) + Math.abs(d * Math.sin(t)));
      c.scale(1 / s, 1 / s);
      c.font = `500 ${fs}px Instrument Sans, system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      const label = it.name.length > 22 ? it.name.slice(0, 21) + '…' : it.name;
      const tw = c.measureText(label).width;
      if (tw < span - 6) {
        c.fillStyle = 'rgba(255,255,255,.82)';
        c.fillRect(-tw / 2 - 4, -fs / 2 - 3, tw + 8, fs + 6);
        c.fillStyle = '#2b2722';
        c.fillText(label, 0, 0);
      }
    }
    c.restore();
  }

  drawDims(room) {
    const c = this.ctx;
    const [x0, y0] = this.toScreen(0, 0), [x1, y1] = this.toScreen(room.width, room.length);
    const off = WALL_T * this.scale + 18;
    c.strokeStyle = '#7d746a'; c.fillStyle = '#4a433c'; c.lineWidth = 1;
    c.font = '600 12px Instrument Sans, system-ui, sans-serif';
    dimLine(c, x0, y0 - off, x1, y0 - off, `${fmtNum(room.width)} m`);
    dimLine(c, x0 - off, y0, x0 - off, y1, `${fmtNum(room.length)} m`);
  }

  drawClearances(room, it) {
    const c = this.ctx;
    const cl = clearances(room, it), b = cl.box;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    c.save();
    c.strokeStyle = '#2335c4'; c.fillStyle = '#9a4a28'; c.lineWidth = 1;
    c.setLineDash([4, 3]);
    c.font = '600 11px Instrument Sans, system-ui, sans-serif';
    const seg = (ax, ay, bx, by, v) => {
      if (v < 0.005) return;
      const [p, q] = this.toScreen(ax, ay), [r, t] = this.toScreen(bx, by);
      if (Math.hypot(r - p, t - q) < 14) return;
      c.beginPath(); c.moveTo(p, q); c.lineTo(r, t); c.stroke();
      const label = `${Math.round(v * 100)} cm`;
      const tw = c.measureText(label).width;
      const mx = (p + r) / 2, my = (q + t) / 2;
      c.setLineDash([]);
      c.fillStyle = '#fff'; c.fillRect(mx - tw / 2 - 3, my - 8, tw + 6, 16);
      c.fillStyle = '#9a4a28'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, mx, my);
      c.setLineDash([4, 3]);
    };
    seg(0, cy, b.x0, cy, cl.left);
    seg(b.x1, cy, room.width, cy, cl.right);
    seg(cx, 0, cx, b.y0, cl.top);
    seg(cx, b.y1, cx, room.length, cl.bottom);
    c.restore();
  }

  drawScaleBar() {
    const c = this.ctx;
    const m = this.scale >= 80 ? 1 : this.scale >= 30 ? 2 : 5;
    const len = m * this.scale, x = 16, y = this.h - 18;
    c.strokeStyle = '#4a433c'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x, y); c.lineTo(x + len, y); c.lineTo(x + len, y - 5); c.stroke();
    c.fillStyle = '#4a433c'; c.font = '600 11px Instrument Sans, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom';
    c.fillText(`${m} m`, x + len + 6, y + 2);
  }

  exportPNG() {
    return this.cv.toDataURL('image/png');
  }
}

const zOrder = (it) => (it.opening ? 100 : it.shape === 'rug' ? 0 : 10 + it.elev);

function dimLine(c, x0, y0, x1, y1, label) {
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  const tick = (x, y) => { c.beginPath(); c.moveTo(x - 4, y + 4); c.lineTo(x + 4, y - 4); c.stroke(); };
  tick(x0, y0); tick(x1, y1);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  c.save(); c.translate(mx, my);
  if (x0 === x1) c.rotate(-Math.PI / 2);
  const tw = c.measureText(label).width;
  c.fillStyle = '#efebe4'; c.fillRect(-tw / 2 - 5, -8, tw + 10, 16);
  c.fillStyle = '#4a433c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, 0, 0);
  c.restore();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

function drawFloorPattern(c, room, s) {
  if (s < 25) return;
  c.save();
  c.strokeStyle = 'rgba(0,0,0,.06)'; c.lineWidth = 1 / s;
  const plank = 0.2;
  for (let y = plank; y < room.length; y += plank) { c.beginPath(); c.moveTo(0, y); c.lineTo(room.width, y); c.stroke(); }
  c.restore();
}

function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

// Símbolo de cada móvel visto de cima (frente = +y local).
function drawSymbol(c, it, lw) {
  const w = it.w, d = it.d, x = -w / 2, y = -d / 2, col = it.color;
  const dark = shade(col, -0.35), mid = shade(col, -0.12), light = shade(col, 0.25);
  c.lineWidth = lw; c.strokeStyle = dark;
  const box = (bx, by, bw, bh, fill, r = 0.03) => { rr(c, bx, by, bw, bh, r); c.fillStyle = fill; c.fill(); c.stroke(); };
  switch (it.shape) {
    case 'sofa': case 'armchair': {
      const back = Math.min(0.22, d * 0.28), arm = Math.min(0.2, w * 0.14);
      box(x, y, w, d, mid, 0.06);
      box(x, y, w, back, dark, 0.05);
      box(x, y, arm, d, dark, 0.05); box(x + w - arm, y, arm, d, dark, 0.05);
      const n = it.shape === 'armchair' ? 1 : Math.max(2, Math.round((w - 2 * arm) / 0.65));
      const cw = (w - 2 * arm) / n;
      for (let i = 0; i < n; i++) box(x + arm + i * cw + 0.01, y + back + 0.01, cw - 0.02, d - back - 0.04, light, 0.04);
      break;
    }
    case 'sofaL': {
      const back = 0.22, seat = 0.9;
      c.fillStyle = mid; c.beginPath();
      c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + d); c.lineTo(x + w - seat, y + d); c.lineTo(x + w - seat, y + seat); c.lineTo(x, y + seat); c.closePath(); c.fill(); c.stroke();
      box(x, y, w, back, dark, 0.05); box(x + w - back, y, back, d, dark, 0.05); box(x, y, 0.2, seat, dark, 0.05);
      box(x + 0.22, y + back + 0.02, w - seat - 0.25, seat - back - 0.05, light, 0.04);
      box(x + w - seat + 0.02, y + back + 0.02, seat - back - 0.05, d - back - 0.05, light, 0.04);
      break;
    }
    case 'bed': {
      box(x, y, w, d, mid, 0.04);
      box(x + 0.03, y + 0.06, w - 0.06, d - 0.09, light, 0.05);
      box(x, y, w, 0.06, dark, 0.02);
      const n = w > 1.2 ? 2 : 1, pw = (w - 0.2) / n - 0.05;
      for (let i = 0; i < n; i++) box(x + 0.1 + i * (pw + 0.1), y + 0.12, pw, 0.32, '#ffffff', 0.06);
      c.fillStyle = shade(col, -0.05); rr(c, x + 0.03, y + d * 0.45, w - 0.06, d * 0.53, 0.04); c.fill(); c.stroke();
      break;
    }
    case 'table': case 'tableL': {
      if (it.shape === 'tableL') {
        const t = Math.min(0.65, d * 0.55);
        c.fillStyle = light; c.beginPath();
        c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + t); c.lineTo(x + t, y + t); c.lineTo(x + t, y + d); c.lineTo(x, y + d); c.closePath(); c.fill(); c.stroke();
      } else {
        box(x, y, w, d, light, 0.03);
        c.strokeStyle = mid; rr(c, x + 0.04, y + 0.04, w - 0.08, d - 0.08, 0.02); c.stroke();
      }
      break;
    }
    case 'roundtable': case 'stool': case 'pendant': {
      c.beginPath(); c.ellipse(0, 0, w / 2, d / 2, 0, 0, Math.PI * 2); c.fillStyle = light; c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, 0, w / 2.6, d / 2.6, 0, 0, Math.PI * 2); c.strokeStyle = mid; c.stroke();
      break;
    }
    case 'chair': case 'officechair': {
      box(x + 0.03, y + 0.06, w - 0.06, d - 0.08, light, 0.05);
      box(x, y, w, 0.08, dark, 0.03);
      break;
    }
    case 'wardrobe': {
      box(x, y, w, d, light, 0.01);
      const n = Math.max(2, Math.round(w / 0.5));
      for (let i = 1; i < n; i++) { c.beginPath(); c.moveTo(x + (w * i) / n, y); c.lineTo(x + (w * i) / n, y + d); c.stroke(); }
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + d); c.moveTo(x + w, y); c.lineTo(x, y + d); c.strokeStyle = shade(col, -0.15); c.stroke();
      break;
    }
    case 'cabinet': case 'counter': case 'panel': {
      box(x, y, w, d, light, 0.01);
      c.beginPath(); c.moveTo(x, y + d - 0.03); c.lineTo(x + w, y + d - 0.03); c.stroke();
      if (it.shape === 'counter') {
        rr(c, -Math.min(0.25, w / 3), y + 0.08, Math.min(0.5, w * 0.66), d - 0.18, 0.06); c.fillStyle = '#e6eef0'; c.fill(); c.stroke();
        c.beginPath(); c.arc(0, y + 0.06, 0.025, 0, Math.PI * 2); c.fillStyle = '#999'; c.fill();
      }
      break;
    }
    case 'shelf': {
      box(x, y, w, d, light, 0.01);
      for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + (w * i) / 4, y); c.lineTo(x + (w * i) / 4, y + d); c.stroke(); }
      break;
    }
    case 'tv': case 'frame': case 'curtain': {
      box(x, y, w, Math.max(d, 0.04), it.shape === 'tv' ? '#1d1d1f' : col, 0.005);
      if (it.shape === 'curtain') { c.strokeStyle = dark; for (let i = 0; i <= w; i += 0.12) { c.beginPath(); c.arc(x + i, 0, 0.04, 0, Math.PI); c.stroke(); } }
      break;
    }
    case 'rug': {
      c.fillStyle = col; c.fillRect(x, y, w, d);
      c.strokeStyle = shade(col, -0.2); c.setLineDash([0.04, 0.03]); c.strokeRect(x + 0.06, y + 0.06, w - 0.12, d - 0.12); c.setLineDash([]);
      break;
    }
    case 'plant': {
      c.beginPath(); c.arc(0, 0, Math.min(w, d) / 2, 0, Math.PI * 2); c.fillStyle = '#b4805b'; c.fill();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        c.beginPath(); c.ellipse(Math.cos(a) * w * 0.2, Math.sin(a) * d * 0.2, w * 0.22, d * 0.12, a, 0, Math.PI * 2);
        c.fillStyle = i % 2 ? col : shade(col, 0.2); c.fill(); c.strokeStyle = shade(col, -0.3); c.stroke();
      }
      break;
    }
    case 'lamp': {
      c.beginPath(); c.arc(0, 0, w / 2, 0, Math.PI * 2); c.fillStyle = light; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-w / 3, 0); c.lineTo(w / 3, 0); c.moveTo(0, -d / 3); c.lineTo(0, d / 3); c.stroke();
      break;
    }
    case 'fridge': case 'stove': {
      box(x, y, w, d, light, 0.02);
      if (it.shape === 'stove') {
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.beginPath(); c.arc(a * w / 4.5, b * d / 4.5, Math.min(w, d) / 7, 0, Math.PI * 2); c.stroke(); }
      } else { c.beginPath(); c.moveTo(x + 0.04, y + d - 0.05); c.lineTo(x + w - 0.04, y + d - 0.05); c.stroke(); }
      break;
    }
    case 'toilet': {
      box(x + 0.02, y, w - 0.04, d * 0.3, light, 0.03);
      c.beginPath(); c.ellipse(0, y + d * 0.62, w / 2, d * 0.36, 0, 0, Math.PI * 2); c.fillStyle = light; c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, y + d * 0.64, w / 3.2, d * 0.24, 0, 0, Math.PI * 2); c.stroke();
      break;
    }
    case 'shower': {
      c.fillStyle = 'rgba(160,200,215,.35)'; c.fillRect(x, y, w, d); c.strokeRect(x, y, w, d);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + d); c.moveTo(x + w, y); c.lineTo(x, y + d); c.stroke();
      c.beginPath(); c.arc(0, 0, 0.04, 0, Math.PI * 2); c.fillStyle = '#888'; c.fill();
      break;
    }
    case 'bathtub': {
      box(x, y, w, d, light, 0.08);
      rr(c, x + 0.08, y + 0.08, w - 0.16, d - 0.16, 0.2); c.fillStyle = '#eef4f6'; c.fill(); c.stroke();
      break;
    }
    case 'monitor': case 'monitorc': {
      // base do pé na frente, tela fina atrás (frente = +y)
      const bw = Math.min(w * 0.45, 0.28), bd = Math.max(d * 0.75, 0.05);
      box(-bw / 2, y + d - bd, bw, bd, light, 0.03);
      c.lineWidth = 3 * lw; c.strokeStyle = '#111';
      c.beginPath();
      if (it.shape === 'monitorc') { c.moveTo(x, y + 0.035); c.quadraticCurveTo(0, y - 0.035, x + w, y + 0.035); }
      else { c.moveTo(x, y + 0.02); c.lineTo(x + w, y + 0.02); }
      c.stroke();
      break;
    }
    case 'laptop': {
      box(x, y + d * 0.1, w, d * 0.9, light, 0.015);
      box(x + 0.02, y + d * 0.35, w - 0.04, d * 0.45, mid, 0.01);
      c.lineWidth = 2.5 * lw; c.strokeStyle = '#222'; c.beginPath(); c.moveTo(x, y + d * 0.08); c.lineTo(x + w, y + d * 0.08); c.stroke();
      break;
    }
    case 'pc': {
      box(x, y, w, d, col, 0.01);
      c.strokeStyle = light; c.beginPath(); c.moveTo(x + 0.03, y + d - 0.03); c.lineTo(x + w - 0.03, y + d - 0.03); c.stroke();
      break;
    }
    default:
      box(x, y, w, d, light, 0.02);
  }
}

// Porta, janela ou vão: abre um buraco na parede e desenha o símbolo.
function drawOpening(c, it, room, s) {
  const w = it.w, T = WALL_T, lw = 1 / s;
  // a parede fica entre y = -T e y = 0 no sistema local (frente = +y = dentro)
  c.fillStyle = it.shape === 'window' ? '#f7f9fa' : room.floorColor;
  c.fillRect(-w / 2, -T - 0.002, w, T + 0.004);
  c.lineWidth = 1.5 * lw; c.strokeStyle = '#3b3631';
  if (it.shape === 'window' || it.shape === 'slider') {
    c.strokeStyle = '#5c7f8c';
    c.beginPath(); c.moveTo(-w / 2, -T * 0.66); c.lineTo(w / 2, -T * 0.66); c.moveTo(-w / 2, -T * 0.33); c.lineTo(w / 2, -T * 0.33); c.stroke();
    c.strokeStyle = '#3b3631'; c.strokeRect(-w / 2, -T, w, T);
    return;
  }
  if (it.shape === 'gap') return;
  const leaf = (hx, dir, r) => { // dobradiça em hx, abre para +y
    c.beginPath(); c.moveTo(hx, 0); c.lineTo(hx, r); c.strokeStyle = '#3b3631'; c.lineWidth = 2 * lw; c.stroke();
    c.beginPath(); c.lineWidth = lw; c.strokeStyle = '#8a8178'; c.setLineDash([4 * lw, 3 * lw]);
    if (dir > 0) c.arc(hx, 0, r, 0, Math.PI / 2); else c.arc(hx, 0, r, Math.PI / 2, Math.PI);
    c.stroke(); c.setLineDash([]);
  };
  if (it.shape === 'door2') { leaf(-w / 2, 1, w / 2); leaf(w / 2, -1, w / 2); }
  else if (it.flip) leaf(w / 2, -1, w); else leaf(-w / 2, 1, w);
}

