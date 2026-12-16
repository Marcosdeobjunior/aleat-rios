// Interface da wishlist: liga o modelo ao DOM.
import {
  PRIORITIES, LIST_COLORS, LIST_EMOJIS, SORTS, createItem, updateItem, createList, validateItem,
  progress, addSaving, markBought, stats, filterSort, allTags, formatBRL, domainOf, parsePrice,
  serialize, deserialize, mergeState, encodeShare, decodeShare,
} from './model.js';
import { loadState, saveState, loadPrefs, savePrefs, download, initCloud, claudeUse } from './storage.js';
import { confetti, countTo, coins } from './fx.js';
import { layoutStars, layoutConstellation, labelText, hash01 } from './skyLayout.js';
import { renderSky, shootingStar } from './sky.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Estado ----------
let state = loadState();
let prefs = loadPrefs();
let shared = null; // { list, items } quando aberto por link
const view = { query: '', tag: '' };
const seen = new Set(); // ids já exibidos (não repetem a animação de entrada)
const lastP = new Map(); // último progresso mostrado de cada card (anima a barra)
let justBought = null;
let selectedId = null; // estrela aberta no painel
prefs.view = prefs.view === 'list' ? 'list' : 'sky';
const skyView = () => prefs.view === 'sky';

/**
 * Abre um link compartilhado com ids estáveis (posição na lista + nome), para as estrelas
 * ficarem no mesmo lugar a cada visita. decodeShare gera ids novos toda vez.
 */
function openShare(code) {
  const { list, items } = decodeShare(code);
  return {
    list,
    items: items.map((it, k) => ({ ...it, id: `share_${k}_${Math.floor(hash01(it.name, k) * 2 ** 32).toString(36)}` })),
  };
}

