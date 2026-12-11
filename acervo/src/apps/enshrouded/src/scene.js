// Cena 3D: renderização dos chunks, prévia (fantasma), grade, altar e câmeras.
import * as THREE from '../../../vendor/three.module.min.js';
import { OrbitControls } from '../../../vendor/OrbitControls.js';
import { MATERIALS } from './data/materials.js';
import { VOXEL_M } from './data/shapes.js';
import { meshCells } from './mesher.js';
import { paintMaterial } from './textures.js';
import { key } from './world.js';

const V = VOXEL_M;

export class SceneView {
  constructor(canvas, world) {
    this.world = world;
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.localClippingEnabled = true;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;

    const scene = (this.scene = new THREE.Scene());
    this.skyDay = new THREE.Color('#9fb6c4');
    scene.background = this.skyDay.clone();
    this.fog = scene.fog = new THREE.Fog(this.skyDay, 90, 320);

    this.persp = new THREE.PerspectiveCamera(50, 1, 0.1, 1500);
    this.persp.position.set(14, 12, 16);
    this.ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 2000);
    this.camera = this.persp;
    this.mode = '3d';

    this.controls = new OrbitControls(this.persp, canvas);
    this.controls.target.set(3, 1.5, 3);
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 260;

    this.topControls = new OrbitControls(this.ortho, canvas);
    this.topControls.enableRotate = false;
    this.topControls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    this.topControls.screenSpacePanning = true;
    this.topControls.enabled = false;
    this.topControls.minZoom = 0.08;
    this.topControls.maxZoom = 25;

