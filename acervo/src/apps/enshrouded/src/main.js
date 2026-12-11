// Interface e lógica do editor.
import { MATERIALS, MAT_INDEX } from './data/materials.js';
import { TOOLS, TOOL_BY_ID, buildStamp, stampSize, VOXEL_M as V } from './data/shapes.js';
import { World, encode, decode, unkey } from './world.js';
import { shapeInfo } from './mesher.js';
import { SceneView } from './scene.js';
import { swatch } from './textures.js';
import * as store from './storage.js';
import { connectCloud, projectId, CURRENT_ID, cloudError } from './cloud.js';
import { sampleHouse } from './sample.js';
import { initImageGen } from './imagegen.js';
import { bOf, withB, transformCells, occupancy, findSpot, maxFreeRect, MAX_BUILDINGS } from './buildings.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => n.toLocaleString('pt-BR');
const meters = (b) => (b * V).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' m';
const AREA = [0, 40, 80, 120, 160];
const COLORS = { build: '#7cf0b0', erase: '#ff6b5e', paint: '#ffd166', pick: '#9ad1ff', altar: '#ffad42', move: '#b48cff' };

const state = {
  mode: 'build', group: 'marreta', tool: { marreta: 'wall', telhado: 'roof', voxel: 'v_cube' },
  size: 2, brush: 1, rot: 0,
  mat: { block: MAT_INDEX.get('refined_wood'), roof: MAT_INDEX.get('roof_tiles'), voxel: MAT_INDEX.get('regular_stone') },
  snap: true, floor: 0, floorH: 5, view: 'all', cam: '3d',
  altar: null, altarLevel: 1, areaUnit: 'blocks', showArea: true, name: 'Minha base',
  // construções da planta: os blocos guardam o id; aqui ficam os nomes
  buildings: [{ id: 1, name: 'Construção 1' }], activeB: 1, trash: {},
  bstats: new Map(), // id -> { n, min, max, out }
  move: null, // { b, cells (locais), rot, dy, w, d, base, ok }
};

const world = new World();
const view = new SceneView($('c'), world);
const SW = view.textures.map((c) => swatch(c));

const curTool = () => TOOL_BY_ID.get(state.tool[state.group]);
const matKind = () => (state.group === 'telhado' ? 'roof' : state.group === 'voxel' ? 'voxel' : 'block');
const curMat = () => state.mat[matKind()];
const workY = () => state.floor * state.floorH;
const stamp = () => (state.mode === 'altar' ? [{ x: 0, y: 0, z: 0, s: 0, r: 0 }] : buildStamp(curTool(), { size: state.size, brush: state.brush, rot: state.rot }));

let msgTimer;
function flash(text) { $('sMsg').textContent = text; clearTimeout(msgTimer); msgTimer = setTimeout(() => ($('sMsg').textContent = ''), 2600); }

// ---------- ícones das ferramentas (projeção isométrica do próprio carimbo) ----------
const DIR = { px: [1, 0, 0], nx: [-1, 0, 0], py: [0, 1, 0], ny: [0, -1, 0], pz: [0, 0, 1], nz: [0, 0, -1] };
function toolIcon(t) {
  const cells = buildStamp(t, { size: 2, brush: 2, rot: t.group === 'telhado' ? 1 : 0 });
  const has = new Set(cells.map((c) => `${c.x},${c.y},${c.z}`));
  const P = (p) => [(p[0] - p[2]) * 0.866, (p[0] + p[2]) * 0.5 - p[1]];
  const L = [0.35, 0.85, 0.4];
  const polys = [];
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const c of [...cells].sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z))) {
    for (const f of shapeInfo(c.s, c.r).faces) {
      const n = f.n;
      if (n[0] + n[1] + n[2] <= 0.01) continue;
      if (f.dir && c.s === 0) { const d = DIR[f.dir]; if (has.has(`${c.x + d[0]},${c.y + d[1]},${c.z + d[2]}`)) continue; }
      const lum = Math.round(38 + 50 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]));
      for (const tri of f.tris) {
        const pts = tri.map((p) => P([c.x + p[0], c.y + p[1], c.z + p[2]]));
        for (const [x, y] of pts) { mnx = Math.min(mnx, x); mny = Math.min(mny, y); mxx = Math.max(mxx, x); mxy = Math.max(mxy, y); }
        const col = `hsl(32 18% ${lum}%)`;
        polys.push(`<polygon points="${pts.map((p) => p.map((v) => v.toFixed(2)).join(',')).join(' ')}" fill="${col}" stroke="${col}" stroke-width=".04"/>`);
      }
    }
  }
  const pad = 0.3, w = mxx - mnx + pad * 2, h = mxy - mny + pad * 2, s = Math.max(w, h);
  return `<svg viewBox="${(mnx - pad - (s - w) / 2).toFixed(2)} ${(mny - pad - (s - h) / 2).toFixed(2)} ${s.toFixed(2)} ${s.toFixed(2)}" aria-hidden="true">${polys.join('')}</svg>`;
}
const ICONS = new Map(TOOLS.map((t) => [t.id, toolIcon(t)]));

// ---------- painéis ----------
function renderTools() {
  $('tools').innerHTML = TOOLS.filter((t) => t.group === state.group).map((t) =>
    `<button data-tool="${t.id}" title="${esc(t.hint)}" class="${state.tool[state.group] === t.id ? 'on' : ''}">${ICONS.get(t.id)}<span>${esc(t.name)}</span>${t.key ? `<kbd>${t.key.toUpperCase()}</kbd>` : ''}</button>`).join('');
}