const shareMatch = location.hash.match(/^#share=([\w-]+)/);
if (shareMatch) {
  try {
    shared = openShare(shareMatch[1]);
  } catch {
    history.replaceState(null, '', location.pathname);
  }
}

const readonly = () => !!shared;
const lists = () => (shared ? [shared.list] : state.lists);
const activeList = () => (shared ? shared.list : state.lists.find((l) => l.id === state.activeListId) || state.lists[0]);
const listItems = (id = activeList().id) => (shared ? shared.items : state.items.filter((i) => i.listId === id));

function commit() {
  if (!readonly()) saveState(state);
  render();
}

// ---------- Visual ----------
function hashHue(str) {
  let h = 0;
  for (const c of str) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return h % 360;
}

function placeholder(item) {
  const h = hashHue(item.name || '?');
  const glyph = [...(item.name || '?').trim()][0]?.toUpperCase() || '?';
  return `<div class="ph" style="--h1:hsl(${h} 80% 62%);--h2:hsl(${(h + 50) % 360} 70% 48%)"><span class="ph-glyph">${esc(glyph)}</span></div>`;
}

const ICONS = {
  piggy: '<svg viewBox="0 0 24 24"><path d="M19 10c.6-1.4 1.8-2 3-2-1 1.2-1 2-1 3v.5A6 6 0 0 1 17 17v2h-3v-1.5h-4V19H7v-2.3A6.5 6.5 0 0 1 4 11c0-3.3 3-6 7.5-6 3.7 0 6.5 2 7.5 5Z"/><circle cx="15.5" cy="10" r=".6" fill="currentColor"/><path d="M9.5 5.2C9.5 4 10.5 3 12 3"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4Zm9-13 4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  link: '<svg viewBox="0 0 24 24"><path d="M14 4h6v6m0-6-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
};

function cardHTML(item, { index = 0, enter = false, accent } = {}) {
  const p = progress(item);
  const shown = lastP.has(item.id) ? lastP.get(item.id) : 0;
  const bought = item.status === 'bought';
  const domain = domainOf(item.url);
  const prio = PRIORITIES.find((x) => x.value === item.priority);
  const remaining = Math.max(0, item.price - item.saved);
  const classes = ['card', bought && 'bought', enter && 'enter', justBought === item.id && 'just'].filter(Boolean).join(' ');
  return `
  <article class="${classes}" data-id="${esc(item.id)}" style="--i:${index};--accent:${accent || activeList().color}">
    <div class="card-media">
      ${item.image ? `<img src="${esc(item.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback>` : ''}
      ${item.image ? '' : placeholder(item)}
      <span class="prio prio-${item.priority}" title="${esc(prio?.label)}">${[1, 2, 3].map((n) => `<i class="${n <= item.priority ? 'on' : ''}">♥</i>`).join('')}</span>
      ${bought ? '<span class="stamp">Conquistado</span>' : ''}
    </div>
    <div class="card-body">
      <h3 class="card-title">${esc(item.name || 'Sem nome')}</h3>
      <div class="card-meta">
        ${item.price ? `<span class="price">${formatBRL(item.price)}</span>` : '<span class="price none">Sem preço</span>'}
        ${domain ? `<a class="store" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer" title="Abrir na loja">${ICONS.link}<span>${esc(domain)}</span></a>` : ''}
      </div>
      ${item.price && !readonly() ? `
      <div class="progress">
        <div class="bar ${p >= 1 ? 'full' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}"><span style="--p:${shown * 100}%" data-p="${p * 100}%"></span></div>
        <div class="progress-text">
          ${bought ? '<span class="ready">✓ Já é seu!</span>' : p >= 1 ? '<span class="ready">🎉 Dinheiro completo!</span>' : `<span><b>${formatBRL(item.saved)}</b> guardado</span>`}
          <span>${bought || p >= 1 ? '' : `faltam ${formatBRL(remaining)}`}</span>
        </div>
      </div>` : ''}
      ${item.note ? `<p class="note">${esc(item.note)}</p>` : ''}
      ${item.tags.length ? `<div class="tags">${item.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="card-actions">
      ${bought ? '' : `<button class="act act-main" data-action="save" title="Guardar dinheiro">${ICONS.piggy}<span>Guardar</span></button>`}
      <button class="act act-done" data-action="toggle" title="${bought ? 'Voltar para desejos' : 'Marcar como conquistado'}" aria-label="${bought ? 'Voltar para desejos' : 'Marcar como conquistado'}">${ICONS.check}${bought ? '<span>Conquistado</span>' : ''}</button>
      <button class="act" data-action="edit" title="Editar" aria-label="Editar">${ICONS.edit}</button>
      <button class="act act-del" data-action="delete" title="Excluir" aria-label="Excluir">${ICONS.trash}</button>
    </div>
  </article>`;
}

// ---------- Render ----------
function renderLists() {
  const active = activeList();
  $('#lists').innerHTML = lists().map((l) => {
    const n = (shared ? shared.items : state.items.filter((i) => i.listId === l.id)).filter((i) => i.status !== 'bought').length;
    return `<button class="chip" role="tab" data-list="${esc(l.id)}" aria-selected="${l.id === active.id}" style="--c:${l.color}"><span>${esc(l.emoji)}</span>${esc(l.name)}<span class="count">${n}</span></button>`;
  }).join('');
  document.documentElement.style.setProperty('--list', active.color);
  const h1 = $('#hero-name');
  if (h1.textContent !== active.name) {
    h1.textContent = active.name;
    h1.classList.remove('swap');
    void h1.offsetWidth;
    h1.classList.add('swap');
  }
  $('#hero-emoji').textContent = active.emoji;
  document.title = `${active.name} · Desejário`;
}

function renderStats(items) {
  const s = stats(items);
  countTo($('#st-total'), s.total, formatBRL);
  countTo($('#st-saved'), s.saved, formatBRL);
  countTo($('#st-remaining'), s.remaining, formatBRL);
  countTo($('#st-bought'), s.bought, (n) => String(Math.round(n)));
  countTo($('#st-pct'), s.ratio * 100, (n) => `${Math.round(n)}%`);
  $('#st-wanted').textContent = `${s.wanted} ${s.wanted === 1 ? 'desejo' : 'desejos'}`;
  $('#st-spent').textContent = s.bought ? `${formatBRL(s.spent)} realizados` : 'ainda nenhum';
  $('#ring-fg').style.strokeDashoffset = String(314.16 * (1 - s.ratio));
  $('#stats').classList.toggle('hide-money', readonly());
}

function renderTags(items) {
  const tags = allTags(items);
  if (view.tag && !tags.includes(view.tag)) view.tag = '';
  $('#tags').innerHTML = tags.length > 0
    ? tags.map((t) => `<button class="tag-btn" data-tag="${esc(t)}" aria-pressed="${view.tag === t}">#${esc(t)}</button>`).join('')
    : '';
}

function renderGrid(visible) {
  const grid = $('#grid');

  // FLIP: guarda onde cada card estava para animar a mudança de posição.
  const before = new Map($$('.card', grid).map((el) => [el.dataset.id, el.getBoundingClientRect()]));

  let k = 0;
  grid.innerHTML = visible.map((it) => {
    const enter = !seen.has(it.id);
    return cardHTML(it, { index: enter ? k++ : 0, enter });
  }).join('');
  visible.forEach((it) => seen.add(it.id));

  for (const el of $$('.card', grid)) {
    const old = before.get(el.dataset.id);
    if (!old) continue;
    const now = el.getBoundingClientRect();
    const dx = old.left - now.left, dy = old.top - now.top;
    if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.22,1,.36,1)' });
  }

  // Barras: começam no valor anterior e deslizam até o novo.
  requestAnimationFrame(() => {
    for (const bar of $$('.bar span', grid)) bar.style.setProperty('--p', bar.dataset.p);
  });
  visible.forEach((it) => lastP.set(it.id, progress(it)));

  for (const img of $$('img[data-fallback]', grid)) {
    img.addEventListener('error', () => {
      const it = visible.find((x) => x.id === img.closest('.card').dataset.id);
      img.outerHTML = placeholder(it);
    }, { once: true });
  }
}

// Na lista compartilhada não vão as economias: sem o "% guardado", que sairia sempre 0%.
const ariaFor = (it) => `${it.name || 'Sem nome'}, ${it.price ? formatBRL(it.price) : 'sem preço'}${readonly() ? '' : `, ${Math.round(progress(it) * 100)}% guardado`}${it.status === 'bought' ? ', conquistado' : ''}`;

function renderSkyView(items, visible) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const decorate = (s) => ({ ...s, text: labelText(byId.get(s.id).name || 'Sem nome'), aria: ariaFor(byId.get(s.id)) });
  const shown = new Set(visible.map((i) => i.id));
  renderSky($('#sky'), {
    stars: layoutStars(items).map(decorate),
    constellation: layoutConstellation(items).map(decorate),
    dimmedIds: new Set(items.filter((i) => !shown.has(i.id)).map((i) => i.id)),
    selectedId,
  });
}

