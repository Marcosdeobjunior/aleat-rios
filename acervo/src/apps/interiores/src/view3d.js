// Visualização 3D com three.js: paredes com vãos, móveis por primitivas,
// paredes que somem do lado da câmera, seleção e arrastar pelo piso.
import * as THREE from '../../../vendor/three.module.min.js';
import { OrbitControls } from '../../../vendor/OrbitControls.js';
import { wallSegments, snapOpening, WALL_T } from './model.js';

export class View3D {
  constructor(el, app) {
    this.el = el; this.app = app;
    this.wallMode = 'auto';
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }));
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    el.appendChild(r.domElement);

    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color('#efebe4');
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 200);
    this.controls = new OrbitControls(this.camera, r.domElement);
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.addEventListener('change', () => this.render());

    s.add(new THREE.HemisphereLight('#fffaf0', '#b9ab98', 1.6));
    const sun = (this.sun = new THREE.DirectionalLight('#fff3e0', 2.2));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    s.add(sun, sun.target);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#e4ded4', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.021; ground.receiveShadow = true;
    s.add(ground);

    this.root = new THREE.Group(); s.add(this.root);
    this.walls = [];
    this.itemGroups = new Map();
    this.mats = new Map();
    this.selBox = null;
    this.ray = new THREE.Raycaster();
    this._bindPointer();
    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
  }

  mat(color, opts = {}) {
    const key = color + JSON.stringify(opts);
    if (!this.mats.has(key)) this.mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...opts }));
    return this.mats.get(key);
  }

  resize() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.renderer.setSize(r.width, r.height);
    this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
    if (!this._placed) { this.preset('persp'); this._placed = true; }
    this.render();
  }

  preset(kind) {
    const room = this.app.room();
    if (!room) return;
    const cx = room.width / 2, cz = room.length / 2, size = Math.max(room.width, room.length);
    const c = this.camera, t = this.controls.target;
    if (kind === 'top') { t.set(cx, 0, cz); c.position.set(cx, size * 1.9 + 2, cz + 0.01); }
    else if (kind === 'eye') {
      const door = room.items.find((i) => i.opening && (i.shape === 'door' || i.shape === 'door2'));
      const p = door ? [door.x - Math.sin(door.rot * Math.PI / 180) * 0.4, door.y + Math.cos(door.rot * Math.PI / 180) * 0.4] : [0.4, 0.4];
      c.position.set(p[0], 1.6, p[1]); t.set(cx, 1.2, cz);
    } else { t.set(cx, 0.6, cz); c.position.set(cx + size * 0.9, size * 1.15 + 1, cz + size * 1.25 + 1); }
    c.updateProjectionMatrix();
    this.controls.update();
    this.render();
  }

  // Reconstrói a cena inteira do ambiente (rápido para algumas dezenas de itens).
  rebuild() {
    const room = this.app.room();
    for (const ch of [...this.root.children]) { this.root.remove(ch); disposeTree(ch); }
    this.walls = []; this.itemGroups.clear(); this.selBox = null;
    if (!room) return this.render();
    const W = room.width, L = room.length, H = room.height, T = WALL_T;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(W + 2 * T, 0.02, L + 2 * T), this.mat(room.floorColor, { roughness: 0.6 }));
    floor.position.set(W / 2, -0.01, L / 2); floor.receiveShadow = true;
    this.root.add(floor);

    const wallMat = this.mat(room.wallColor, { roughness: 0.95 });
    const topMat = this.mat('#3b3631');
    for (let w = 0; w < 4; w++) { const g = new THREE.Group(); g.userData.wall = w; this.walls.push(g); this.root.add(g); }
    for (const seg of wallSegments(room)) {
      const len = seg.to - seg.from, hgt = seg.top - seg.bottom;
      if (len <= 0.001 || hgt <= 0.001) continue;
      const horiz = seg.wall % 2 === 0;
      const geo = new THREE.BoxGeometry(horiz ? len : T, hgt, horiz ? T : len);
      const m = new THREE.Mesh(geo, [wallMat, wallMat, topMat, wallMat, wallMat, wallMat]);
      const mid = (seg.from + seg.to) / 2, y = seg.bottom + hgt / 2;
      if (seg.wall === 0) m.position.set(mid, y, -T / 2);
      if (seg.wall === 1) m.position.set(W + T / 2, y, mid);
      if (seg.wall === 2) m.position.set(mid, y, L + T / 2);
      if (seg.wall === 3) m.position.set(-T / 2, y, mid);
      m.castShadow = true; m.receiveShadow = true;
      this.walls[seg.wall].add(m);
    }
    // pilares nos cantos
    for (const [x, z, a, b] of [[-T / 2, -T / 2, 0, 3], [W + T / 2, -T / 2, 0, 1], [W + T / 2, L + T / 2, 2, 1], [-T / 2, L + T / 2, 2, 3]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(T, H, T), [wallMat, wallMat, topMat, wallMat, wallMat, wallMat]);
      m.position.set(x, H / 2, z); m.castShadow = true; m.userData.corner = [a, b];
      this.root.add(m); this.walls.push(m);
    }

    for (const it of room.items) {
      const g = buildItem(it, room, this.mat.bind(this));
      g.position.set(it.x, 0, it.y);
      g.rotation.y = (-it.rot * Math.PI) / 180;
      g.userData.id = it.id;
      g.traverse((o) => { if (o.isMesh) { o.castShadow = !o.material.transparent; o.receiveShadow = true; } });
      this.root.add(g);
      this.itemGroups.set(it.id, g);
    }

    const sz = Math.max(W, L);
    this.sun.position.set(W / 2 - sz * 0.6, sz * 1.6 + 3, L / 2 - sz * 0.9);
    this.sun.target.position.set(W / 2, 0, L / 2);
    const sc = this.sun.shadow.camera; const e = sz * 0.9 + 1;
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 0.5; sc.far = sz * 6 + 10; sc.updateProjectionMatrix();
    this.updateSelection();
  }

  updateSelection() {
    if (this.selBox) { this.selBox.parent?.remove(this.selBox); disposeTree(this.selBox); this.selBox = null; }
    const sel = this.app.selected();
    const g = sel && this.itemGroups.get(sel.id);
    if (g) {
      const dd = sel.opening ? WALL_T + 0.04 : sel.d + 0.04;
      const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(sel.w + 0.04, sel.h + 0.04, dd));
      const box = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#2335c4', depthTest: false }));
      box.renderOrder = 10;
      box.position.set(0, sel.elev + sel.h / 2, sel.opening ? -WALL_T / 2 : 0);
      g.add(box); this.selBox = box;
    }
    this.render();
  }

  updateWallVisibility() {
    const room = this.app.room();
    if (!room) return;
    const p = this.camera.position;
    const hide = [p.z < 0, p.x > room.width, p.z > room.length, p.x < 0];
    const auto = this.wallMode === 'auto';
    const top = p.y > 2.5 * Math.hypot(p.x - room.width / 2, p.z - room.length / 2); // quase de cima
    for (const w of this.walls) {
      if (w.userData.corner) { const [a, b] = w.userData.corner; w.visible = !auto || top || !(hide[a] || hide[b]); }
      else w.visible = !auto || top || !hide[w.userData.wall];
    }
  }

  render() {
    if (!this.el.offsetParent) return; // escondido
    this.updateWallVisibility();
    this.renderer.render(this.scene, this.camera);
  }

  exportPNG() { this.render(); return this.renderer.domElement.toDataURL('image/png'); }

  _bindPointer() {
    const dom = this.renderer.domElement;
    const ndc = (e) => { const r = dom.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    const pick = (e) => {
      this.ray.setFromCamera(ndc(e), this.camera);
      const groups = [...this.itemGroups.values()].filter((g) => g.visible);
      const hits = this.ray.intersectObjects(groups, true).filter((h) => h.object.visible && h.object.type === 'Mesh');
      for (const h of hits) {
        let o = h.object; while (o && !o.userData.id) o = o.parent;
        if (o) return o.userData.id;
      }
      return null;
    };
    const floorPoint = (e) => {
      this.ray.setFromCamera(ndc(e), this.camera);
      const pt = new THREE.Vector3();
      return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt) ? pt : null;
    };
    let drag = null, down = null;
    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY };
      const id = pick(e);
      if (id && id === this.app.selected()?.id) {
        const it = this.app.selected(), p = floorPoint(e);
        if (p) { drag = { it, dx: it.x - p.x, dz: it.y - p.z, moved: false }; this.controls.enabled = false; dom.setPointerCapture(e.pointerId); }
      }
    });
    dom.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const p = floorPoint(e); if (!p) return;
      const room = this.app.room();
      const nx = Math.round((p.x + drag.dx) / 0.05) * 0.05, nz = Math.round((p.z + drag.dz) / 0.05) * 0.05;
      if (drag.it.opening) snapOpening(room, drag.it, nx, nz); else { drag.it.x = nx; drag.it.y = nz; }
      drag.moved = true;
      const g = this.itemGroups.get(drag.it.id);
      if (g) { g.position.set(drag.it.x, 0, drag.it.y); g.rotation.y = (-drag.it.rot * Math.PI) / 180; }
      this.app.changed(false, 'from3d');
      this.render();
    });
    dom.addEventListener('pointerup', (e) => {
      this.controls.enabled = true;
      if (drag) { const moved = drag.moved; drag = null; if (moved) { this.app.changed(true); return; } }
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4) this.app.select(pick(e));
      down = null;
    });
  }
}