function renderPalette() {
  const kind = matKind();
  const q = $('matSearch').value.trim().toLowerCase();
  const list = MATERIALS.map((m, i) => ({ m, i })).filter(({ m }) => (kind === 'voxel' || m.kind === kind) && (!q || `${m.pt} ${m.en} ${m.cat}`.toLowerCase().includes(q)));
  const cats = [...new Set(list.map(({ m }) => m.cat))];
  $('palette').innerHTML = cats.map((cat) => `<h3>${esc(cat)}</h3><div class="grid">${list.filter(({ m }) => m.cat === cat).map(({ m, i }) =>
    `<button class="mat${i === curMat() ? ' on' : ''}${m.glow ? ' glow' : ''}" data-mat="${i}" title="${esc(m.pt)} (${esc(m.en)})" aria-label="${esc(m.pt)}" style="background-image:url(${SW[i]})"></button>`).join('')}</div>`).join('') || '<p class="hint">Nenhum material encontrado.</p>';
  const m = MATERIALS[curMat()];
  $('matTitle').textContent = kind === 'roof' ? 'Material de telhado' : 'Material';
  $('matInfo').innerHTML = `${esc(m.pt)}<small>${esc(m.en)}${m.recipe ? ' · ' + esc(m.recipe) : ''}</small>`;
}

function refresh() {
  for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.mode === state.mode);
  $('btnAltar').classList.toggle('on', state.mode === 'altar');
  for (const b of document.querySelectorAll('#groups button')) b.classList.toggle('on', b.dataset.group === state.group);
  for (const b of document.querySelectorAll('#size button')) b.classList.toggle('on', +b.dataset.size === state.size);
  for (const b of document.querySelectorAll('#brush button')) b.classList.toggle('on', +b.dataset.brush === state.brush);
  for (const b of document.querySelectorAll('#views button')) b.classList.toggle('on', b.dataset.view === state.view);
  for (const b of document.querySelectorAll('#cams button')) b.classList.toggle('on', b.dataset.cam === state.cam);
  $('size').hidden = state.group === 'voxel';
  $('brush').hidden = state.group !== 'voxel';
  $('rotLabel').textContent = state.rot * 90 + '°';
  $('snap').checked = state.snap;
  renderTools();
  renderPalette();
  const t = curTool(), st = stamp(), d = stampSize(st);
  $('toolHint').textContent = t.hint;
  if (state.mode === 'altar') { $('sTool').textContent = 'Altar da Chama: clique onde ele vai ficar'; updateHover(); return; }
  if (state.mode === 'move') { $('sTool').textContent = `Movendo "${bName(state.move.b)}": clique para soltar · R gira · PageUp/PageDown sobe/desce · Esc cancela`; updateHover(); return; }
  $('sTool').textContent = `${t.name}: ${d.w}×${d.h}×${d.d} blocos (${meters(d.w)} × ${meters(d.h)} × ${meters(d.d)}) · ${fmt(st.length)} blocos`;
  updateHover();
}

function floorName(n) { return n === 0 ? 'Térreo' : n > 0 ? `${n}º andar` : `Subsolo ${-n}`; }
function applyFloor() {
  const y0 = workY(), y1 = y0 + state.floorH;
  $('floorLabel').textContent = floorName(state.floor);
  $('floorRange').textContent = `altura ${meters(y0)} a ${meters(y1)}`;
  $('hudFloor').textContent = floorName(state.floor);
  $('hudView').textContent = { all: 'vendo tudo', upto: 'vendo até este andar', only: 'vendo só este andar' }[state.view];
  if (state.view === 'all') view.setClip(null, null);
  else if (state.view === 'upto') view.setClip(null, y1);
  else view.setClip(y0, y1);
  view.setGridLevel(y0, view.controls.target);
  updateHover();
}

function setFloor(n) {
  n = Math.max(-6, Math.min(60, n));
  const dy = (n - state.floor) * state.floorH * V;
  state.floor = n;
  for (const [ctl, cam] of [[view.controls, view.persp], [view.topControls, view.ortho]]) { ctl.target.y += dy; cam.position.y += dy; }
  applyFloor();
  save();
}

function updateSummary() {
  $('sumBlocks').textContent = fmt(world.size);
  computeBStats();
  const b = world.bounds();
  $('sumSize').textContent = b ? `${meters(b.max[0] - b.min[0] + 1)} × ${meters(b.max[2] - b.min[2] + 1)} × ${meters(b.max[1] - b.min[1] + 1)} alt.` : '–';
}

function updateAltar() {
  const side = AREA[state.altarLevel] * (state.areaUnit === 'blocks' ? V : 1);
  view.setAltar(state.altar, state.showArea ? side : 0);
  const info = $('altarInfo');
  if (!state.altar) { for (const st of state.bstats.values()) st.out = 0; renderBuildings(); info.textContent = 'Sem altar na planta. Clique em "Posicionar altar" e depois na cena.'; info.className = 'info'; return; }
  const a = state.altar, half = side / 2;
  const cx = (a.x + 0.5) * V, cy = a.y * V, cz = (a.z + 0.5) * V;
  let out = 0;
  for (const st of state.bstats.values()) st.out = 0;
  for (const [k, v] of world.cells) {
    const [x, y, z] = unkey(k);
    if (Math.abs((x + 0.5) * V - cx) > half || Math.abs((y + 0.5) * V - cy) > half || Math.abs((z + 0.5) * V - cz) > half) {
      out++;
      const st = state.bstats.get(bOf(v)); if (st) st.out++;
    }
  }
  renderBuildings();
  const sideTxt = side.toLocaleString('pt-BR');
  info.textContent = `Área de ${sideTxt} × ${sideTxt} × ${sideTxt} m centrada no altar. ` + (out ? `${fmt(out)} blocos ficam fora da área.` : 'Toda a base cabe na área.');
  info.className = 'info ' + (out ? 'bad' : 'ok');
}

