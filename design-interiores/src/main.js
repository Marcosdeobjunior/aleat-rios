// Interface: liga catálogo, planta 2D, 3D, propriedades e orçamento.
import { CATALOG, CATEGORIES, FLOOR_SWATCHES, WALL_SWATCHES, PALETTES, SHAPES } from './data/catalog.js';
import {
  createProject, createRoom, createItem, checkRoom, resnapOpenings, snapOpening, projectBudget, budgetCSV,
  serialize, deserialize, floorArea, wallArea, fmtNum, fmtBRL, uid, STATUS, findFreeSpot, makeCustom,
} from './model.js';
import { loadProject, saveProject } from './storage.js';
import { Plan2D } from './plan2d.js';
import { View3D } from './view3d.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  for (const k of kids) if (k != null) e.append(k);
  return e;
};

// ---------- Estado ----------
let project = loadProject() || createProject();
let selectedId = null;
let issues = new Map();
let undo = [], redo = [];
let snapshot = serialize(project);
let view = localStorage.getItem('design-interiores:view') || 'split';

const room = () => project.rooms.find((r) => r.id === project.activeRoom) || project.rooms[0];
const selected = () => room()?.items.find((i) => i.id === selectedId) || null;

const app = {
  room, selected,
  issues: () => issues,
  select(id) { selectedId = id; refreshSelection(); },
  changed, addItem,
  duplicate: duplicateItem,
  cursor(x, y) { cursorPos = [x, y]; renderStatus(); },
  focusProps() { setTab('item'); $('iName').focus(); $('iName').select(); },
};
let cursorPos = null;

const plan = new Plan2D($('plan'), app);
const v3 = new View3D($('view3d'), app);
let dirty3d = true;

// ---------- Ciclo de mudanças ----------
function changed(commit, src) {
  issues = checkRoom(room());
  plan.draw();
  if (src !== 'from3d') schedule3d();
  fillItemForm();
  renderStatus();
  if (commit) {
    const now = serialize(project);
    if (now !== snapshot) { undo.push(snapshot); if (undo.length > 150) undo.shift(); redo = []; snapshot = now; }
    saveProject(project);
    renderRooms();
    renderBudget();
    if (src === 'from3d') schedule3d();
  }
}

let raf3d = 0;
function schedule3d() {
  dirty3d = true;
  if (raf3d) return;
  raf3d = requestAnimationFrame(() => { raf3d = 0; if (view !== '2d') { v3.rebuild(); dirty3d = false; } });
}

function restore(json) {
  const keepRoom = project.activeRoom;
  project = deserialize(json);
  if (project.rooms.some((r) => r.id === keepRoom)) project.activeRoom = keepRoom;
  snapshot = serialize(project);
  if (!selected()) selectedId = null;
  saveProject(project);
  renderAll();
}
function doUndo() { if (!undo.length) return toast('Nada para desfazer'); redo.push(serialize(project)); restore(undo.pop()); }
function doRedo() { if (!redo.length) return toast('Nada para refazer'); undo.push(serialize(project)); restore(redo.pop()); }

function renderAll() {
  issues = checkRoom(room());
  $('projName').value = project.name;
  renderRooms(); fillRoomForm(); renderBudget(); renderCatalog(); refreshSelection(); renderStatus();
  plan.draw(); schedule3d();
}

// ---------- Itens ----------
const isRug = (it) => it.shape === 'rug';
// Aceita id do catálogo, id de "Meus móveis" ou um modelo.
function addItem(src, x, y) {
  const r = room();
  if (typeof src === 'string') src = (project.custom || []).find((c) => c.id === src) || src;
  const it = createItem(src, r, x, y);
  if (x == null && !it.opening && !isRug(it)) { // procura um espaço livre
    const spot = findFreeSpot(r, it);
    if (spot) [it.x, it.y] = spot; else toast('Sem espaço livre: o item ficou no centro');
  }
  r.items.push(it);
  selectedId = it.id;
  setTab('item');
  changed(true);
  refreshSelection();
  return it;
}