function disposeTree(o) {
  o.traverse((c) => { if (c.geometry) c.geometry.dispose(); });
}

function shade(hex, f) {
  const c = new THREE.Color(hex);
  if (f < 0) c.multiplyScalar(1 + f); else c.lerp(new THREE.Color('#ffffff'), f);
  return '#' + c.getHexString();
}

// Monta um móvel com primitivas. Sistema local: x = largura, z = profundidade
// (frente em +z), y para cima a partir do chão; elev já incluído.
function buildItem(it, room, mat) {
  const g = new THREE.Group();
  const { w, d, h, elev: e } = it, col = it.color;
  const dark = shade(col, -0.3), light = shade(col, 0.25);
  const B = (bw, bh, bd, x, y, z, c = col, o = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(bw, 0.005), Math.max(bh, 0.005), Math.max(bd, 0.005)), mat(c, o));
    m.position.set(x, e + y + bh / 2, z); g.add(m); return m;
  };
  const C = (rt, rb, ch, x, y, z, c = col, o = {}, seg = 24) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, Math.max(ch, 0.005), seg), mat(c, o));
    m.position.set(x, e + y + ch / 2, z); g.add(m); return m;
  };
  const legs = (top, inset = 0.04, r = 0.022, c = dark) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(r, r, top, sx * (w / 2 - inset), 0, sz * (d / 2 - inset), c, {}, 10);
  };
  switch (it.shape) {
    case 'sofa': case 'armchair': {
      const seatH = 0.42, back = Math.min(0.22, d * 0.28), arm = Math.min(0.18, w * 0.14);
      B(w, seatH - 0.1, d, 0, 0.06, 0, dark);
      B(w, h - 0.06, back, 0, 0.06, -d / 2 + back / 2);
      B(arm, 0.62 - 0.06, d, -w / 2 + arm / 2, 0.06, 0); B(arm, 0.62 - 0.06, d, w / 2 - arm / 2, 0.06, 0);
      const n = it.shape === 'armchair' ? 1 : Math.max(2, Math.round((w - 2 * arm) / 0.65)), cw = (w - 2 * arm) / n;
      for (let i = 0; i < n; i++) B(cw - 0.02, 0.14, d - back - 0.03, -w / 2 + arm + cw * (i + 0.5), seatH - 0.04, back / 2, light);
      legs(0.06, 0.06, 0.02, '#3a2f26');
      break;
    }
    case 'sofaL': {
      const seat = 0.9, back = 0.22, sH = 0.42;
      B(w, sH - 0.06, seat, 0, 0.06, -d / 2 + seat / 2, dark);
      B(seat, sH - 0.06, d - seat, w / 2 - seat / 2, 0.06, seat / 2, dark);
      B(w, h - 0.06, back, 0, 0.06, -d / 2 + back / 2);
      B(back, h - 0.06, d, w / 2 - back / 2, 0.06, 0);
      B(0.2, 0.62 - 0.06, seat, -w / 2 + 0.1, 0.06, -d / 2 + seat / 2);
      B(w - seat - 0.22, 0.14, seat - back - 0.03, -w / 2 + 0.2 + (w - seat - 0.2) / 2, sH, -d / 2 + back + (seat - back) / 2, light);
      B(seat - back - 0.03, 0.14, d - back - 0.03, w / 2 - back - (seat - back) / 2, sH, back / 2, light);
      break;
    }
    case 'bed': {
      const frame = Math.min(0.3, h * 0.55), mat_ = h - frame;
      B(w, frame, d, 0, 0, 0, shade(col, -0.25));
      B(w - 0.06, mat_, d - 0.08, 0, frame, 0.02, '#f7f5f0');
      B(w - 0.02, 0.05, (d - 0.08) * 0.58, 0, frame + mat_ - 0.02, d * 0.2, col);
      B(w, Math.max(h + 0.45, 0.9), 0.07, 0, 0, -d / 2 + 0.035, dark);
      const n = w > 1.2 ? 2 : 1, pw = (w - 0.2) / n - 0.05;
      for (let i = 0; i < n; i++) B(pw, 0.12, 0.32, -w / 2 + 0.1 + pw / 2 + i * (pw + 0.1), h, -d / 2 + 0.3, '#ffffff');
      break;
    }
    case 'table': case 'tableL': {
      const top = 0.04;
      if (it.shape === 'tableL') {
        const t = Math.min(0.65, d * 0.55);
        B(w, top, t, 0, h - top, -d / 2 + t / 2);
        B(t, top, d - t, -w / 2 + t / 2, h - top, t / 2);
        for (const [x, z] of [[-w / 2 + 0.04, -d / 2 + 0.04], [w / 2 - 0.04, -d / 2 + 0.04], [w / 2 - 0.04, -d / 2 + t - 0.04], [-w / 2 + 0.04, d / 2 - 0.04], [-w / 2 + t - 0.04, d / 2 - 0.04]])
          C(0.022, 0.022, h - top, x, 0, z, dark, {}, 10);
      } else {
        B(w, top, d, 0, h - top, 0);
        legs(h - top);
      }
      break;
    }
    case 'roundtable': {
      C(w / 2, w / 2, 0.04, 0, h - 0.04, 0);
      C(0.04, 0.04, h - 0.04, 0, 0, 0, dark, {}, 12);
      C(w / 5, w / 4, 0.03, 0, 0, 0, dark);
      break;
    }
    case 'stool': {
      if (h < 0.5) { C(w / 2, w / 2, h, 0, 0, 0); break; }
      C(w / 2, w / 2, 0.05, 0, h - 0.05, 0);
      C(0.025, 0.025, h - 0.05, 0, 0, 0, dark, {}, 10);
      C(w / 3, w / 3, 0.02, 0, 0, 0, dark);
      break;
    }
    case 'chair': {
      const sH = 0.45;
      B(w, 0.04, d - 0.04, 0, sH - 0.04, 0.02, light);
      B(w, h - sH, 0.04, 0, sH, -d / 2 + 0.02);
      legs(sH - 0.04, 0.04, 0.015, col);
      break;
    }
    case 'officechair': {
      const sH = 0.48;
      B(w * 0.85, 0.08, d * 0.8, 0, sH - 0.08, 0.03, col);
      B(w * 0.8, h - sH - 0.05, 0.06, 0, sH + 0.05, -d / 2 + 0.06, col);
      C(0.025, 0.025, sH - 0.1, 0, 0.06, 0, '#777', { metalness: 0.6 }, 10);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const m = B(w / 2, 0.03, 0.04, Math.cos(a) * w / 4, 0.03, Math.sin(a) * w / 4, '#333'); m.rotation.y = -a; }
      break;
    }
    case 'cabinet': case 'counter': {
      B(w, h - 0.03, d - 0.02, 0, 0, 0.01 - 0.0);
      B(w, 0.03, d, 0, h - 0.03, 0, it.shape === 'counter' ? '#e8e4dc' : light);
      const n = Math.max(1, Math.round(w / 0.45));
      for (let i = 1; i < n; i++) B(0.006, h - 0.1, 0.006, -w / 2 + (w * i) / n, 0.05, d / 2, dark);
      for (let i = 0; i < n; i++) B(0.012, 0.12, 0.02, -w / 2 + (w * (i + 0.5)) / n + 0.08, h - 0.25, d / 2 + 0.005, '#8a8580', { metalness: 0.6 });
      if (it.shape === 'counter') {
        B(Math.min(0.5, w * 0.6), 0.012, d - 0.2, 0, h - 0.004, 0.02, '#bfc7ca', { metalness: 0.5, roughness: 0.3 });
        C(0.015, 0.015, 0.25, 0, h, -d / 2 + 0.07, '#9aa0a3', { metalness: 0.8, roughness: 0.3 }, 10);
      }
      break;
    }
    case 'wardrobe': {
      B(w, h, d, 0, 0, 0);
      const n = Math.max(2, Math.round(w / 0.5));
      for (let i = 1; i < n; i++) B(0.008, h - 0.04, 0.006, -w / 2 + (w * i) / n, 0.02, d / 2, dark);
      for (let i = 0; i < n; i++) B(0.015, 0.3, 0.025, -w / 2 + (w * (i + 0.5)) / n + (i % 2 ? -0.18 : 0.18) * Math.min(1, w / n / 0.5), h * 0.45, d / 2 + 0.01, '#8a8580', { metalness: 0.6 });
      break;
    }
    case 'shelf': {
      const t = 0.025;
      B(t, h, d, -w / 2 + t / 2, 0, 0); B(t, h, d, w / 2 - t / 2, 0, 0);
      const n = Math.max(1, Math.round(h / 0.35));
      for (let i = 0; i <= n; i++) B(w, t, d, 0, Math.min(h - t, (h / n) * i), 0);
      if (h > 0.6) for (let i = 0; i < n; i++) {
        const y = (h / n) * i + t;
        for (let k = 0; k < 3; k++) B(0.03 + (k % 2) * 0.01, Math.min(0.24, h / n - 0.06) * (0.75 + 0.25 * ((i + k) % 2)), d * 0.7, -w / 2 + 0.12 + k * 0.05 + (i % 2) * 0.2, y, 0, ['#6b8f9c', '#2335c4', '#d8cbb3'][(i + k) % 3]);
      }
      break;
    }
    case 'panel': B(w, h, d, 0, 0, 0); break;
    case 'tv': {
      B(w, h, 0.04, 0, 0, 0, '#141416', { roughness: 0.25, metalness: 0.3 });
      B(w - 0.03, h - 0.03, 0.002, 0, 0.015, 0.021, '#22252b', { roughness: 0.1 });
      break;
    }
    case 'frame': {
      B(w, h, d, 0, 0, 0, '#3b3631');
      B(w - 0.06, h - 0.06, 0.004, 0, 0.03, d / 2, col, it.shape === 'frame' && it.catalogId === 'espelho' ? { metalness: 0.9, roughness: 0.05 } : {});
      break;
    }
    case 'curtain': {
      const n = Math.max(3, Math.round(w / 0.12));
      for (let i = 0; i < n; i++) B(w / n + 0.01, h - 0.05, 0.03, -w / 2 + (w * (i + 0.5)) / n, 0, (i % 2 ? 0.02 : -0.02), i % 2 ? col : shade(col, -0.06));
      C(0.012, 0.012, w + 0.2, 0, h - 0.02, 0, '#6a625a', { metalness: 0.5 }, 8).rotation.z = Math.PI / 2;
      break;
    }
    case 'rug': B(w, Math.max(h, 0.008), d, 0, 0, 0, col, { roughness: 1 }); break;
    case 'plant': {
      C(w * 0.3, w * 0.22, h * 0.3, 0, 0, 0, '#b4805b');
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(w * (0.28 + 0.06 * (i % 2)), 0), mat(i % 2 ? col : shade(col, 0.15), { flatShading: true }));
        const a = (i / 5) * Math.PI * 2;
        m.position.set(Math.cos(a) * w * 0.15, e + h * (0.55 + 0.08 * i), Math.sin(a) * w * 0.15);
        g.add(m);
      }
      break;
    }
    case 'lamp': {
      C(w * 0.35, w * 0.4, 0.03, 0, 0, 0, '#3b3631');
      C(0.012, 0.012, h - 0.3, 0, 0.03, 0, '#3b3631', { metalness: 0.6 }, 8);
      C(w * 0.3, w / 2, 0.3, 0, h - 0.3, 0, col, { emissive: col, emissiveIntensity: 0.35, side: THREE.DoubleSide });
      break;
    }
    case 'pendant': {
      const cord = Math.max(0, room.height - (e + h));
      C(0.004, 0.004, cord, 0, h, 0, '#222', {}, 6);
      C(0.03, w / 2, h, 0, 0, 0, col, { side: THREE.DoubleSide, roughness: 0.4 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), mat('#fff6d8', { emissive: '#fff1c0', emissiveIntensity: 1.5 }));
      bulb.position.set(0, e + 0.02, 0); g.add(bulb);
      break;
    }
    case 'fridge': {
      B(w, h, d - 0.02, 0, 0, -0.01, col, { metalness: 0.4, roughness: 0.35 });
      B(w - 0.01, 0.006, 0.01, 0, h * 0.62, d / 2 - 0.015, dark);
      B(0.02, 0.4, 0.03, -w / 2 + 0.06, h * 0.68, d / 2, '#999', { metalness: 0.8 });
      B(0.02, 0.4, 0.03, -w / 2 + 0.06, h * 0.12, d / 2, '#999', { metalness: 0.8 });
      break;
    }
    case 'stove': {
      B(w, h - 0.02, d, 0, 0, 0, col, { metalness: 0.4, roughness: 0.35 });
      B(w, 0.02, d, 0, h - 0.02, 0, '#1b1b1b', { roughness: 0.2 });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) C(0.06, 0.06, 0.012, (a * w) / 4.5, h, (b * d) / 4.5, '#444');
      B(w - 0.08, h * 0.45, 0.005, 0, 0.1, d / 2, '#222', { roughness: 0.15 });
      break;
    }
    case 'toilet': {
      B(w - 0.02, 0.4, d * 0.28, 0, 0.4, -d / 2 + d * 0.14, col, { roughness: 0.2 });
      const bowl = C(w / 2, w / 2.6, 0.42, 0, 0, d * 0.12, col, { roughness: 0.2 });
      bowl.scale.z = (d * 0.72) / w;
      break;
    }
    case 'shower': {
      B(w, 0.05, d, 0, 0, 0, '#f2f2f2');
      const glass = { transparent: true, opacity: 0.25, roughness: 0.05, color: '#bcd6df' };
      B(w, h - 0.05, 0.01, 0, 0.05, d / 2 - 0.005, '#bcd6df', glass);
      B(0.01, h - 0.05, d, w / 2 - 0.005, 0.05, 0, '#bcd6df', glass);
      C(0.1, 0.1, 0.02, 0, h - 0.1, -d / 2 + 0.25, '#aaa', { metalness: 0.8 });
      break;
    }
    case 'bathtub': {
      B(w, h, d, 0, 0, 0, col, { roughness: 0.2 });
      B(w - 0.14, 0.01, d - 0.14, 0, h - 0.009, 0, '#dfe9ec', { roughness: 0.1 });
      break;
    }
    case 'monitor': case 'monitorc': {
      const screenH = Math.min(h * 0.8, w * 0.62), bezel = 0.012, t = 0.035;
      const sy = h - screenH, zScreen = -d / 2 + 0.06;
      const bw = Math.min(w * 0.45, 0.28), bd = Math.max(d * 0.75, 0.05);
      B(bw, 0.015, bd, 0, 0, d / 2 - bd / 2, '#2a2a2c', { metalness: 0.4 });
      B(0.05, sy + screenH * 0.4, 0.03, 0, 0, zScreen - 0.03, '#2a2a2c', { metalness: 0.4 });
      if (it.shape === 'monitorc') {
        // curvatura 1000R: segmentos sobre um arco
        const R = 1.0, ang = w / R, n = 14, seg = (2 * R * Math.sin(ang / (2 * n))) * 1.02;
        for (let i = 0; i < n; i++) {
          const a = -ang / 2 + ang * (i + 0.5) / n;
          const px = R * Math.sin(a), pz = zScreen + R * (1 - Math.cos(a));
          const back = B(seg, screenH, t, px, sy, pz, '#141416', { roughness: 0.35, metalness: 0.3 });
          back.rotation.y = -a;
          const off = t / 2 + 0.002; // desloca o vidro para a frente, na direção da normal do segmento
          const glass = B(seg, screenH - 2 * bezel, 0.003, px - Math.sin(a) * off, sy + bezel, pz + Math.cos(a) * off, '#1f2633', { roughness: 0.08, emissive: '#0b1a33', emissiveIntensity: 0.5 });
          glass.rotation.y = -a;
        }
      } else {
        B(w, screenH, t, 0, sy, zScreen, '#141416', { roughness: 0.35, metalness: 0.3 });
        B(w - 2 * bezel, screenH - 2 * bezel, 0.003, 0, sy + bezel, zScreen + t / 2 + 0.002, '#1f2633', { roughness: 0.08, emissive: '#0b1a33', emissiveIntensity: 0.5 });
      }
      break;
    }
    case 'laptop': {
      B(w, 0.018, d * 0.9, 0, 0, d * 0.05, col, { metalness: 0.5, roughness: 0.4 });
      B(w - 0.04, 0.002, d * 0.4, 0, 0.018, d * 0.0, '#2a2a2c');
      const lid = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(h - 0.02, 0.05), 0.01), mat(col, { metalness: 0.5, roughness: 0.4 }));
      lid.geometry.translate(0, Math.max(h - 0.02, 0.05) / 2, 0);
      lid.position.set(0, e + 0.018, -d / 2 + 0.03); lid.rotation.x = -0.25; g.add(lid);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, Math.max(h - 0.05, 0.03)), mat('#1f2633', { emissive: '#0b1a33', emissiveIntensity: 0.6 }));
      scr.position.set(0, (h - 0.02) / 2, 0.0055); lid.add(scr);
      break;
    }
    case 'pc': {
      B(w, h - 0.02, d, 0, 0.02, 0, col, { roughness: 0.4, metalness: 0.3 });
      B(w - 0.03, h - 0.08, 0.004, 0, 0.05, d / 2 + 0.001, '#2b3445', { transparent: true, opacity: 0.85, emissive: '#3a5cff', emissiveIntensity: 0.25 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.03, 0.02, 0.03, sx * (w / 2 - 0.03), 0, sz * (d / 2 - 0.04), '#333');
      break;
    }
    case 'door': case 'door2': case 'gap': case 'window': case 'slider': {
      const T = WALL_T, z = -T / 2, frameC = '#f2efe8';
      if (it.shape === 'gap') break;
      const top = Math.min(h, room.height - e);
      // batentes
      B(0.04, top, T + 0.02, -w / 2 + 0.02, 0, z, frameC); B(0.04, top, T + 0.02, w / 2 - 0.02, 0, z, frameC);
      B(w, 0.04, T + 0.02, 0, top - 0.04, z, frameC);
      if (it.shape === 'window' || it.shape === 'slider') {
        B(w, 0.04, T + 0.04, 0, 0, z, frameC);
        const glass = { transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1 };
        B(w / 2, top - 0.08, 0.012, -w / 4, 0.04, z - 0.02, '#a9cbd8', glass);
        B(w / 2, top - 0.08, 0.012, w / 4, 0.04, z + 0.02, '#a9cbd8', glass);
        B(0.03, top - 0.08, 0.05, 0, 0.04, z, frameC);
      } else {
        const leaves = it.shape === 'door2' ? [[-1, w / 2], [1, w / 2]] : [[it.flip ? 1 : -1, w]];
        for (const [side, lw] of leaves) {
          const pivot = new THREE.Group();
          pivot.position.set(side * (w / 2 - 0.04), 0, 0);
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.06, top - 0.06, 0.04), mat(col));
          leaf.position.set(-side * ((lw - 0.06) / 2), e + (top - 0.06) / 2, 0.02);
          pivot.add(leaf);
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), mat('#b8b0a2', { metalness: 0.8, roughness: 0.3 }));
          knob.position.set(-side * (lw - 0.14), e + 1.0, 0.06); pivot.add(knob);
          pivot.rotation.y = side * Math.PI / 2.6; // entreaberta para dentro
          g.add(pivot);
        }
      }
      break;
    }
    default: B(w, h, d, 0, 0, 0);
  }
  return g;
}