function renderEmpty(items, visible) {
  const empty = $('#empty');
  // No céu, o aviso fica por cima das estrelas; na lista, abaixo dos filtros.
  if (skyView()) { if (empty.parentElement !== $('#sky-wrap')) $('#sky-wrap').append(empty); }
  else if (empty.previousElementSibling !== $('#grid')) $('#grid').after(empty);

  const filtering = !!(view.query || view.tag || prefs.status !== 'all');
  const allBought = items.length > 0 && items.every((i) => i.status === 'bought');
  let mode = null;
  if (!items.length) mode = 'new';
  else if (!visible.length) mode = 'filter';
  else if (skyView() && allBought && !filtering) mode = 'done';
  empty.hidden = !mode;
  if (!mode) return;
  const texts = {
    new: ['Nada por aqui ainda', 'Adicione o primeiro desejo desta lista e comece a encher o cofrinho.'],
    filter: ['Nenhum desejo encontrado', 'Tente outra busca ou limpe os filtros.'],
    done: ['Todos os desejos foram realizados', 'A constelação está completa. Que tal fazer um novo desejo?'],
  };
  $('#empty-title').textContent = texts[mode][0];
  $('#empty-text').textContent = texts[mode][1];
  $('[data-action="new-item"]', empty).hidden = mode === 'filter';
}

function renderPanel(visible) {
  const panel = $('#wish-panel');
  const item = skyView() && selectedId ? visible.find((i) => i.id === selectedId) : null;
  if (!item) {
    selectedId = null;
    panel.hidden = true;
    $('#panel-body').innerHTML = '';
    return;
  }
  const body = $('#panel-body');
  body.innerHTML = cardHTML(item);
  panel.hidden = false;
  requestAnimationFrame(() => {
    for (const bar of $$('.bar span', body)) bar.style.setProperty('--p', bar.dataset.p);
  });
  lastP.set(item.id, progress(item));
  const img = $('img[data-fallback]', body);
  img?.addEventListener('error', () => { img.outerHTML = placeholder(item); }, { once: true });
}

/** Céu ou lista, conforme a vista escolhida, com os mesmos filtros. */
function renderView(items = listItems()) {
  const visible = filterSort(items, { query: view.query, status: prefs.status, sort: prefs.sort, tag: view.tag });
  const sky = skyView();
  document.body.dataset.view = prefs.view;
  $('#sky-wrap').hidden = !sky;
  $('#grid').hidden = sky;
  if (sky) {
    $('#grid').innerHTML = '';
    renderSkyView(items, visible);
  } else renderGrid(visible);
  renderEmpty(items, visible);
  renderPanel(visible);
  justBought = null;
}