function duplicateItem(id, dx = 0.2, dy = 0.2) {
  const r = room(), src = r.items.find((i) => i.id === id);
  if (!src) return null;
  const copy = { ...src, id: uid('i'), x: src.x + dx, y: src.y + dy, status: 'planned' };
  if (copy.opening) snapOpening(r, copy, copy.x + 0.3, copy.y + 0.3);
  r.items.push(copy);
  selectedId = copy.id;
  changed(dx === 0 && dy === 0 ? false : true);
  refreshSelection();
  return copy;
}

function deleteSelected() {
  const r = room(), it = selected();
  if (!it) return;
  r.items = r.items.filter((i) => i !== it);
  selectedId = null;
  changed(true); refreshSelection();
}

function rotateSelected(deg) {
  const it = selected();
  if (!it || it.opening) return;
  it.rot = (((it.rot + deg) % 360) + 360) % 360;
  changed(true);
}

function refreshSelection() {
  plan.draw();
  v3.updateSelection();
  fillItemForm(true);
  renderStatus();
}

// ---------- Ambientes ----------
function renderRooms() {
  const ul = $('roomList');
  ul.replaceChildren();
  for (const r of project.rooms) {
    const li = el('li', { className: r.id === project.activeRoom ? 'on' : '', title: 'Clique duas vezes para renomear' },
      el('span', { className: 'nm', textContent: r.name }),
      el('span', { className: 'meta', textContent: `${fmtNum(floorArea(r), 1)} m²` }),
    );
    const dup = el('button', { textContent: '⧉', title: 'Duplicar ambiente' });
    const del = el('button', { textContent: '✕', title: 'Excluir ambiente' });
    li.append(dup, del);
    li.onclick = (e) => { if (e.target === dup || e.target === del) return; switchRoom(r.id); };
    li.ondblclick = async () => { const n = await ask('Renomear ambiente', '', r.name); if (n && n.trim()) { r.name = n.trim(); changed(true); } };
    dup.onclick = () => {
      const c = deserialize({ rooms: [JSON.parse(JSON.stringify(r))] }).rooms[0];
      c.id = uid('r'); c.name = `${r.name} (cópia)`;
      c.items.forEach((i) => { i.id = uid('i'); }); c.extras.forEach((x) => { x.id = uid('e'); });
      project.rooms.push(c); switchRoom(c.id); changed(true);
    };
    del.onclick = async () => {
      if (project.rooms.length === 1) return toast('O projeto precisa de pelo menos um ambiente');
      if (!(await ask(`Excluir "${r.name}"?`, 'Todos os itens deste ambiente serão apagados. Dá para desfazer com Ctrl+Z.'))) return;
      project.rooms = project.rooms.filter((x) => x !== r);
      if (project.activeRoom === r.id) switchRoom(project.rooms[0].id);
      changed(true);
    };
    ul.append(li);
  }
}

function switchRoom(id) {
  project.activeRoom = id; selectedId = null;
  issues = checkRoom(room());
  renderRooms(); fillRoomForm(); refreshSelection(); renderBudget();
  plan.fit(); v3.rebuild(); v3.preset('persp');
  saveProject(project);
}

$('btnAddRoom').onclick = async () => {
  const n = await ask('Novo ambiente', 'Nome do cômodo', `Ambiente ${project.rooms.length + 1}`);
  if (n == null) return;
  const r = createRoom(n.trim() || 'Ambiente', 3.5, 3);
  const cur = room(); r.floorColor = cur.floorColor; r.wallColor = cur.wallColor;
  r.items.push(createItem('porta', r, r.width / 2, r.length));
  project.rooms.push(r);
  switchRoom(r.id); changed(true);
};