    // luz
    scene.add(new THREE.HemisphereLight('#dfeaf2', '#4a4436', 1.5));
    const sun = (this.sun = new THREE.DirectionalLight('#fff1d6', 2.4));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 220;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);

    // chão
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(600, 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#56603f', roughness: 1 }),
    );
    ground.position.y = -0.002;
    ground.receiveShadow = true;
    this.ground = ground;
    scene.add(ground);

    // planos de corte para a visão por andar
    this.clipTop = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    this.clipBottom = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6);
    this.clipPlanes = [this.clipTop, this.clipBottom];
    this.clipRange = [-1e6, 1e6];

    // materiais
    this.textures = MATERIALS.map((m) => paintMaterial(m));
    this.mats = MATERIALS.map((m, i) => {
      const tex = new THREE.CanvasTexture(this.textures[i]);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const mat = new THREE.MeshStandardMaterial({
        map: tex, roughness: m.metal ? 0.45 : 0.92, metalness: m.metal ? 0.55 : 0, clippingPlanes: this.clipPlanes, clipShadows: true,
      });
      // corte de seção: o lado de dentro de uma parede cortada aparece escuro, como em planta baixa
      mat.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\nif (!gl_FrontFacing) gl_FragColor = vec4(0.07, 0.09, 0.09, 1.0);');
      };
      mat.customProgramCacheKey = () => 'section';
      if (m.glow) { mat.emissive = new THREE.Color(m.glow); mat.emissiveMap = tex; mat.emissiveIntensity = 0.85; }
      return mat;
    });

    this.chunkRoot = new THREE.Group();
    scene.add(this.chunkRoot);
    this.chunkMeshes = new Map();

    // fantasma
    this.ghostMat = new THREE.MeshBasicMaterial({ color: '#7cf0b0', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.ghost = new THREE.Group();
    this.ghost.renderOrder = 10;
    scene.add(this.ghost);
    this.ghostEdges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#eafff2', transparent: true, opacity: 0.8 }));
    scene.add(this.ghostEdges);
    // contorno da construção selecionada
    this.selBox = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: '#b48cff', dashSize: 0.4, gapSize: 0.25, transparent: true, opacity: 0.9 }));
    this.selBox.renderOrder = 11;
    scene.add(this.selBox);

    // grade
    this.grid = new THREE.Group();
    scene.add(this.grid);
    this.buildGrid(48);

    // altar
    this.altar = this.makeAltar();
    this.altar.visible = false;
    scene.add(this.altar);
    this.area = new THREE.Group();
    this.area.visible = false;
    scene.add(this.area);

    this.raycaster = new THREE.Raycaster();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.loop();
  }

  buildGrid(halfM) {
    this.grid.clear();
    const mk = (step, color, opacity) => {
      const pts = [];
      for (let v = -halfM; v <= halfM + 1e-6; v += step) { pts.push(v, 0, -halfM, v, 0, halfM, -halfM, 0, v, halfM, 0, v); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    };
    this.grid.add(mk(V, '#1d2a2a', 0.18), mk(2, '#132020', 0.42), mk(8, '#0d1717', 0.6));
    const axes = new THREE.BufferGeometry();
    axes.setAttribute('position', new THREE.Float32BufferAttribute([-halfM, 0, 0, halfM, 0, 0, 0, 0, -halfM, 0, 0, halfM], 3));
    axes.setAttribute('color', new THREE.Float32BufferAttribute([0.85, 0.3, 0.25, 0.85, 0.3, 0.25, 0.25, 0.45, 0.85, 0.25, 0.45, 0.85], 3));
    this.grid.add(new THREE.LineSegments(axes, new THREE.LineBasicMaterial({ vertexColors: true })));
  }

  setGridLevel(y, center) {
    this.grid.position.set(Math.round(center.x / 8) * 8, y * V + 0.003, Math.round(center.z / 8) * 8);
    this.workY = y;
  }

  makeAltar() {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.9 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.5, 8), stone);
    base.position.y = 0.25;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.35, 0.4, 8), stone);
    bowl.position.y = 0.7;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 10), new THREE.MeshBasicMaterial({ color: '#ffb347' }));
    flame.position.y = 1.4;
    const core = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 10), new THREE.MeshBasicMaterial({ color: '#fff0b0' }));
    core.position.y = 1.25;
    const light = new THREE.PointLight('#ffa040', 6, 14, 1.6);
    light.position.y = 1.6;
    for (const m of [base, bowl]) { m.castShadow = true; m.receiveShadow = true; }
    g.add(base, bowl, flame, core, light);
    g.userData.flame = flame;
    return g;
  }

  setAltar(altar, areaMeters) {
    if (!altar) { this.altar.visible = false; this.area.visible = false; return; }
    const cx = (altar.x + 0.5) * V, cz = (altar.z + 0.5) * V, y = altar.y * V;
    this.altar.position.set(cx, y, cz);
    this.altar.visible = true;
    this.area.clear();
    if (areaMeters) {
      const s = areaMeters;
      const box = new THREE.BoxGeometry(s, s, s);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: '#ffb347' }));
      const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.05, side: THREE.BackSide, depthWrite: false }));
      this.area.add(edges, fill);
      this.area.position.set(cx, y, cz);
      this.area.visible = true;
    } else this.area.visible = false;
  }

  setClip(bottomY, topY) {
    // em blocos; null = sem limite
    const b = bottomY == null ? -1e6 : bottomY * V - 0.001;
    const t = topY == null ? 1e6 : topY * V + 0.001;
    this.clipBottom.constant = -b;
    this.clipTop.constant = t;
    this.clipRange = [b, t];
    // com corte, mostra o lado de dentro das paredes cortadas
    const side = bottomY == null && topY == null ? THREE.FrontSide : THREE.DoubleSide;
    for (const m of this.mats) if (m.side !== side) { m.side = side; m.needsUpdate = true; }
  }

  // refaz os chunks marcados como sujos
  sync() {
    const dirty = this.world.takeDirty();
    if (!dirty.length) return;
    const get = (x, y, z) => this.world.get(x, y, z);
    for (const ck of dirty) {
      const old = this.chunkMeshes.get(ck);
      if (old) { for (const m of old.children) m.geometry.dispose(); this.chunkRoot.remove(old); this.chunkMeshes.delete(ck); }
      const keys = this.world.chunkCells(ck);
      if (!keys || !keys.size) continue;
      const bufs = meshCells(keys, get);
      const grp = new THREE.Group();
      for (const [m, b] of bufs) {
        if (!b.pos.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, this.mats[m] || this.mats[0]);
        mesh.castShadow = mesh.receiveShadow = true;
        grp.add(mesh);
      }
      this.chunkRoot.add(grp);
      this.chunkMeshes.set(ck, grp);
    }
  }

  setGhost(cells, color) {
    for (const m of this.ghost.children) m.geometry.dispose();
    this.ghost.clear();
    this.ghostEdges.geometry.dispose();
    this.ghostEdges.geometry = new THREE.BufferGeometry();
    this.ghost.position.set(0, 0, 0);
    this.ghostEdges.position.set(0, 0, 0);
    if (!cells || !cells.length) return;
    this.ghostMat.color.set(color);
    const map = new Map();
    for (const c of cells) map.set(key(c.x, c.y, c.z), c.code);
    const get = (x, y, z) => map.get(key(x, y, z));
    const bufs = meshCells(map.keys(), get);
    const pos = [];
    for (const b of bufs.values()) for (const p of b.pos) pos.push(p);
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    // empurra um pouco para fora para não brigar com as faces reais
    const mesh = new THREE.Mesh(geo, this.ghostMat);
    mesh.renderOrder = 10;
    this.ghost.add(mesh);
    // contorno da caixa envolvente
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const c of cells) { mn = [Math.min(mn[0], c.x), Math.min(mn[1], c.y), Math.min(mn[2], c.z)]; mx = [Math.max(mx[0], c.x + 1), Math.max(mx[1], c.y + 1), Math.max(mx[2], c.z + 1)]; }
    const bx = new THREE.BoxGeometry((mx[0] - mn[0]) * V, (mx[1] - mn[1]) * V, (mx[2] - mn[2]) * V);
    bx.translate(((mn[0] + mx[0]) / 2) * V, ((mn[1] + mx[1]) / 2) * V, ((mn[2] + mx[2]) / 2) * V);
    this.ghostEdges.geometry = new THREE.EdgesGeometry(bx);
    this.ghostEdges.material.color.set(color);
  }

  // Desloca a prévia já montada (em blocos), sem refazer a malha: usado ao mover construções.
  moveGhost(dx, dy, dz, color) {
    this.ghost.position.set(dx * V, dy * V, dz * V);
    this.ghostEdges.position.copy(this.ghost.position);
    if (color) { this.ghostMat.color.set(color); this.ghostEdges.material.color.set(color); }
  }

  // Caixa tracejada em volta da construção selecionada (bounds em blocos, ou null).
  setSelection(b) {
    this.selBox.geometry.dispose();
    this.selBox.geometry = new THREE.BufferGeometry();
    if (!b) return;
    const pad = 0.06;
    const bx = new THREE.BoxGeometry((b.max[0] - b.min[0] + 1) * V + pad, (b.max[1] - b.min[1] + 1) * V + pad, (b.max[2] - b.min[2] + 1) * V + pad);
    bx.translate((b.min[0] + b.max[0] + 1) / 2 * V, (b.min[1] + b.max[1] + 1) / 2 * V, (b.min[2] + b.max[2] + 1) / 2 * V);
    this.selBox.geometry = new THREE.EdgesGeometry(bx);
    this.selBox.computeLineDistances();
  }

  // Raio do cursor: retorna o bloco atingido e a normal, ou o ponto no plano de trabalho.
  pick(ndcX, ndcY, workY) {
    const ray = this.raycaster;
    ray.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const hits = ray.intersectObjects(this.chunkRoot.children, true);
    const [lo, hi] = this.clipRange;
    const LIMIT = 2000; // blocos (limite da grade de armazenamento)
    const inside = (c) => c.every((v) => Math.abs(v) < LIMIT);
    for (const h of hits) {
      if (h.point.y < lo - 0.01 || h.point.y > hi + 0.01) continue;
      const n = h.face.normal;
      if (ray.ray.direction.dot(n) > 0) {
        // atingiu o lado de dentro de um bloco cortado: usa o plano do corte como tampa
        if (hi > 1e5) continue;
        const cap = new THREE.Vector3();
        if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -(hi - 0.002)), cap)) continue;
        const cell = [Math.floor(cap.x / V), Math.floor(cap.y / V), Math.floor(cap.z / V)];
        if (this.world.get(...cell) === undefined) continue;
        return { cell, normal: [0, 1, 0], onGround: false, point: cap };
      }
      const p = h.point.clone().addScaledVector(n, -0.01);
      const cell = [Math.floor(p.x / V), Math.floor(p.y / V), Math.floor(p.z / V)];
      if (this.world.get(...cell) === undefined) continue;
      // eixo dominante (rampas contam como topo)
      const a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
      let axis = 1;
      if (a[0] > a[1] + 0.01 && a[0] >= a[2]) axis = 0;
      else if (a[2] > a[1] + 0.01 && a[2] > a[0]) axis = 2;
      const normal = [0, 0, 0];
      normal[axis] = Math.sign([n.x, n.y, n.z][axis]) || 1;
      if (!inside(cell)) return null;
      return { cell, normal, onGround: false, point: h.point };
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -workY * V);
    const pt = new THREE.Vector3();
    if (!ray.ray.intersectPlane(plane, pt)) return null;
    if (pt.distanceTo(ray.ray.origin) > 400 || !inside([pt.x / V, workY, pt.z / V])) return null;
    return { cell: [Math.floor(pt.x / V), workY - 1, Math.floor(pt.z / V)], normal: [0, 1, 0], onGround: true, point: pt };
  }

  // ponto onde o raio do cursor cruza o plano eixo = valor (metros)
  rayToAxisPlane(ndcX, ndcY, axis, value) {
    this.raycaster.setFromCamera({ x: ndcX, y: ndcY }, this.camera);
    const n = new THREE.Vector3();
    n.setComponent(axis, 1);
    const pt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(new THREE.Plane(n, -value), pt)) return null;
    return [pt.x, pt.y, pt.z];
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'top') {
      const t = this.controls.target;
      this.topControls.target.copy(t);
      this.ortho.position.set(t.x, t.y + 200, t.z + 0.0001);
      this.scene.fog = null;
      this.ortho.up.set(0, 0, -1);
      this.ortho.lookAt(t.x, 0, t.z);
      this.camera = this.ortho;
      this.controls.enabled = false;
      this.topControls.enabled = true;
      this.topControls.update();
    } else {
      this.controls.target.copy(this.topControls.target);
      this.scene.fog = this.fog;
      this.camera = this.persp;
      this.topControls.enabled = false;
      this.controls.enabled = true;
    }
    this.resize();
  }

  frame(bounds) {
    if (!bounds) return;
    const c = new THREE.Vector3(((bounds.min[0] + bounds.max[0] + 1) / 2) * V, ((bounds.min[1] + bounds.max[1] + 1) / 2) * V, ((bounds.min[2] + bounds.max[2] + 1) / 2) * V);
    const size = Math.max(bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]) * V + 4;
    const dir = this.persp.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(c);
    this.persp.position.copy(c).addScaledVector(dir, size * 1.4);
    this.topControls.target.copy(c);
    this.ortho.zoom = 1;
    this.orthoHalf = size * 0.7;
    if (this.mode === 'top') this.setMode('top');
    this.resize();
  }

  pan(dx, dz) {
    const ctl = this.mode === 'top' ? this.topControls : this.controls;
    const cam = this.camera;
    const fwd = new THREE.Vector3();
    cam.getWorldDirection(fwd);
    if (this.mode === 'top') fwd.set(0, 0, -1);
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    const move = right.multiplyScalar(dx).add(fwd.multiplyScalar(dz));
    ctl.target.add(move);
    cam.position.add(move);
  }

  resize() {
    const el = this.canvas.parentElement;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    const half = this.orthoHalf || 14;
    this.ortho.left = (-half * w) / h; this.ortho.right = (half * w) / h;
    this.ortho.top = half; this.ortho.bottom = -half;
    this.ortho.updateProjectionMatrix();
  }

  loop() {
    const tick = (t) => {
      requestAnimationFrame(tick);
      this.sync();
      if (this.mode === 'top') this.topControls.update(); else this.controls.update();
      const tgt = this.mode === 'top' ? this.topControls.target : this.controls.target;
      this.sun.position.set(tgt.x + 40, tgt.y + 70, tgt.z + 25);
      this.sun.target.position.copy(tgt);
      if (this.altar.visible) this.altar.userData.flame.scale.y = 1 + Math.sin(t / 180) * 0.08;
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(tick);
  }
}