function renderControls() {
  $$('#status button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.status === prefs.status)));
  $$('#view button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === prefs.view)));
  moveSegPill();
  $('#sort').value = prefs.sort;
}

function moveSegPill() {
  for (const group of $$('.segmented')) {
    const btn = $('button[aria-checked="true"]', group);
    const pill = $('.seg-pill', group);
    if (!btn || !pill) continue;
    pill.style.width = `${btn.offsetWidth}px`;
    pill.style.transform = `translateX(${btn.offsetLeft}px)`;
  }
}

function render() {
  document.body.classList.toggle('readonly', readonly());
  $('#share-banner').hidden = !readonly();
  const items = listItems();
  renderLists();
  renderStats(items);
  renderTags(items);
  renderControls();
  renderView(items);
}

// ---------- Toasts ----------
function toast(msg, { action, onAction, ms = 4200 } = {}) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  const close = () => { el.classList.add('out'); el.addEventListener('animationend', () => el.remove(), { once: true }); };
  if (action) $('button', el).addEventListener('click', () => { onAction?.(); close(); });
  $('#toasts').append(el);
  setTimeout(close, ms);
}

// ---------- Modais ----------
function openDialog(dlg) {
  dlg.classList.remove('closing');
  dlg.showModal();
}
function closeDialog(dlg) {
  if (!dlg.open) return;
  dlg.classList.add('closing');
  dlg.addEventListener('animationend', () => { dlg.classList.remove('closing'); dlg.close(); }, { once: true });
}
for (const dlg of $$('dialog')) {
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(dlg); });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) closeDialog(dlg);
  });
}

/** Confirmação dentro da página (o confirm() do navegador não funciona em todo lugar). */
function ask(title, text, buttons) {
  const dlg = $('#dlg-ask');
  $('#dlg-ask-title').textContent = title;
  $('#ask-text').textContent = text;
  $('#ask-buttons').innerHTML = buttons
    .map((b, i) => `<button type="button" class="btn ${b.cls || 'btn-ghost'}" data-i="${i}">${esc(b.label)}</button>`).join('');
  openDialog(dlg);
  return new Promise((resolve) => {
    const done = (v) => { dlg.removeEventListener('close', onClose); resolve(v); };
    const onClose = () => done(null);
    dlg.addEventListener('close', onClose);
    $('#ask-buttons').onclick = (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      done(buttons[b.dataset.i].value);
      closeDialog(dlg);
    };
  });
}

// --- Desejo ---
const formItem = $('#form-item');
let editingId = null;

function itemFormData() {
  const fd = new FormData(formItem);
  return Object.fromEntries(fd.entries());
}

function updatePreview() {
  const data = itemFormData();
  const item = createItem({ ...data, url: data.url, image: data.image, saved: data.saved || 0 });
  const list = state.lists.find((l) => l.id === data.listId) || activeList();
  $('#preview').innerHTML = cardHTML({ ...item, id: '__preview', name: item.name || 'Seu desejo aparece aqui' }, { accent: list.color });
  const bar = $('#preview .bar span');
  if (bar) bar.style.setProperty('--p', bar.dataset.p);
  const hint = $('#img-hint');
  hint.hidden = true;
  const img = $('#preview img');
  if (img) img.addEventListener('error', () => { img.outerHTML = placeholder(item); hint.hidden = false; }, { once: true });
}

// --- Foto do desejo: arquivo, Ctrl+V ou arrastar ---
async function shrinkImage(file, max) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}

async function usePhoto(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const status = $('#photo-status');
  status.textContent = 'Preparando foto…';
  try {
    const assets = await claudeUse('assets');
    let value;
    if (assets) {
      // Artefato: a foto fica guardada junto com a página.
      const canvas = await shrinkImage(file, 1000);
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
      status.textContent = 'Enviando…';
      const res = await assets.upload(blob, { type: 'image/jpeg' });
      value = `/_blob/${res.id}`;
    } else {
      // Fora do Claude: guarda uma versão pequena dentro dos próprios dados.
      value = (await shrinkImage(file, 520)).toDataURL('image/jpeg', 0.82);
    }
    formItem.image.value = value;
    status.textContent = 'Foto adicionada ✓';
    updatePreview();
  } catch (err) {
    console.warn(err);
    status.textContent = `Não deu para usar essa foto${err?.message ? ` (${err.message})` : ''}.`;
  }
}