function fillRoomForm() {
  const r = room();
  const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  set('rWidth', r.width); set('rLength', r.length); set('rHeight', r.height);
  $('rFloor').value = r.floorColor; $('rWall').value = r.wallColor;
  set('rFloorPrice', r.floorPrice || ''); set('rPaintPrice', r.paintPrice || '');
  $('roomArea').textContent = `Piso ${fmtNum(floorArea(r))} m² · Paredes ${fmtNum(wallArea(r))} m² (sem vãos) · Perímetro ${fmtNum(2 * (r.width + r.length))} m`;
  for (const [box, key] of [['floorSwatches', 'floorColor'], ['wallSwatches', 'wallColor']])
    for (const b of $(box).children) b.classList.toggle('on', b.dataset.c === r[key]);
}

const roomNum = (id, key, min) => {
  const inp = $(id);
  const apply = (commit) => {
    const v = parseFloat(inp.value);
    if (!Number.isFinite(v) || v < min) { if (commit) fillRoomForm(); return; }
    room()[key] = v;
    if (key === 'width' || key === 'length') resnapOpenings(room());
    fillRoomForm(); changed(commit);
  };
  inp.addEventListener('input', () => apply(false));
  inp.addEventListener('change', () => apply(true));
};
roomNum('rWidth', 'width', 0.5); roomNum('rLength', 'length', 0.5); roomNum('rHeight', 'height', 1.8);
roomNum('rFloorPrice', 'floorPrice', 0); roomNum('rPaintPrice', 'paintPrice', 0);
for (const [id, key] of [['rFloor', 'floorColor'], ['rWall', 'wallColor']]) {
  $(id).addEventListener('input', () => { room()[key] = $(id).value; changed(false); });
  $(id).addEventListener('change', () => { fillRoomForm(); changed(true); });
}
for (const [box, list, key] of [['floorSwatches', FLOOR_SWATCHES, 'floorColor'], ['wallSwatches', WALL_SWATCHES, 'wallColor']]) {
  for (const c of list) {
    const b = el('button', { title: c, ariaLabel: `Cor ${c}` });
    b.style.background = c; b.dataset.c = c;
    b.onclick = () => { room()[key] = c; fillRoomForm(); changed(true); };
    $(box).append(b);
  }
}
for (const p of PALETTES) {
  const name = el('button', { textContent: p.name, title: 'Aplicar piso e parede' });
  name.onclick = () => { room().floorColor = p.floor; room().wallColor = p.wall; fillRoomForm(); changed(true); toast(`Paleta ${p.name} aplicada`); };
  const colors = el('div', { className: 'pal-colors' });
  for (const c of [p.floor, p.wall, ...p.accent]) {
    const b = el('button', { title: c, ariaLabel: `Cor ${c}` }); b.style.background = c;
    b.onclick = () => { const it = selected(); if (!it) return toast('Selecione um móvel para aplicar a cor'); it.color = c; changed(true); };
    colors.append(b);
  }
  $('paletteList').append(el('div', { className: 'pal' }, el('div', { className: 'pal-name' }, name), colors));
}

// ---------- Catálogo ----------
function renderCatalog() {
  const q = $('catSearch').value.trim().toLowerCase();
  const box = $('catalogList');
  box.replaceChildren();
  const mine = (project.custom || []).filter((c) => !q || c.name.toLowerCase().includes(q));
  if (mine.length || !q) {
    const det = el('details', { className: 'cat-group mine', open: true }, el('summary', { textContent: `Meus móveis (${mine.length})` }));
    if (!mine.length) det.append(el('p', { className: 'hint', textContent: 'Cadastre seus móveis com as medidas reais em "+ Meu móvel" ou salve um item editado.' }));
    for (const c of mine) det.append(catButton(c, true));
    box.append(det);
  }
  for (const cat of CATEGORIES) {
    const items = CATALOG.filter((c) => c.cat === cat.id && (!q || c.name.toLowerCase().includes(q)));
    if (!items.length) continue;
    const det = el('details', { className: 'cat-group', open: !!q || cat.id === 'sala' },
      el('summary', { textContent: `${cat.name} (${items.length})` }));
    for (const c of items) det.append(catButton(c, false));
    box.append(det);
  }
  if (!box.children.length) box.append(el('p', { className: 'hint', textContent: 'Nada encontrado.' }));
}
$('catSearch').addEventListener('input', renderCatalog);