// ---------- construções ----------
const bName = (id) => state.buildings.find((b) => b.id === id)?.name || `Construção ${id}`;
function computeBStats() {
  const m = new Map();
  for (const [k, v] of world.cells) {
    const b = bOf(v);
    let st = m.get(b);
    const [x, y, z] = unkey(k);
    if (!st) m.set(b, (st = { n: 0, min: [x, y, z], max: [x, y, z], out: 0 }));
    st.n++;
    if (x < st.min[0]) st.min[0] = x; if (y < st.min[1]) st.min[1] = y; if (z < st.min[2]) st.min[2] = z;
    if (x > st.max[0]) st.max[0] = x; if (y > st.max[1]) st.max[1] = y; if (z > st.max[2]) st.max[2] = z;
  }
  for (const [id, old] of state.bstats) if (m.has(id)) m.get(id).out = old.out;
  state.bstats = m;
  // blocos que voltaram (desfazer) sem nome na lista ganham o nome antigo de volta
  for (const id of m.keys()) if (!state.buildings.some((b) => b.id === id)) state.buildings.push({ id, name: state.trash[id] || `Construção ${id}` });
  if (!state.buildings.some((b) => b.id === state.activeB)) state.activeB = state.buildings[0]?.id ?? newBuilding('Construção 1', false);
  renderBuildings();
}
function newBuilding(name, select = true) {
  let id = newFreeId();
  if (id > MAX_BUILDINGS) { state.trash = {}; id = newFreeId(); } // reaproveita ids de construções excluídas
  if (id > MAX_BUILDINGS) { flash(`Limite de ${MAX_BUILDINGS} construções por projeto`); return state.activeB; }
  let nm = String(name).slice(0, 56) || `Construção ${id}`;
  const taken = new Set(state.buildings.map((b) => b.name));
  if (taken.has(nm)) { let n = 2; while (taken.has(`${nm} ${n}`)) n++; nm = `${nm} ${n}`; }
  state.buildings.push({ id, name: nm });
  if (select) state.activeB = id;
  renderBuildings(); save();
  return id;
}
const mNum = (b) => (b * V).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const sizeTxt = (st) => `${mNum(st.max[0] - st.min[0] + 1)} × ${mNum(st.max[2] - st.min[2] + 1)} m`;
function renderBuildings() {
  const ul = $('blist'); if (!ul) return;
  ul.innerHTML = state.buildings.map((b) => {
    const st = state.bstats.get(b.id);
    const info = st ? `${fmt(st.n)} blocos · ${sizeTxt(st)}` : 'vazia';
    const out = st?.out ? `<em>${fmt(st.out)} fora da área do altar</em>` : '';
    return `<li class="${b.id === state.activeB ? 'on' : ''}" data-b="${b.id}">
      <button class="bname" data-sel="${b.id}" title="Selecionar: os blocos novos entram nesta construção">${esc(b.name)}<small>${info}</small>${out}</button>
      <button data-move="${b.id}" title="Mover ou girar a construção inteira (M)" ${st ? '' : 'disabled'} aria-label="Mover ${esc(b.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
      <button data-ren="${b.id}" title="Renomear" aria-label="Renomear ${esc(b.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>
      <button class="danger" data-del="${b.id}" title="Excluir a construção e os blocos dela" aria-label="Excluir ${esc(b.name)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></button>
    </li>`;
  }).join('');
  const st = state.bstats.get(state.activeB);
  view.setSelection(state.buildings.length > 1 && st ? st : null);
}
function cellsOfBuilding(id) {
  const out = [];
  for (const [k, v] of world.cells) if (bOf(v) === id) { const [x, y, z] = unkey(k); out.push({ x, y, z, v }); }
  return out;
}
function deleteBuilding(id) {
  const cells = cellsOfBuilding(id);
  const b = state.buildings.find((x) => x.id === id);
  state.trash[id] = b?.name || `Construção ${id}`;
  state.buildings = state.buildings.filter((x) => x.id !== id);
  if (!state.buildings.length) state.buildings.push({ id: newFreeId(), name: 'Construção 1' });
  if (state.activeB === id) state.activeB = state.buildings[0].id;
  if (cells.length) world.apply(cells.map((c) => ({ x: c.x, y: c.y, z: c.z, v: undefined })));
  else { renderBuildings(); save(); }
  flash(`Construção "${state.trash[id]}" excluída${cells.length ? ' (Ctrl+Z traz de volta)' : ''}`);
}
function newFreeId() { let id = 1; while (state.bstats.has(id) || state.trash[id] || state.buildings.some((b) => b.id === id)) id++; return id; }
// Terreno disponível (em blocos): área do altar, construções existentes
// (menos a `exclude`) e o maior espaço livre. Usado pela geração com o Claude.
function siteInfo(exclude = null) {
  const a = state.altar;
  let region, sideB = null, near;
  if (a) {
    sideB = AREA[state.altarLevel] * (state.areaUnit === 'blocks' ? 1 : 2);
    const half = Math.floor(sideB / 2);
    region = { x0: a.x - half, z0: a.z - half, w: sideB, d: sideB };
    near = [a.x, a.z];
  } else {
    const t = state.cam === 'top' ? view.topControls.target : view.controls.target;
    near = [Math.floor(t.x / V), Math.floor(t.z / V)];
    region = { x0: near[0] - 120, z0: near[1] - 120, w: 240, d: 240 };
  }
  const cols = [];
  for (const [k, v] of world.cells) { if (bOf(v) === exclude) continue; const [x, , z] = unkey(k); cols.push([x, z]); }
  if (a) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cols.push([a.x + i, a.z + j]); // o próprio altar
  const occ = occupancy(region, cols);
  const others = state.buildings.filter((b) => b.id !== exclude && state.bstats.get(b.id)).map((b) => {
    const st = state.bstats.get(b.id);
    return { name: b.name, w: st.max[0] - st.min[0] + 1, d: st.max[2] - st.min[2] + 1, h: st.max[1] - st.min[1] + 1 };
  });
  return { sideB, maxH: sideB ? Math.floor(sideB / 2) : null, baseY: a ? a.y : workY(), occ, free: maxFreeRect(occ), others, near };
}
function selectBuilding(id) { state.activeB = id; renderBuildings(); save(); }

$('blist').addEventListener('click', (e) => {
  const btn = e.target.closest('button'); if (!btn || btn.disabled) return;
  const d = btn.dataset;
  if (d.sel) selectBuilding(+d.sel);
  else if (d.move) startMove(+d.move);
  else if (d.ren) {
    const li = btn.closest('li'); const id = +d.ren;
    const nameBtn = li.querySelector('.bname');
    const input = document.createElement('input');
    input.className = 'bren'; input.maxLength = 60; input.value = bName(id); input.setAttribute('aria-label', 'Novo nome');
    nameBtn.replaceWith(input); input.focus(); input.select();
    const done = (ok) => { if (ok && input.value.trim()) { state.buildings.find((b) => b.id === id).name = input.value.trim().slice(0, 60); save(); } renderBuildings(); };
    input.onkeydown = (ev) => { if (ev.key === 'Enter') done(true); if (ev.key === 'Escape') { ev.stopPropagation(); done(false); } };
    input.onblur = () => done(true);
  } else if (d.del) {
    if (btn.dataset.sure) deleteBuilding(+d.del);
    else { btn.dataset.sure = '1'; btn.classList.add('sure'); btn.title = 'Clique de novo para confirmar'; btn.setAttribute('aria-label', 'Confirmar exclusão'); setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.classList.remove('sure'); } }, 3000); }
  }
});
$('bNew').onclick = () => { const id = newBuilding(`Construção ${newFreeId()}`); flash(`"${bName(id)}" criada: os próximos blocos entram nela`); };