$('#btn-photo').addEventListener('click', () => $('#file-photo').click());
$('#file-photo').addEventListener('change', (e) => {
  usePhoto(e.target.files[0]);
  e.target.value = '';
});
formItem.addEventListener('paste', (e) => {
  const file = [...(e.clipboardData?.items || [])].find((i) => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
  if (!file) return;
  e.preventDefault();
  usePhoto(file);
});
const previewBox = $('.preview');
previewBox.addEventListener('dragover', (e) => { e.preventDefault(); previewBox.classList.add('dragging'); });
previewBox.addEventListener('dragleave', () => previewBox.classList.remove('dragging'));
previewBox.addEventListener('drop', (e) => {
  e.preventDefault();
  previewBox.classList.remove('dragging');
  usePhoto(e.dataTransfer.files[0]);
});

function openItem(id = null) {
  editingId = id;
  const it = id ? state.items.find((x) => x.id === id) : null;
  formItem.reset();
  $$('.field', formItem).forEach((f) => f.classList.remove('invalid'));
  $$('.err', formItem).forEach((e) => (e.textContent = ''));
  $('#dlg-item-title').textContent = it ? 'Editar desejo' : 'Novo desejo';
  $('#photo-status').textContent = 'ou cole uma imagem aqui com Ctrl+V';
  $('#btn-save-item').textContent = it ? 'Salvar alterações' : 'Adicionar desejo';
  formItem.listId.innerHTML = state.lists.map((l) => `<option value="${esc(l.id)}">${esc(l.emoji)} ${esc(l.name)}</option>`).join('');
  formItem.listId.value = it?.listId || activeList().id;
  if (it) {
    formItem.name.value = it.name;
    formItem.price.value = it.price ? String(it.price).replace('.', ',') : '';
    formItem.saved.value = it.saved ? String(it.saved).replace('.', ',') : '';
    formItem.url.value = it.url;
    formItem.image.value = it.image;
    formItem.tags.value = it.tags.join(', ');
    formItem.note.value = it.note;
    formItem.querySelector(`[name="priority"][value="${it.priority}"]`).checked = true;
  }
  updatePreview();
  openDialog($('#dlg-item'));
  setTimeout(() => formItem.name.focus(), 50);
}

formItem.addEventListener('input', updatePreview);
formItem.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = itemFormData();
  const errors = validateItem(data);
  $$('.err', formItem).forEach((el) => {
    el.textContent = errors[el.dataset.err] || '';
    el.closest('.field').classList.toggle('invalid', !!errors[el.dataset.err]);
  });
  if (Object.keys(errors).length) {
    formItem.querySelector('.invalid input')?.focus();
    return;
  }
  if (editingId) {
    state.items = state.items.map((i) => (i.id === editingId ? updateItem(i, data) : i));
    toast('Desejo atualizado ✨');
  } else {
    const item = createItem(data);
    state.items.push(item);
    toast(`“${item.name}” entrou na lista ✨`);
  }
  if (data.listId !== state.activeListId) state.activeListId = data.listId;
  closeDialog($('#dlg-item'));
  commit();
});

// --- Lista ---
const formList = $('#form-list');
let editingList = null;

$('#emoji-pick').innerHTML = LIST_EMOJIS.map((e) => `<label><input type="radio" name="emoji" value="${e}"><span>${e}</span></label>`).join('');
$('#color-pick').innerHTML = LIST_COLORS.map((c) => `<label title="${c}"><input type="radio" name="color" value="${c}"><span style="--c:${c}"></span></label>`).join('');

function openList(id = null) {
  editingList = id;
  const l = id ? state.lists.find((x) => x.id === id) : null;
  formList.reset();
  $('#dlg-list-title').textContent = l ? 'Editar lista' : 'Nova lista';
  formList.name.value = l?.name || '';
  const emoji = l?.emoji || LIST_EMOJIS[(state.lists.length + 1) % LIST_EMOJIS.length];
  const color = l?.color || LIST_COLORS[state.lists.length % LIST_COLORS.length];
  formList.querySelector(`[name="emoji"][value="${emoji}"]`).checked = true;
  formList.querySelector(`[name="color"][value="${color}"]`).checked = true;
  $('#btn-del-list').hidden = !l || state.lists.length < 2;
  openDialog($('#dlg-list'));
  setTimeout(() => formList.name.focus(), 50);
}

formList.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(formList).entries());
  if (!data.name.trim()) { formList.name.focus(); return; }
  if (editingList) {
    state.lists = state.lists.map((l) => (l.id === editingList ? createList({ ...l, ...data, id: l.id, createdAt: l.createdAt }) : l));
  } else {
    const l = createList(data);
    state.lists.push(l);
    state.activeListId = l.id;
    view.tag = '';
  }
  closeDialog($('#dlg-list'));
  commit();
});

$('#btn-del-list').addEventListener('click', async () => {
  const l = state.lists.find((x) => x.id === editingList);
  const its = state.items.filter((i) => i.listId === l.id);
  if (its.length) {
    const ok = await ask('Excluir lista?', `“${l.name}” tem ${its.length} ${its.length === 1 ? 'desejo' : 'desejos'}, que também serão excluídos.`, [
      { label: 'Cancelar', value: false },
      { label: 'Excluir', value: true, cls: 'btn-danger' },
    ]);
    if (!ok) return;
  }
  const snapshot = structuredClone(state);
  state.lists = state.lists.filter((x) => x.id !== l.id);
  state.items = state.items.filter((i) => i.listId !== l.id);
  state.activeListId = state.lists[0].id;
  closeDialog($('#dlg-list'));
  commit();
  toast(`Lista “${l.name}” excluída`, { action: 'Desfazer', onAction: () => { state = snapshot; commit(); } });
});