function catButton(c, mine) {
  const sw = el('span', { className: 'sw' }); sw.style.background = c.color;
  const b = el('div', { className: 'cat-item', draggable: true, tabIndex: 0, role: 'button', title: `${c.name} — ${fmtBRL(c.price || 0)}` },
    sw, el('span', { className: 'nm', textContent: c.name }),
    el('span', { className: 'dim', textContent: `${Math.round(c.w * 100)}×${Math.round(c.d * 100)}` }));
  if (mine) {
    const ed = el('span', { textContent: '✎', title: 'Editar' }), rm = el('span', { textContent: '✕', title: 'Remover de Meus móveis' });
    ed.onclick = (e) => { e.stopPropagation(); openMine(c); };
    rm.onclick = async (e) => {
      e.stopPropagation();
      if (!(await ask(`Remover "${c.name}" de Meus móveis?`, 'Os itens já colocados nos ambientes continuam lá.'))) return;
      project.custom = project.custom.filter((x) => x !== c); changed(true); renderCatalog();
    };
    b.append(el('span', { className: 'acts' }, ed, rm));
  }
  b.onclick = () => addItem(c.id);
  b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addItem(c.id); } };
  b.ondragstart = (e) => { e.dataTransfer.setData('text/catalog', c.id); e.dataTransfer.effectAllowed = 'copy'; };
  return b;
}

// ---------- Meus móveis ----------
for (const [id, label] of SHAPES) $('mShape').append(el('option', { value: id, textContent: label }));
let mineEditing = null;
function openMine(tpl) {
  mineEditing = tpl && tpl.custom ? tpl : null;
  const t = tpl || { name: '', shape: 'table', w: 1.2, d: 0.6, h: 0.75, elev: 0, color: '#2f2f2f', price: 0, store: '' };
  $('mineTitle').textContent = mineEditing ? 'Editar meu móvel' : 'Novo móvel meu';
  $('mOk').textContent = mineEditing ? 'Salvar' : 'Salvar e adicionar';
  $('mName').value = t.name;
  $('mShape').value = [...$('mShape').options].some((o) => o.value === t.shape) ? t.shape : 'cabinet';
  const cm = (v) => Math.round(v * 1000) / 10;
  $('mW').value = cm(t.w); $('mD').value = cm(t.d); $('mH').value = cm(t.h); $('mE').value = cm(t.elev || 0);
  $('mColor').value = t.color; $('mPrice').value = t.price || 0; $('mStore').value = t.store || '';
  $('mineDlg').returnValue = '';
  $('mineDlg').showModal();
  $('mName').focus();
}
$('btnNewMine').onclick = () => openMine(null);
$('mineDlg').addEventListener('close', () => {
  if ($('mineDlg').returnValue !== 'ok') return;
  const tpl = makeCustom({
    id: mineEditing?.id, name: $('mName').value, shape: $('mShape').value,
    w: $('mW').value / 100, d: $('mD').value / 100, h: $('mH').value / 100, elev: $('mE').value / 100,
    color: $('mColor').value, price: $('mPrice').value, store: $('mStore').value.trim(),
  });
  project.custom = project.custom || [];
  if (mineEditing) {
    project.custom[project.custom.indexOf(mineEditing)] = tpl;
    renderCatalog(); changed(true); toast(`"${tpl.name}" atualizado. Itens já colocados não mudam.`);
  } else {
    project.custom.push(tpl); renderCatalog(); addItem(tpl.id); toast(`"${tpl.name}" salvo em Meus móveis`);
  }
  mineEditing = null;
});
$('btnSaveMine').onclick = () => {
  const it = selected(); if (!it || it.opening) return;
  const tpl = makeCustom({ ...it, id: undefined });
  project.custom = project.custom || [];
  project.custom.push(tpl); it.catalogId = tpl.id;
  renderCatalog(); changed(true); toast(`"${tpl.name}" salvo em Meus móveis`);
};