// ----- mover / girar uma construção inteira -----
function startMove(id) {
  const cells = cellsOfBuilding(id);
  if (!cells.length) return flash('Essa construção ainda não tem blocos');
  const st = state.bstats.get(id);
  state.move = { b: id, src: cells, base: st.min, rot: 0, dy: 0 };
  prepMove();
  state.mode = 'move'; drag = null;
  refresh();
}
function prepMove() {
  const mv = state.move;
  mv.cells = transformCells(mv.src, mv.rot);
  let w = 0, d = 0;
  for (const c of mv.cells) { if (c.x + 1 > w) w = c.x + 1; if (c.z + 1 > d) d = c.z + 1; }
  mv.w = w; mv.d = d;
  view.setGhost(mv.cells.map((c) => ({ x: c.x, y: c.y, z: c.z, code: c.v })), COLORS.move);
  view.moveGhost(-9999, -9999, -9999);
}
function movePlacement() {
  const mv = state.move;
  const y = mv.base[1] + mv.dy;
  const pt = pointer && view.rayToAxisPlane(pointer.x, pointer.y, 1, y * V);
  if (!pt) return null;
  let x = Math.round(pt[0] / V - mv.w / 2), z = Math.round(pt[2] / V - mv.d / 2);
  if (state.snap) { // mantém o mesmo alinhamento com a grade de 2 m que a construção já tinha
    const ox = ((mv.base[0] % 4) + 4) % 4, oz = ((mv.base[2] % 4) + 4) % 4;
    x = Math.round((x - ox) / 4) * 4 + ox; z = Math.round((z - oz) / 4) * 4 + oz;
  }
  let hit = 0;
  for (const c of mv.cells) { const v = world.get(c.x + x, c.y + y, c.z + z); if (v !== undefined && bOf(v) !== mv.b) hit++; }
  return { x, y, z, hit };
}
function finishMove(p) {
  const mv = state.move;
  if (p.hit) return flash(`Não dá para soltar aqui: encostaria em ${fmt(p.hit)} blocos de outra construção`);
  const edits = mv.src.map((c) => ({ x: c.x, y: c.y, z: c.z, v: undefined }));
  for (const c of mv.cells) edits.push({ x: c.x + p.x, y: c.y + p.y, z: c.z + p.z, v: c.v });
  const name = bName(mv.b);
  cancelMove();
  world.apply(edits);
  flash(`"${name}" movida (Ctrl+Z desfaz)`);
}
function cancelMove() { state.move = null; state.mode = 'build'; view.setGhost(null); refresh(); }

// ---------- posicionamento ----------
let pointer = null;
let drag = null;

function originFor(base, normal, dims, forBuild) {
  const u = state.size === 4 ? 8 : 4;
  const snap = state.snap && state.group !== 'voxel' && state.mode !== 'altar';
  const o = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    if (normal[i] !== 0) {
      const outward = forBuild ? normal[i] > 0 : normal[i] < 0;
      o[i] = outward ? base[i] : base[i] - dims[i] + 1;
    } else if (i === 1) o[i] = base[1];
    else o[i] = snap ? Math.floor(base[i] / u) * u : base[i] - Math.floor((dims[i] - 1) / 2);
  }
  return o;
}

function placement() {
  if (!pointer) return null;
  const hit = view.pick(pointer.x, pointer.y, workY());
  if (!hit) return null;
  const forBuild = state.mode === 'build' || state.mode === 'altar';
  if (!forBuild && hit.onGround) return { hit, empty: true };
  const st = stamp(), sz = stampSize(st), dims = [sz.w, sz.h, sz.d];
  const base = forBuild ? hit.cell.map((v, i) => v + hit.normal[i]) : hit.cell;
  return { hit, base, st, dims, forBuild, origin: originFor(base, hit.normal, dims, forBuild) };
}

function dragTiles(p) {
  const s = drag.start, n = s.hit.normal, axis = n.findIndex((v) => v !== 0);
  const value = (s.base[axis] + (n[axis] > 0 === s.forBuild ? 0 : 1)) * V;
  const pt = view.rayToAxisPlane(pointer.x, pointer.y, axis, value);
  if (!pt) return [s.origin];
  const cell = [Math.floor(pt[0] / V), Math.floor(pt[1] / V), Math.floor(pt[2] / V)];
  cell[axis] = s.base[axis];
  const cur = originFor(cell, n, s.dims, s.forBuild);
  let use = [0, 1, 2].filter((i) => i !== axis);
  if (s.dims[2] === 1 && s.dims[0] > 1) use = use.filter((i) => i !== 2);
  if (s.dims[0] === 1 && s.dims[2] > 1) use = use.filter((i) => i !== 0);
  const cnt = [0, 0, 0], dir = [1, 1, 1];
  for (const i of use) {
    const diff = cur[i] - s.origin[i];
    dir[i] = Math.sign(diff) || 1;
    cnt[i] = Math.min(60, Math.round(Math.abs(diff) / s.dims[i]));
  }
  const out = [];
  const maxTiles = Math.max(1, Math.min(900, Math.floor(150000 / Math.max(1, s.st.length))));
  for (let a = 0; a <= cnt[0]; a++) for (let b = 0; b <= cnt[1]; b++) for (let c = 0; c <= cnt[2]; c++) {
    if (out.length >= maxTiles) break;
    out.push([s.origin[0] + a * s.dims[0] * dir[0], s.origin[1] + b * s.dims[1] * dir[1], s.origin[2] + c * s.dims[2] * dir[2]]);
  }
  return out;
}