// --- Cofrinho ---
const formSave = $('#form-save');
let savingId = null;
let savingOrigin = null;

function refreshSaveDialog() {
  const it = state.items.find((x) => x.id === savingId);
  $('#save-for').textContent = it.name;
  $('#save-bar').style.width = `${progress(it) * 100}%`;
  const rem = Math.max(0, it.price - it.saved);
  $('#save-status').textContent = it.price
    ? `${formatBRL(it.saved)} de ${formatBRL(it.price)} · ${rem ? `faltam ${formatBRL(rem)}` : 'completo! 🎉'}`
    : `${formatBRL(it.saved)} guardado (sem preço definido)`;
  const quick = [10, 50, 100];
  if (rem && !quick.includes(rem)) quick.push(rem);
  $('#quick-amounts').innerHTML = quick.map((v) => `<button type="button" data-amount="${v}">${v === rem ? `Tudo que falta (${formatBRL(v)})` : `+ ${formatBRL(v)}`}</button>`).join('');
}

function openSave(id, origin) {
  savingId = id;
  savingOrigin = origin;
  formSave.reset();
  refreshSaveDialog();
  openDialog($('#dlg-save'));
  setTimeout(() => formSave.amount.focus(), 50);
}

function applySaving(sign) {
  const v = parsePrice(formSave.amount.value);
  if (!v) { formSave.amount.focus(); formSave.amount.closest('.field').classList.add('invalid'); return; }
  formSave.amount.closest('.field').classList.remove('invalid');
  const before = state.items.find((x) => x.id === savingId);
  const after = addSaving(before, sign * v);
  state.items = state.items.map((i) => (i.id === savingId ? after : i));
  closeDialog($('#dlg-save'));
  commit();
  if (sign > 0) {
    const r = savingOrigin?.getBoundingClientRect?.();
    const cardEl = $$(`.card[data-id="${CSS.escape(savingId)}"] .act-main`).find((c) => c.getClientRects().length);
    const rr = cardEl?.getBoundingClientRect() || r;
    if (rr) coins(rr.left + rr.width / 2, rr.top);
    if (progress(before) < 1 && progress(after) >= 1) {
      confetti(innerWidth / 2, innerHeight / 3, 120);
      toast(`O dinheiro do “${after.name}” está completo! 🎉`);
    } else toast(`${formatBRL(v)} guardado 🐷`);
  } else toast(`${formatBRL(v)} retirado do cofrinho`);
}

formSave.addEventListener('submit', (e) => { e.preventDefault(); applySaving(1); });
$('#btn-withdraw').addEventListener('click', () => applySaving(-1));
$('#quick-amounts').addEventListener('click', (e) => {
  const b = e.target.closest('[data-amount]');
  if (!b) return;
  formSave.amount.value = String(b.dataset.amount).replace('.', ',');
  applySaving(1);
});

// ---------- Ações nos cards ----------
function removeItem(id) {
  const idx = state.items.findIndex((i) => i.id === id);
  const it = state.items[idx];
  const el = $$(`.card[data-id="${CSS.escape(id)}"]`).find((c) => c.getClientRects().length);
  const finish = () => {
    state.items = state.items.filter((i) => i.id !== id);
    commit();
    toast(`“${it.name}” removido`, {
      action: 'Desfazer',
      onAction: () => { state.items.splice(idx, 0, it); seen.delete(id); commit(); },
    });
  };
  if (el) {
    el.classList.add('leaving');
    el.addEventListener('animationend', finish, { once: true });
  } else finish();
}

let flying = false;

/** Ponto do viewBox do céu → coordenadas da tela. */
function skyToScreen(p) {
  const svg = $('#sky');
  const pt = svg.createSVGPoint();
  pt.x = p.x;
  pt.y = p.y;
  const m = pt.matrixTransform(svg.getScreenCTM());
  return { x: m.x, y: m.y };
}

function toggleBought(id, btn) {
  if (flying) return;
  const it = state.items.find((i) => i.id === id);
  const now = it.status !== 'bought';
  const fromEl = now && skyView() ? $(`#sky .star[data-id="${CSS.escape(id)}"]`) : null;
  const from = fromEl && { x: +fromEl.dataset.x, y: +fromEl.dataset.y };
  const r = btn.getBoundingClientRect();
  const btnPt = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  state.items = state.items.map((i) => (i.id === id ? markBought(i, now) : i));
  if (now) {
    justBought = id;
    toast(`Conquistado: “${it.name}” 🏆`, { action: 'Desfazer', onAction: () => toggleBought(id, btn) });
  }
  if (from) {
    // O painel fecha para não tampar o voo; o estado já é salvo e desenhado antes da estrela cadente.
    selectedId = null;
  }
  commit();
  if (!now) return;
  const cel = from && $(`#sky .cstar[data-id="${CSS.escape(id)}"]`);
  if (!cel) {
    if (!from) confetti(btnPt.x, btnPt.y);
    return;
  }
  const dest = { x: +cel.dataset.x, y: +cel.dataset.y };
  flying = true;
  cel.style.visibility = 'hidden'; // aparece quando a estrela cadente pousa
  shootingStar($('#sky'), from, dest).then(() => {
    flying = false;
    const el = $(`#sky .cstar[data-id="${CSS.escape(id)}"]`);
    if (el) el.style.visibility = '';
    confetti(...Object.values(skyToScreen(dest)));
  });
}