// ---------- Propriedades do item ----------
const F = {
  iName: ['name', 'text'], iW: ['w', 'cm'], iD: ['d', 'cm'], iH: ['h', 'cm'], iX: ['x', 'cm'], iY: ['y', 'cm'],
  iE: ['elev', 'cm'], iRot: ['rot', 'deg'], iColor: ['color', 'text'], iPrice: ['price', 'num'],
  iStatus: ['status', 'text'], iStore: ['store', 'text'], iNotes: ['notes', 'text'],
};
function fillItemForm(force) {
  const it = selected();
  $('noSel').hidden = !!it; $('itemForm').hidden = !it;
  if (!it) return;
  for (const [id, [key, kind]] of Object.entries(F)) {
    const inp = $(id);
    if (!force && document.activeElement === inp) continue;
    const v = it[key];
    inp.value = kind === 'cm' ? Math.round(v * 1000) / 10 : kind === 'deg' ? Math.round(v * 10) / 10 : v ?? '';
  }
  $('iD').disabled = it.opening; $('iRot').disabled = it.opening;
  $('btnRotL').disabled = $('btnRotR').disabled = it.opening;
  $('btnFlip').hidden = !(it.shape === 'door');
  $('btnSaveMine').hidden = it.opening;
  const list = issues.get(it.id) || [];
  $('iIssues').replaceChildren(...list.map((m) => el('div', { textContent: m })));
}
for (const [id, [key, kind]] of Object.entries(F)) {
  const inp = $(id);
  const apply = (commit) => {
    const it = selected(); if (!it) return;
    let v = inp.value;
    if (kind !== 'text') {
      v = parseFloat(v);
      if (!Number.isFinite(v)) return;
      if (kind === 'cm') v /= 100;
      if (['w', 'd', 'h'].includes(key)) v = Math.max(0.01, v);
      if (key === 'elev' || key === 'price') v = Math.max(0, v);
      if (kind === 'deg') v = ((v % 360) + 360) % 360;
    }
    it[key] = v;
    if (it.opening && ['x', 'y', 'w'].includes(key)) snapOpening(room(), it, it.x, it.y);
    changed(commit);
    if (['price', 'status', 'name', 'store'].includes(key)) renderBudget();
  };
  inp.addEventListener('input', () => apply(false));
  inp.addEventListener('change', () => { apply(true); fillItemForm(true); });
}
$('btnRotL').onclick = () => rotateSelected(-90);
$('btnRotR').onclick = () => rotateSelected(90);
$('btnFlip').onclick = () => { const it = selected(); if (it) { it.flip = !it.flip; changed(true); } };
$('btnDup').onclick = () => selected() && duplicateItem(selectedId);
$('btnDel').onclick = deleteSelected;
$('itemForm').addEventListener('submit', (e) => e.preventDefault());