function cellsFor(tiles, st) {
  const out = [];
  const m = curMat();
  for (const o of tiles) for (const c of st) {
    const x = o[0] + c.x, y = o[1] + c.y, z = o[2] + c.z;
    if (state.mode === 'build' || state.mode === 'altar') out.push({ x, y, z, code: encode(m, c.s, c.r), s: c.s, r: c.r });
    else {
      const cur = world.get(x, y, z);
      if (cur === undefined) continue;
      out.push({ x, y, z, code: cur });
    }
  }
  return out;
}

function updateHover() {
  if (state.mode === 'move') {
    const p = movePlacement();
    if (!p) { view.moveGhost(-9999, -9999, -9999); return; }
    view.moveGhost(p.x, p.y, p.z, p.hit ? COLORS.erase : COLORS.move);
    const ref = state.altar || { x: 0, y: 0, z: 0 };
    $('sCursor').textContent = `Canto da construção ${state.altar ? '(a partir do altar)' : '(a partir da origem)'}: X ${p.x - ref.x} · Y ${p.y - ref.y} · Z ${p.z - ref.z} blocos` + (p.hit ? ` · encosta em ${fmt(p.hit)} blocos de outra construção` : '');
    return;
  }
  const p = placement();
  if (!p || p.empty) {
    view.setGhost(null);
    $('sCursor').textContent = p ? 'Cursor: chão (nada para ' + { erase: 'apagar', paint: 'pintar', pick: 'copiar' }[state.mode] + ')' : 'Cursor: –';
    return;
  }
  const tiles = drag ? (drag.tiles = dragTiles(p)) : [p.origin];
  const cells = state.mode === 'pick' ? cellsFor([p.hit.cell], [{ x: 0, y: 0, z: 0 }]) : cellsFor(tiles, drag ? drag.start.st : p.st);
  if (state.mode === 'altar') {
    view.setGhost([0, 1, 2, 3].map((i) => ({ x: p.origin[0], y: p.origin[1] + i, z: p.origin[2], code: encode(0, 0, 0) })), COLORS.altar);
  } else view.setGhost(cells.length > 60000 ? cells.slice(0, 60000) : cells, COLORS[state.mode]);
  const c = p.forBuild ? p.origin : p.hit.cell;
  const ref = state.altar || { x: 0, y: 0, z: 0 };
  const r = [c[0] - ref.x, c[1] - ref.y, c[2] - ref.z];
  $('sCursor').textContent = `${p.forBuild ? 'Canto da peça' : 'Bloco'} ${state.altar ? '(a partir do altar)' : '(a partir da origem)'}: X ${r[0]} · Y ${r[1]} · Z ${r[2]} blocos (${meters(r[0])} · ${meters(r[1])} · ${meters(r[2])})` + (drag && drag.tiles.length > 1 ? ` · ${drag.tiles.length} peças` : '');
}

function commit(tiles, st) {
  const edits = [];
  const m = curMat();
  for (const o of tiles) for (const c of st) {
    const x = o[0] + c.x, y = o[1] + c.y, z = o[2] + c.z;
    if (state.mode === 'build') { edits.push({ x, y, z, v: withB(encode(m, c.s, c.r), state.activeB) }); continue; }
    const cur = world.get(x, y, z);
    if (cur === undefined) continue;
    if (state.mode === 'erase') edits.push({ x, y, z, v: undefined });
    else if (state.mode === 'paint') { const d = decode(cur); edits.push({ x, y, z, v: withB(encode(m, d.s, d.r), bOf(cur)) }); }
  }
  const n = world.apply(edits);
  if (n) flash(`${{ build: 'Construídos', erase: 'Apagados', paint: 'Pintados' }[state.mode]} ${fmt(n)} blocos`);
}

function pickMaterial(cell) {
  const v = world.get(...cell);
  if (v === undefined) return;
  const { m } = decode(v);
  const mat = MATERIALS[m];
  if (mat.kind === 'roof') { state.group = state.group === 'voxel' ? 'voxel' : 'telhado'; }
  else if (state.group === 'telhado') state.group = 'marreta';
  state.mat[matKind()] = m;
  state.mode = 'build';
  flash(`Material copiado: ${mat.pt}`);
  refresh();
}

const canvas = $('c');
const ndc = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }; };
canvas.addEventListener('pointermove', (e) => { pointer = ndc(e); updateHover(); });
canvas.addEventListener('pointerleave', () => { if (state.mode === 'move') { pointer = null; view.moveGhost(-9999, -9999, -9999); return; } if (!drag) { pointer = null; view.setGhost(null); } });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  pointer = ndc(e);
  if (state.mode === 'move') { const mp = movePlacement(); if (mp) finishMove(mp); return; }
  const p = placement();
  if (!p || p.empty) return;
  if (state.mode === 'pick') return pickMaterial(p.hit.cell);
  if (state.mode === 'altar') {
    state.altar = { x: p.origin[0], y: p.origin[1], z: p.origin[2] };
    state.mode = 'build';
    updateAltar(); refresh(); save();
    return flash('Altar posicionado');
  }
  drag = { start: p, tiles: [p.origin] };
  canvas.setPointerCapture(e.pointerId);
  updateHover();
});
canvas.addEventListener('pointerup', (e) => {
  if (e.button !== 0 || !drag) return;
  commit(drag.tiles, drag.start.st);
  drag = null;
  updateHover();
});