function onCardAction(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn || readonly()) return;
  const id = btn.closest('.card')?.dataset.id;
  if (!id) return;
  const actions = {
    save: () => openSave(id, btn),
    toggle: () => toggleBought(id, btn),
    edit: () => openItem(id),
    delete: () => removeItem(id),
  };
  actions[btn.dataset.action]?.();
}
$('#grid').addEventListener('click', onCardAction);
$('#panel-body').addEventListener('click', onCardAction);

// ---------- Céu e painel ----------
function openPanel(id) {
  selectedId = id;
  renderView();
  if (selectedId) $('#wish-panel [data-panel-close]').focus({ preventScroll: true });
}

function closePanel({ restoreFocus = true } = {}) {
  const id = selectedId;
  if (!id) return;
  selectedId = null;
  renderView();
  if (restoreFocus) $(`#sky [data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

$('#sky').addEventListener('star:select', (e) => {
  if (e.detail.id === selectedId) closePanel();
  else openPanel(e.detail.id);
});
$('#sky').addEventListener('sky:blank', () => closePanel({ restoreFocus: false }));
$('#wish-panel [data-panel-close]').addEventListener('click', () => closePanel());
$('#view').addEventListener('click', (e) => {
  const b = e.target.closest('[data-view]');
  if (!b || b.dataset.view === prefs.view) return;
  prefs.view = b.dataset.view;
  selectedId = null;
  savePrefs(prefs);
  render();
});

// Inclinação 3D e brilho que segue o mouse.
const canHover = window.matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches;
if (canHover) {
  $('#grid').addEventListener('pointermove', (e) => {
    const card = e.target.closest('.card');
    if (!card) return;
    const r = card.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    card.style.setProperty('--ry', `${(x - .5) * 8}deg`);
    card.style.setProperty('--rx', `${(.5 - y) * 8}deg`);
    card.style.setProperty('--mx', `${x * 100}%`);
    card.style.setProperty('--my', `${y * 100}%`);
  });
  $('#grid').addEventListener('pointerout', (e) => {
    const card = e.target.closest('.card');
    if (card && !card.contains(e.relatedTarget)) {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    }
  });
}

// ---------- Controles ----------
$('#sort').innerHTML = Object.entries(SORTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
$('#sort').addEventListener('change', (e) => { prefs.sort = e.target.value; savePrefs(prefs); render(); });
$('#status').addEventListener('click', (e) => {
  const b = e.target.closest('[data-status]');
  if (!b) return;
  prefs.status = b.dataset.status;
  savePrefs(prefs);
  render();
});
let qTimer;
$('#q').addEventListener('input', (e) => {
  clearTimeout(qTimer);
  qTimer = setTimeout(() => { view.query = e.target.value; renderView(); }, 120);
});
$('#tags').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tag]');
  if (!b) return;
  view.tag = view.tag === b.dataset.tag ? '' : b.dataset.tag;
  render();
});
$('#lists').addEventListener('click', (e) => {
  const b = e.target.closest('[data-list]');
  if (!b || readonly() || b.dataset.list === state.activeListId) return;
  state.activeListId = b.dataset.list;
  view.tag = '';
  commit();
});
$('#lists').addEventListener('dblclick', (e) => {
  const b = e.target.closest('[data-list]');
  if (b && !readonly()) openList(b.dataset.list);
});
$('#btn-new-list').addEventListener('click', () => openList());
$('#btn-edit-list').addEventListener('click', () => openList(activeList().id));
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action="new-item"]') && !readonly()) openItem();
});

// Backup
$('#btn-export').addEventListener('click', async () => {
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  try {
    await download(`desejario-${stamp}.json`, serialize(state));
    toast('Backup baixado 💾');
  } catch (err) {
    if (err?.code === 'declined') return;
    toast('Não foi possível baixar aqui. Use Compartilhar para copiar a lista.');
  }
});

const formImport = $('#form-import');
$('#btn-import').addEventListener('click', () => {
  formImport.reset();
  $('[data-err="text"]').textContent = '';
  openDialog($('#dlg-import'));
});
$('#btn-pick-file').addEventListener('click', () => $('#file-import').click());
$('#file-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) importText(await file.text());
});
formImport.addEventListener('submit', (e) => {
  e.preventDefault();
  importText(formImport.text.value);
});

async function importText(text) {
  const t = text.trim();
  const errEl = $('[data-err="text"]');
  errEl.textContent = '';
  // Link ou código de lista compartilhada: abre a lista em modo de visualização.
  const code = t.match(/#share=([\w-]+)/)?.[1] || (/^[\w-]{16,}$/.test(t) ? t : null);
  if (code) {
    try {
      shared = openShare(code);
      closeDialog($('#dlg-import'));
      seen.clear();
      render();
      scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      errEl.textContent = 'Esse link ou código não é de uma lista válida.';
    }
    return;
  }
  let incoming;
  try {
    incoming = deserialize(t);
  } catch (err) {
    errEl.textContent = err instanceof SyntaxError ? 'Isso não parece um backup nem um link de lista.' : err.message;
    return;
  }
  closeDialog($('#dlg-import'));
  const mode = await ask('Importar backup', `O arquivo tem ${incoming.lists.length} ${incoming.lists.length === 1 ? 'lista' : 'listas'} e ${incoming.items.length} ${incoming.items.length === 1 ? 'desejo' : 'desejos'}.`, [
    { label: 'Cancelar', value: null },
    { label: 'Juntar às minhas', value: 'merge' },
    { label: 'Substituir tudo', value: 'replace', cls: 'btn-primary' },
  ]);
  if (!mode) return;
  const snapshot = structuredClone(state);
  state = mode === 'replace' ? incoming : mergeState(state, incoming);
  commit();
  toast('Importado com sucesso', { action: 'Desfazer', onAction: () => { state = snapshot; commit(); } });
}

// Compartilhar
$('#btn-share').addEventListener('click', () => {
  const code = encodeShare(activeList(), listItems());
  const url = `${location.origin}${location.pathname}#share=${code}`;
  $('#share-url').value = url;
  openDialog($('#dlg-share'));
  setTimeout(() => $('#share-url').select(), 60);
});
$('#btn-copy').addEventListener('click', async () => {
  const input = $('#share-url');
  try {
    await navigator.clipboard.writeText(input.value);
  } catch {
    input.select();
    document.execCommand('copy');
  }
  $('#btn-copy').textContent = 'Copiado! ✓';
  setTimeout(() => ($('#btn-copy').textContent = 'Copiar'), 1600);
});
$('#btn-save-shared').addEventListener('click', () => {
  const { list, items } = shared;
  state = mergeState(state, { lists: [list], items });
  shared = null;
  if (location.hash) history.replaceState(null, '', location.pathname);
  commit();
  confetti(innerWidth / 2, innerHeight / 3, 90);
  toast(`“${list.name}” salva nas suas listas`);
});
function leaveShared(e) {
  e.preventDefault();
  if (!shared) return;
  shared = null;
  if (location.hash) history.replaceState(null, '', location.pathname);
  seen.clear();
  render();
}
$('#btn-leave-shared').addEventListener('click', leaveShared);
$('.brand').addEventListener('click', leaveShared);
addEventListener('hashchange', () => { if (/^#share=/.test(location.hash)) location.reload(); });

// Atalhos
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
  if (e.key === '/' && !typing) { e.preventDefault(); $('#q').focus(); }
  else if ((e.key === 'n' || e.key === 'N') && !typing && !readonly()) { e.preventDefault(); openItem(); }
  else if (e.key === 'Escape' && document.activeElement === $('#q')) { $('#q').value = ''; view.query = ''; $('#q').blur(); renderView(); }
  else if (e.key === 'Escape' && selectedId) closePanel();
});
// O tamanho dos nomes e das estrelas no céu depende da largura da tela.
// Só a largura muda a escala: no celular, a barra de endereço que aparece e some mexe só na altura
// e não deve redesenhar o céu (perderia o foco e reiniciaria o cintilar).
let resizeTimer;
let lastWidth = innerWidth;
addEventListener('resize', () => {
  moveSegPill();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (innerWidth === lastWidth) return;
    lastWidth = innerWidth;
    if (skyView()) renderView();
  }, 150);
});
// Outra aba alterou os dados.
addEventListener('storage', (e) => {
  if (e.key === 'desejario:v1' && !readonly()) { state = loadState(); render(); }
});

document.documentElement.dataset.theme = 'dark'; // o céu é sempre noturno
render();
// Como artefato do Claude: carrega e passa a salvar os dados na conta da pessoa.
initCloud((remote) => {
  if (serialize(remote) === serialize(state)) return;
  state = remote;
  saveState(state);
  if (!readonly()) render();
});
document.fonts?.ready.then(moveSegPill);