// ---------- Orçamento ----------
function renderBudget() {
  const b = projectBudget(project);
  if (document.activeElement !== $('goal')) $('goal').value = project.budgetGoal || '';
  const goal = b.goal || 0, base = Math.max(goal, b.total) || 1;
  $('barBought').style.width = `${(b.bought / base) * 100}%`;
  $('barPlanned').style.width = `${(b.pending / base) * 100}%`;
  $('barBought').parentElement.classList.toggle('over', goal > 0 && b.total > goal);
  const rest = goal - b.total;
  const tot = $('totals'); tot.replaceChildren();
  const row = (k, v, cls = '') => tot.append(el('dt', { textContent: k }), el('dd', { textContent: v, className: cls }));
  row('Total planejado', fmtBRL(b.total), 'big');
  row('Já comprado', fmtBRL(b.bought));
  row('Falta comprar', fmtBRL(b.pending));
  if (goal > 0) row(rest >= 0 ? 'Sobra da meta' : 'Acima da meta', fmtBRL(Math.abs(rest)), rest < 0 ? 'neg' : '');

  const box = $('budgetRooms'); box.replaceChildren();
  for (const rb of b.rooms) {
    const r = rb.room;
    const sec = el('div', { className: 'b-room' }, el('h4', {}, el('span', { textContent: r.name }), el('span', { textContent: fmtBRL(rb.total) })));
    for (const l of rb.lines) {
      if (l.kind === 'extra') continue;
      const chk = el('input', { type: 'checkbox', checked: l.status === 'bought', title: 'Marcar como comprado' });
      chk.onchange = () => {
        const st = chk.checked ? 'bought' : 'planned';
        if (l.kind === 'item') { const it = r.items.find((i) => i.id === l.id); if (it) it.status = st; }
        if (l.kind === 'floor') r.floorStatus = st;
        if (l.kind === 'paint') r.paintStatus = st;
        changed(true);
      };
      const d = el('span', { className: 'd', textContent: l.desc, title: l.kind === 'item' ? 'Selecionar' : '' });
      if (l.kind === 'item') d.onclick = () => { if (project.activeRoom !== r.id) switchRoom(r.id); selectedId = l.id; setTab('item'); refreshSelection(); };
      const v = el('span', { className: 'v' }, fmtBRL(l.value));
      if (/^https?:\/\//i.test(l.store)) v.prepend(el('a', { href: l.store, target: '_blank', rel: 'noopener', textContent: '↗ ', title: l.store }));
      sec.append(el('div', { className: `b-line ${l.status}` }, chk, d, v));
    }
    for (const x of r.extras) {
      const chk = el('input', { type: 'checkbox', checked: x.status === 'bought', title: 'Marcar como pago' });
      chk.onchange = () => { x.status = chk.checked ? 'bought' : 'planned'; changed(true); };
      const desc = el('input', { type: 'text', value: x.desc, placeholder: 'Descrição' });
      desc.onchange = () => { x.desc = desc.value; changed(true); };
      const val = el('input', { type: 'number', value: x.value || '', min: 0, step: 10, placeholder: 'R$' });
      val.onchange = () => { x.value = Math.max(0, parseFloat(val.value) || 0); changed(true); };
      const del = el('button', { textContent: '✕', title: 'Remover' });
      del.onclick = () => { r.extras = r.extras.filter((e) => e !== x); changed(true); };
      sec.append(el('div', { className: 'extra-row' }, chk, desc, val, del));
    }
    const add = el('button', { className: 'add-extra', textContent: '+ Outro custo (mão de obra, frete…)' });
    add.onclick = () => { r.extras.push({ id: uid('e'), desc: '', value: 0, status: 'planned' }); changed(true); box.querySelectorAll('.extra-row input[type=text]').forEach((i) => { if (!i.value) i.focus(); }); };
    sec.append(add);
    box.append(sec);
  }
}
$('goal').addEventListener('change', () => { project.budgetGoal = Math.max(0, parseFloat($('goal').value) || 0); changed(true); });

// ---------- Status ----------
function renderStatus() {
  const r = room(), n = issues.size;
  const parts = [
    `<b>${esc(r.name)}</b> · ${fmtNum(r.width)} × ${fmtNum(r.length)} m · ${fmtNum(floorArea(r))} m²`,
    `${r.items.length} itens`,
    n ? `<span class="warn">⚠ ${n} ${n === 1 ? 'item com alerta' : 'itens com alerta'}</span>` : '<span class="ok">✓ Sem conflitos</span>',
  ];
  if (cursorPos && view !== '3d') parts.push(`Cursor: ${fmtNum(cursorPos[0])} ; ${fmtNum(cursorPos[1])} m`);
  const it = selected();
  if (it) parts.push(`Selecionado: ${esc(it.name)}`);
  $('status').innerHTML = parts.join('<span aria-hidden="true">·</span>');
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Vistas e abas ----------
function setView(v) {
  view = v; localStorage.setItem('design-interiores:view', v);
  $('stage').className = `stage m-${v}`;
  for (const b of $('viewMode').children) b.classList.toggle('on', b.dataset.view === v);
  requestAnimationFrame(() => { plan.resize(); v3.resize(); if (v !== '2d' && dirty3d) { v3.rebuild(); dirty3d = false; } v3.render(); });
}
for (const b of $('viewMode').children) b.onclick = () => setView(b.dataset.view);
function setTab(t) {
  for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.tab === t);
  $('tabItem').hidden = t !== 'item'; $('tabBudget').hidden = t !== 'budget';
}
for (const b of $('tabs').children) b.onclick = () => setTab(b.dataset.tab);
for (const b of document.querySelectorAll('[data-cam]')) b.onclick = () => v3.preset(b.dataset.cam);
$('chkWalls').onchange = () => { v3.wallMode = $('chkWalls').checked ? 'auto' : 'all'; v3.render(); };
$('chkSnap').onchange = () => { plan.snap = $('chkSnap').checked; };
$('btnFit').onclick = () => plan.fit();
$('btnUndo').onclick = doUndo; $('btnRedo').onclick = doRedo;
$('btnHelp').onclick = () => $('helpDlg').showModal();
$('projName').addEventListener('change', () => { project.name = $('projName').value.trim() || 'Projeto'; changed(true); });

// ---------- Arquivo ----------
// Dentro do claude.ai os arquivos passam pela capacidade "downloads"; fora dele, link comum.
const inClaude = !!(window.claude && typeof window.claude.use === 'function');
let dlApi = null;
if (inClaude) window.claude.use('downloads').then((d) => { dlApi = d; }).catch(() => {});
const dataURLBytes = (u) => { const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
async function download(name, data) {
  name = name.replace(/[\\/:*?"<>|]+/g, '-');
  if (dlApi) {
    try { await dlApi.save({ filename: name, data }); toast('Arquivo salvo'); }
    catch (err) { if (err?.code !== 'declined') toast(err?.code === 'host_unavailable' ? 'Este app não salva arquivos; abra no navegador' : 'Não foi possível salvar o arquivo'); }
    return;
  }
  if (inClaude) return toast('Salvar arquivos não está disponível aqui');
  const href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
  const a = el('a', { href, download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
}
const blobURL = (text, type) => new Blob([text], { type });
const pngBlob = (u) => new Blob([dataURLBytes(u)], { type: 'image/png' });
const slug = () => project.name.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'projeto';
const actions = {
  async new() {
    if (!(await ask('Começar um projeto novo?', 'O atual será substituído. Salve um arquivo antes se quiser guardá-lo, ou use Ctrl+Z para voltar.'))) return;
    undo.push(serialize(project));
    project = createProject(); project.name = 'Novo projeto';
    const r = project.rooms[0]; r.items = r.items.filter((i) => i.opening); r.extras = []; r.name = 'Sala';
    selectedId = null; snapshot = serialize(project); saveProject(project); renderAll(); plan.fit(); v3.preset('persp');
  },
  import() { $('fileInput').click(); },
  export() { download(`${slug()}.json`, blobURL(JSON.stringify(project, null, 2), 'application/json')); },
  png2d() { download(`${slug()}-${room().name}-planta.png`, pngBlob(plan.exportPNG())); },
  png3d() { if (view === '2d') setView('split'); requestAnimationFrame(() => download(`${slug()}-${room().name}-3d.png`, pngBlob(v3.exportPNG()))); },
  csv() { download(`${slug()}-orcamento.csv`, blobURL(budgetCSV(project), 'text/csv;charset=utf-8')); },
  print: printBudget,
};
$('btnFile').onclick = (e) => { e.stopPropagation(); $('fileMenu').hidden = !$('fileMenu').hidden; };
document.addEventListener('click', () => { $('fileMenu').hidden = true; });
for (const b of $('fileMenu').querySelectorAll('[data-act]')) b.onclick = () => { $('fileMenu').hidden = true; actions[b.dataset.act](); };
$('btnCsv').onclick = actions.csv; $('btnPrint').onclick = printBudget;
$('fileInput').onchange = async () => {
  const f = $('fileInput').files[0]; $('fileInput').value = '';
  if (!f) return;
  try {
    const p = deserialize(await f.text());
    undo.push(serialize(project));
    project = p; selectedId = null; snapshot = serialize(project); saveProject(project);
    renderAll(); plan.fit(); v3.preset('persp'); toast(`Projeto "${p.name}" aberto`);
  } catch (err) { toast(`Não foi possível abrir: ${err.message}`); }
};

function printBudget() {
  const b = projectBudget(project);
  const area = $('printArea'); area.replaceChildren();
  area.append(el('h1', { textContent: `${project.name} — orçamento` }));
  area.append(el('p', { textContent: `Total ${fmtBRL(b.total)} · Comprado ${fmtBRL(b.bought)} · Falta ${fmtBRL(b.pending)}${b.goal ? ` · Meta ${fmtBRL(b.goal)}` : ''}` }));
  area.append(el('img', { src: plan.exportPNG(), alt: 'Planta' }));
  for (const rb of b.rooms) {
    const t = el('table');
    t.append(el('tr', {}, el('th', { textContent: rb.room.name }), el('th', { textContent: 'Situação' }), el('th', { className: 'v', textContent: fmtBRL(rb.total) })));
    for (const l of rb.lines) t.append(el('tr', {}, el('td', { textContent: l.desc }), el('td', { textContent: STATUS[l.status] }), el('td', { className: 'v', textContent: fmtBRL(l.value) })));
    area.append(t);
  }
  try { window.print(); } catch { toast('Impressão indisponível aqui'); }
}
if (inClaude) { $('btnPrint').hidden = true; document.querySelector('[data-act=print]').hidden = true; }

// ---------- Teclado ----------
document.addEventListener('keydown', (e) => {
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); return; }
  if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); doRedo(); return; }
  if (mod && k === 'd') { e.preventDefault(); if (selected()) duplicateItem(selectedId); return; }
  if (mod) return;
  if (k === ' ') { plan.spaceDown = true; e.preventDefault(); return; }
  if (k === '?' || k === 'h') return $('helpDlg').showModal();
  if (k === 'f') return plan.fit();
  if (k === '1') return setView('2d');
  if (k === '2') return setView('split');
  if (k === '3') return setView('3d');
  const it = selected();
  if (!it) return;
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); return deleteSelected(); }
  if (k === 'escape') return app.select(null);
  if (k === 'r') return rotateSelected(e.shiftKey ? -90 : 90);
  if (k === 'q') return rotateSelected(-15);
  if (k === 'e') return rotateSelected(15);
  const step = e.shiftKey ? 0.1 : 0.01;
  const mv = { arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] }[k];
  if (mv) {
    e.preventDefault();
    it.x = Math.round((it.x + mv[0]) * 1000) / 1000; it.y = Math.round((it.y + mv[1]) * 1000) / 1000;
    if (it.opening) snapOpening(room(), it, it.x, it.y);
    changed(false);
    clearTimeout(keyCommit); keyCommit = setTimeout(() => changed(true), 400);
  }
});
let keyCommit = 0;
document.addEventListener('keyup', (e) => { if (e.key === ' ') plan.spaceDown = false; });

// ---------- Caixa de diálogo (substitui prompt/confirm) ----------
// Com valor inicial pede texto e devolve a string (ou null); sem ele, pede confirmação e devolve true/false.
function ask(title, msg, value) {
  const dlg = $('askDlg'), inp = $('askInput');
  $('askTitle').textContent = title; $('askMsg').textContent = msg || ''; $('askMsg').hidden = !msg;
  const text = value !== undefined;
  inp.hidden = !text; inp.value = text ? value : '';
  dlg.returnValue = '';
  dlg.showModal();
  if (text) { inp.focus(); inp.select(); }
  return new Promise((res) => {
    dlg.addEventListener('close', () => {
      const ok = dlg.returnValue === 'ok';
      res(text ? (ok ? inp.value : null) : ok);
    }, { once: true });
  });
}

// ---------- Aviso ----------
let toastT = 0;
function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = el('div', { className: 'toast', role: 'status' }); document.body.append(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
}

// ---------- Início ----------
renderCatalog();
setTab('item');
setView(view);
renderAll();
requestAnimationFrame(() => { plan.fit(); v3.preset('persp'); });