// ---------- controles ----------
function setMode(m) { if (state.mode === 'move') { state.move = null; view.setGhost(null); } state.mode = m; drag = null; refresh(); }
$('modes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMode(b.dataset.mode); });
$('groups').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.group = b.dataset.group; if (state.mode !== 'build' && state.mode !== 'erase' && state.mode !== 'paint') setMode('build'); refresh(); });
$('tools').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.tool[state.group] = b.dataset.tool; if (state.mode !== 'build' && state.mode !== 'erase' && state.mode !== 'paint') setMode('build'); refresh(); });
$('size').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.size = +b.dataset.size; refresh(); } });
$('brush').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.brush = +b.dataset.brush; refresh(); } });
$('btnRot').onclick = () => { if (state.mode === 'move') { state.move.rot = (state.move.rot + 1) & 3; prepMove(); refresh(); return; } state.rot = (state.rot + 1) & 3; refresh(); };
$('palette').addEventListener('click', (e) => { const b = e.target.closest('.mat'); if (!b) return; state.mat[matKind()] = +b.dataset.mat; if (state.mode !== 'build' && state.mode !== 'erase' && state.mode !== 'paint') setMode('build'); refresh(); });
$('matSearch').addEventListener('input', renderPalette);
$('floorUp').onclick = () => setFloor(state.floor + 1);
$('floorDown').onclick = () => setFloor(state.floor - 1);
$('floorH').addEventListener('change', (e) => { state.floorH = Math.max(1, Math.min(40, Math.round(+e.target.value) || 5)); e.target.value = state.floorH; applyFloor(); save(); });
$('views').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.view = b.dataset.view; refresh(); applyFloor(); } });
function setCam(c) { state.cam = c; if (c === 'top' && state.view === 'all') state.view = 'upto'; view.setMode(c); refresh(); applyFloor(); }
$('cams').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setCam(b.dataset.cam); });
$('btnFrame').onclick = () => view.frame(world.bounds());
$('snap').onchange = (e) => { state.snap = e.target.checked; updateHover(); };
$('btnAltar').onclick = () => setMode(state.mode === 'altar' ? 'build' : 'altar');
$('btnAltarDel').onclick = () => { state.altar = null; updateAltar(); save(); };
$('altarLevel').onchange = (e) => { state.altarLevel = +e.target.value; updateAltar(); save(); };
$('areaUnit').onchange = (e) => { state.areaUnit = e.target.value; updateAltar(); save(); };
$('showArea').onchange = (e) => { state.showArea = e.target.checked; updateAltar(); };
$('btnUndo').onclick = () => { if (state.mode === 'move') cancelMove(); world.undo() || flash('Nada para desfazer'); };
$('btnRedo').onclick = () => { if (state.mode === 'move') cancelMove(); world.redo() || flash('Nada para refazer'); };
$('name').addEventListener('input', (e) => { state.name = e.target.value; save(); });

window.addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  if (!$('modal').hidden) { if (k === 'escape') closeModal(); return; }
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y') && state.mode === 'move') cancelMove();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? world.redo() : world.undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); world.redo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (state.mode === 'move') {
    if (k === 'r') { state.move.rot = (state.move.rot + (e.shiftKey ? 3 : 1)) & 3; prepMove(); refresh(); return; }
    if (k === 'pageup' || k === '+' || k === '=') { e.preventDefault(); state.move.dy++; updateHover(); return; }
    if (k === 'pagedown' || k === '-') { e.preventDefault(); state.move.dy--; updateHover(); return; }
    if (k === 'escape') { cancelMove(); flash('Movimento cancelado'); return; }
  }
  if (k === 'm') { startMove(state.activeB); return; }
  const tool = TOOLS.find((t) => t.key === k);
  if (tool) { state.group = tool.group; state.tool[tool.group] = tool.id; if (state.mode !== 'build' && state.mode !== 'erase' && state.mode !== 'paint') setMode('build'); refresh(); return; }
  const pan = 1.5;
  switch (k) {
    case 'r': state.rot = (state.rot + (e.shiftKey ? 3 : 1)) & 3; refresh(); break;
    case 'b': setMode('build'); break;
    case 'x': setMode('erase'); break;
    case 'p': setMode('paint'); break;
    case 'i': setMode('pick'); break;
    case 'g': state.snap = !state.snap; refresh(); flash(state.snap ? 'Encaixe na grade ligado' : 'Encaixe na grade desligado'); break;
    case 't': setCam(state.cam === '3d' ? 'top' : '3d'); break;
    case 'f': view.frame(world.bounds()); break;
    case 'h': showHelp(); break;
    case 'pageup': case '+': case '=': e.preventDefault(); setFloor(state.floor + 1); break;
    case 'pagedown': case '-': e.preventDefault(); setFloor(state.floor - 1); break;
    case '[': state.brush = state.brush === 4 ? 2 : 1; refresh(); break;
    case ']': state.brush = state.brush === 1 ? 2 : 4; refresh(); break;
    case 'w': case 'arrowup': view.pan(0, pan); break;
    case 's': case 'arrowdown': view.pan(0, -pan); break;
    case 'a': case 'arrowleft': view.pan(-pan, 0); break;
    case 'd': case 'arrowright': view.pan(pan, 0); break;
    case 'escape': drag = null; closeModal(); updateHover(); break;
    default: return;
  }
});

// ---------- janelas ----------
function openModal(title, html) {
  $('modal').dataset.kind = '';
  document.querySelector('#modal .card').classList.remove('wide');
  $('modalTitle').textContent = title; $('modalBody').innerHTML = html; $('modal').hidden = false;
}
function closeModal() { $('modal').hidden = true; $('modal').dataset.kind = ''; }
$('modalClose').onclick = closeModal;
$('modal').addEventListener('click', (e) => { if (e.target === $('modal')) closeModal(); });

function showHelp() {
  const rows = [
    ['Botão esquerdo', 'Construir, apagar ou pintar. Arraste para repetir a peça em linha ou em área.'],
    ['Botão direito', 'Girar a câmera (arrastar).'],
    ['Botão do meio / roda', 'Mover a câmera / zoom.'],
    ['W A S D, setas', 'Mover a câmera.'],
    ['1 a 0', 'Formas da marreta, na mesma ordem do jogo. V = bloco de 0,5 m.'],
    ['R / Shift+R', 'Girar a peça 90°.'],
    ['B · X · P · I', 'Construir · Apagar · Pintar · Copiar material.'],
    ['PageUp / PageDown ou + / −', 'Subir ou descer um andar.'],
    ['T', 'Alternar entre 3D e planta vista de cima.'],
    ['G', 'Ligar/desligar encaixe na grade de 2 m.'],
    ['F', 'Enquadrar a base inteira.'],
    ['M', 'Mover a construção selecionada inteira. Enquanto move: R gira, PageUp/PageDown sobe ou desce, clique solta, Esc cancela.'],
    ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer.'],
  ];
  openModal('Como usar', `<p>Cada bloco da planta tem 0,5 m, a mesma unidade do Enshrouded. As peças da marreta de 2 m ocupam 4 blocos e as de 4 m ocupam 8. Para reproduzir no jogo, escolha o andar, use a vista "Só este andar" em planta e conte os blocos a partir do altar (as coordenadas aparecem na barra inferior).</p>
  <table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
  <p>Medidas e materiais vêm de wikis da comunidade da versão 1.0. As texturas são aproximações, não imagens do jogo. A área do altar aparece em blocos (40 a 160); se no seu jogo ela parecer maior, troque "Medida da área" para metros.</p>`);
}
$('btnHelp').onclick = showHelp;

async function openProjects() {
  const where = cloudReady
    ? 'Os projetos ficam salvos na sua conta do claude.ai e aparecem em qualquer PC em que você abrir este planejador. O projeto atual também é salvo sozinho a cada mudança.'
    : cloud ? 'Conectando à sua conta… Por enquanto, a lista abaixo é a deste navegador.'
    : 'Os projetos ficam guardados neste navegador (abra o planejador pelo claude.ai para salvar na sua conta). O projeto atual também é salvo sozinho a cada mudança.';
  openModal('Projetos', `<p>${where}</p>
  <div class="saverow"><input id="saveName" aria-label="Nome para salvar" maxlength="60" value="${esc(state.name)}"><button class="primary" id="saveBtn">Salvar cópia</button></div>
  <ul class="plist"><li><span>Carregando…</span></li></ul>`);
  const modal = $('modalBody');
  const ul = modal.querySelector('.plist');
  let list;
  if (cloudReady) {
    try { list = await cloud.list(); } catch (e) { list = null; ul.innerHTML = `<li><span>Não foi possível ler a lista: ${esc(cloudError(e))}.</span></li>`; }
  } else list = store.listProjects();
  if (!modal.contains(ul)) return; // a janela foi fechada ou trocada
  if (list) ul.innerHTML = list.map((p) => `<li><span>${esc(p.name)}<small>${fmt(p.blocks)} blocos · ${new Date(p.savedAt).toLocaleString('pt-BR')}</small></span><button data-open="${esc(p.name)}">Abrir</button><button class="danger" data-del="${esc(p.name)}">Excluir</button></li>`).join('') || '<li><span>Nenhum projeto salvo ainda.</span></li>';
  $('saveBtn').onclick = async () => {
    const name = $('saveName').value.trim().slice(0, 60) || 'Sem nome';
    state.name = name; $('name').value = name; save();
    const data = snapshot();
    const localOk = store.saveProject(name, data);
    if (cloudReady) {
      $('saveBtn').disabled = true; flash('Salvando na conta…');
      try { await cloud.save(projectId(name), data); flash(`Projeto "${name}" salvo na sua conta`); }
      catch (e) { flash(`Não foi possível salvar na conta: ${cloudError(e)}` + (localOk ? ' (ficou salvo neste navegador)' : '')); }
    } else flash(localOk ? `Projeto "${name}" salvo` : 'Não foi possível salvar (armazenamento cheio ou bloqueado)');
    if (modal.contains(ul)) openProjects();
  };
  ul.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.open) {
      let data = null;
      if (cloudReady) {
        b.disabled = true; b.textContent = 'Abrindo…';
        try { const r = await cloud.load(projectId(b.dataset.open)); data = r.found ? r.data : null; }
        catch (err) { b.disabled = false; b.textContent = 'Abrir'; return flash(`Não foi possível abrir: ${cloudError(err)}`); }
      } else data = store.loadProject(b.dataset.open);
      if (!data) return flash('Não foi possível abrir esse projeto');
      loadData(data); edited = true; closeModal(); flash('Projeto aberto');
    }
    if (b.dataset.del) {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirmar'; return; }
      store.deleteProject(b.dataset.del);
      if (cloudReady) {
        b.disabled = true;
        try { await cloud.remove(projectId(b.dataset.del)); } catch (err) { flash(`Não foi possível excluir da conta: ${cloudError(err)}`); }
      }
      if (modal.contains(ul)) openProjects();
    }
  };
}
$('btnProjects').onclick = openProjects;

$('btnNew').onclick = () => {
  openModal('Novo projeto', `<p>Isso limpa a cena atual. Se quiser guardar o que está aqui, salve antes em Projetos.</p>
  <div class="saverow"><button class="primary" id="newEmpty">Começar do zero</button><button id="newSample">Abrir o exemplo</button><button id="newCancel">Cancelar</button></div>`);
  $('newEmpty').onclick = () => { loading = true; resetBuildings(); world.clear(); state.altar = null; state.name = 'Minha base'; $('name').value = state.name; afterLoad(); loading = false; edited = true; closeModal(); };
  $('newSample').onclick = () => { loadSample(); edited = true; closeModal(); };
  $('newCancel').onclick = closeModal;
};

// ---------- salvar / abrir ----------
function snapshot() {
  return store.serialize(world, { name: state.name, altar: state.altar, floorH: state.floorH, altarLevel: state.altarLevel, areaUnit: state.areaUnit, buildings: state.buildings, activeB: state.activeB, trash: state.trash });
}
let saveTimer, cloudTimer;
let saveWarned = false;
let loading = false;   // true enquanto um projeto é carregado (não conta como edição)
let edited = false;    // a pessoa mexeu na planta desde que a página abriu
let cloud = null;      // conexão com a conta (null fora do claude.ai)
let cloudReady = false; // só grava na conta depois de ler o que já está lá
function setCloudState(text, cls = '') { const el = $('sCloud'); el.textContent = text; el.className = 'cloud ' + cls; }
function save() {
  if (!loading) edited = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const ok = store.saveCurrent(snapshot());
    if (!ok && !saveWarned && !cloudReady) { saveWarned = true; flash('Atenção: o navegador não deixou salvar (armazenamento cheio ou bloqueado)'); }
    if (ok) saveWarned = false;
  }, 500);
  if (cloudReady) {
    clearTimeout(cloudTimer);
    setCloudState('Alterações não salvas na conta…');
    cloudTimer = setTimeout(saveCloudCurrent, 3000);
  }
}
async function saveCloudCurrent() {
  setCloudState('Salvando na conta…');
  try {
    const done = await cloud.save(CURRENT_ID, snapshot(), 'current');
    if (done) setCloudState('Salvo na sua conta', 'ok');
  } catch (e) { setCloudState('Não salvo na conta: ' + cloudError(e), 'warn'); }
}
// Antes de fechar a aba, grava logo o que estiver pendente.
window.addEventListener('beforeunload', () => {
  if (saveTimer) { clearTimeout(saveTimer); store.saveCurrent(snapshot()); }
  if (cloudReady && cloudTimer) { clearTimeout(cloudTimer); cloud.save(CURRENT_ID, snapshot(), 'current').catch(() => {}); }
});

let imageGen = null;
function afterLoad() {
  imageGen?.reset();
  $('name').value = state.name;
  $('floorH').value = state.floorH;
  $('altarLevel').value = state.altarLevel;
  $('areaUnit').value = state.areaUnit;
  state.floor = 0;
  updateSummary(); updateAltar(); applyFloor(); refresh();
  view.frame(world.bounds() || { min: [-8, 0, -8], max: [8, 4, 8] });
  save();
}
function resetBuildings(list, active) {
  if (state.mode === 'move') { state.move = null; state.mode = 'build'; view.setGhost(null); }
  state.buildings = Array.isArray(list) && list.length ? list.filter((b) => b && Number.isInteger(b.id)).map((b) => ({ id: b.id, name: String(b.name || `Construção ${b.id}`).slice(0, 60) })) : [{ id: 1, name: 'Construção 1' }];
  if (!state.buildings.length) state.buildings = [{ id: 1, name: 'Construção 1' }];
  state.activeB = state.buildings.some((b) => b.id === active) ? active : state.buildings[0].id;
  state.trash = {};
  state.bstats = new Map();
}
function loadData(data) {
  loading = true;
  resetBuildings(data?.buildings, data?.activeB);
  if (data?.trash && typeof data.trash === 'object') for (const [k, v] of Object.entries(data.trash)) if (+k > 0) state.trash[+k] = String(v).slice(0, 60);
  const meta = store.deserialize(data, world) || {};
  state.name = meta.name || 'Minha base';
  state.altar = meta.altar || null;
  state.floorH = meta.floorH || 5;
  state.altarLevel = meta.altarLevel || 1;
  state.areaUnit = meta.areaUnit || 'blocks';
  afterLoad();
  loading = false;
}
function loadSample() {
  loading = true;
  resetBuildings([{ id: 1, name: 'Casinha' }], 1);
  world.clear();
  const s = sampleHouse();
  world.apply(s.edits.map((e) => ({ ...e, v: withB(e.v, 1) })), false);
  state.altar = s.altar;
  state.name = 'Exemplo: casinha de 6 × 6 m';
  afterLoad();
  loading = false;
}

let altarTimer;
world.onChange = () => { updateSummary(); clearTimeout(altarTimer); altarTimer = setTimeout(updateAltar, 150); save(); };

imageGen = initImageGen({
  $, world, view, state, openModal, flash, unkey,
  siteInfo, newBuilding, bName, cellsOfBuilding, refreshBuildings: () => { renderBuildings(); save(); },
  setName: (n) => { state.name = n; $('name').value = n; save(); },
});
$('btnImage').onclick = () => imageGen.open('image');
$('btnPrompt').onclick = () => imageGen.open('text');
window.__planner = { world, view, state };
const saved = store.loadCurrent();
const localSavedAt = saved?.savedAt || 0;
if (saved && saved.cells) loadData(saved); else { loadSample(); setTimeout(showHelp, 400); }
edited = false;
startCloud();

// ---------- conta do claude.ai ----------
async function startCloud() {
  cloud = await connectCloud();
  if (!cloud) { setCloudState('Salvando neste navegador'); return; }
  setCloudState('Conectando à sua conta…');
  let r;
  try { r = await cloud.load(CURRENT_ID); }
  catch (e) {
    // Sem leitura confirmada não gravamos nada na conta, para não apagar o que já está lá.
    setCloudState('Conta indisponível; salvando neste navegador', 'warn');
    return;
  }
  if (!r.found && r.fromCache) { setCloudState('Conta indisponível; salvando neste navegador', 'warn'); return; }
  if (r.found && (r.data.savedAt || 0) > localSavedAt) {
    if (!edited) {
      if (!$('modal').hidden && $('modalTitle').textContent === 'Como usar') closeModal();
      loadData(r.data); edited = false;
      flash('Projeto atual carregado da sua conta');
    } else {
      // Você já começou a mexer aqui: a versão da conta vira uma cópia, nada se perde.
      const name = `Recuperado da conta ${new Date(r.data.savedAt).toLocaleString('pt-BR')}`.slice(0, 60);
      try { await cloud.save(projectId(name), { ...r.data, name }); flash(`A versão que estava na conta foi guardada como "${name}"`); } catch {}
    }
  }
  cloudReady = true;
  setCloudState('Conectado à sua conta', 'ok');
  // Só grava se houver algo seu para guardar (nunca o exemplo de boas-vindas sozinho).
  if (edited || (localSavedAt && (!r.found || (r.data.savedAt || 0) < localSavedAt))) save();
  migrateLocal();
}

// Na primeira vez em cada navegador, envia os projetos salvos nele para a conta.
async function migrateLocal() {
  const flag = 'enshrouded-planner:v1:migrated:' + cloud.uid;
  try { if (localStorage.getItem(flag)) return; } catch { return; }
  const local = store.listProjects();
  if (!local.length) { try { localStorage.setItem(flag, '1'); } catch {} return; }
  try {
    const have = new Set((await cloud.list()).map((p) => p.name));
    let n = 0;
    for (const p of local) {
      if (have.has(p.name)) continue;
      const data = store.loadProject(p.name);
      if (data) { await cloud.save(projectId(p.name), data); n++; }
    }
    localStorage.setItem(flag, '1');
    if (n) flash(`${n} projeto(s) deste navegador enviados para a sua conta`);
  } catch { /* tenta de novo na próxima vez que abrir */ }
}
