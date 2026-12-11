// Núcleo da wishlist: dados, regras e cálculos. Sem DOM, para poder testar no Node.

export const VERSION = 1;

export const PRIORITIES = [
  { value: 1, label: 'Seria legal' },
  { value: 2, label: 'Quero muito' },
  { value: 3, label: 'Preciso!' },
];

// Paleta do Acervo; as cores antigas continuam valendo e são convertidas na leitura.
export const LIST_COLORS = ['#e8573c', '#c8962e', '#3f9a6c', '#2f45d6', '#7c86f0', '#c94a6e'];
const LEGACY_COLORS = ['#ff7a8a', '#ffb547', '#7ee0b5', '#6cc6ff', '#a98bff', '#ff8bd8'];
export const LIST_EMOJIS = ['✨', '🎁', '🏠', '💻', '✈️', '📚', '🎮', '👟', '🎧', '🌱', '🍳', '📷'];

export const SORTS = {
  recent: 'Mais recentes',
  priority: 'Prioridade',
  priceAsc: 'Menor preço',
  priceDesc: 'Maior preço',
  progress: 'Mais perto de conseguir',
  name: 'Nome (A–Z)',
};

let seq = 0;
export function uid(prefix = 'id') {
  seq = (seq + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const round2 = (n) => Math.round(n * 100) / 100;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** Lê preços digitados no formato brasileiro ou internacional: "R$ 1.299,90", "1299.9", "1.299". */
export function parsePrice(input) {
  if (typeof input === 'number') return Number.isFinite(input) && input >= 0 ? round2(input) : null;
  if (typeof input !== 'string') return null;
  let s = input.replace(/[^\d.,-]/g, '');
  if (!s || s.includes('-')) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // O separador que aparece por último é o decimal.
    const dec = lastComma > lastDot ? ',' : '.';
    const thou = dec === ',' ? '.' : ',';
    s = s.split(thou).join('').replace(dec, '.');
  } else if (lastComma > -1) {
    const parts = s.split(',');
    // "1,299" com 3 dígitos depois e só uma vírgula: ambíguo; no Brasil vírgula é decimal.
    s = parts.length > 2 ? parts.join('') : s.replace(',', '.');
  } else if (lastDot > -1) {
    const parts = s.split('.');
    // "1.299" (3 dígitos após o ponto) ou "1.299.000" é milhar no padrão brasileiro.
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) s = parts.join('');
  }
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? round2(n) : null;
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function formatBRL(n) {
  return BRL.format(Number.isFinite(n) ? n : 0).replace(/ /g, ' ');
}

export function domainOf(url) {
  if (!url) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeUrl(url) {
  const t = (url || '').trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[a-z]+:/i.test(t)) return ''; // bloqueia javascript:, data: etc.
  // Sem esquema: precisa começar por um domínio de verdade (loja.com/...).
  return /^[\w-]+(\.[\w-]+)+/.test(t) && domainOf(t) ? `https://${t}` : '';
}

/** Imagem: aceita http(s), imagens embutidas (data:image) e fotos enviadas ao artefato (/_blob/<id>). */
export function normalizeImage(url) {
  const t = (url || '').trim();
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,[\w+/=]+$/i.test(t)) return t;
  if (/^\/_blob\/[\w-]+$/.test(t)) return t;
  return normalizeUrl(t);
}

export function parseTags(input) {
  const arr = Array.isArray(input) ? input : String(input || '').split(/[,#]/);
  const out = [];
  for (const raw of arr) {
    const t = String(raw).trim().toLowerCase().slice(0, 24);
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, 8);
}

export function createList(data = {}) {
  return {
    id: data.id || uid('list'),
    name: String(data.name || 'Nova lista').trim().slice(0, 40) || 'Nova lista',
    emoji: data.emoji || LIST_EMOJIS[0],
    color: LIST_COLORS.includes(data.color) ? data.color : (LIST_COLORS[LEGACY_COLORS.indexOf(data.color)] || LIST_COLORS[0]),
    createdAt: data.createdAt || Date.now(),
  };
}

export function validateItem(data) {
  const errors = {};
  if (!String(data.name || '').trim()) errors.name = 'Dê um nome para o desejo.';
  if (data.price !== '' && data.price != null && parsePrice(data.price) == null) errors.price = 'Preço inválido.';
  if (data.url && !normalizeUrl(data.url)) errors.url = 'Link inválido.';
  if (data.image && !normalizeImage(data.image)) errors.image = 'Link da imagem inválido.';
  return errors;
}

export function createItem(data = {}) {
  const price = parsePrice(data.price) ?? 0;
  return {
    id: data.id || uid('item'),
    listId: data.listId || null,
    name: String(data.name || '').trim().slice(0, 80),
    url: normalizeUrl(data.url),
    image: normalizeImage(data.image),
    price,
    saved: parsePrice(data.saved) ?? 0,
    priority: clamp(Number(data.priority) || 2, 1, 3),
    note: String(data.note || '').trim().slice(0, 280),
    tags: parseTags(data.tags),
    status: data.status === 'bought' ? 'bought' : 'wanted',
    createdAt: data.createdAt || Date.now(),
    boughtAt: data.status === 'bought' ? data.boughtAt || Date.now() : null,
  };
}

export function updateItem(item, patch) {
  return createItem({ ...item, ...patch, id: item.id, createdAt: item.createdAt });
}

/** Fração já guardada (0..1). Item comprado conta como 1. Sem preço conta como 0. */
export function progress(item) {
  if (item.status === 'bought') return 1;
  if (!item.price) return 0;
  return clamp(item.saved / item.price, 0, 1);
}

export function addSaving(item, amount) {
  const v = parsePrice(amount);
  if (v == null) return item;
  return { ...item, saved: round2(Math.max(0, item.saved + v)) };
}

export function markBought(item, bought = true) {
  return bought
    ? { ...item, status: 'bought', boughtAt: Date.now(), saved: Math.max(item.saved, item.price) }
    : { ...item, status: 'wanted', boughtAt: null };
}

export function stats(items) {
  const wanted = items.filter((i) => i.status !== 'bought');
  const bought = items.filter((i) => i.status === 'bought');
  const total = round2(wanted.reduce((s, i) => s + i.price, 0));
  const saved = round2(wanted.reduce((s, i) => s + Math.min(i.saved, i.price || i.saved), 0));
  return {
    count: items.length,
    wanted: wanted.length,
    bought: bought.length,
    total,
    saved,
    remaining: round2(Math.max(0, total - saved)),
    spent: round2(bought.reduce((s, i) => s + i.price, 0)),
    ratio: total ? clamp(saved / total, 0, 1) : 0,
  };
}

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterSort(items, { query = '', status = 'all', sort = 'recent', tag = '' } = {}) {
  const q = norm(query.trim());
  let out = items.filter((i) => {
    if (status === 'wanted' && i.status === 'bought') return false;
    if (status === 'bought' && i.status !== 'bought') return false;
    if (tag && !i.tags.includes(tag)) return false;
    if (!q) return true;
    return norm([i.name, i.note, domainOf(i.url), ...i.tags].join(' ')).includes(q);
  });
  const by = {
    recent: (a, b) => b.createdAt - a.createdAt,
    priority: (a, b) => b.priority - a.priority || b.createdAt - a.createdAt,
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    progress: (a, b) => progress(b) - progress(a) || a.price - a.saved - (b.price - b.saved),
    name: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
  }[sort] || (() => 0);
  out = [...out].sort(by);
  // Conquistados sempre vão para o fim quando a vista mostra tudo.
  if (status === 'all') out.sort((a, b) => (a.status === 'bought') - (b.status === 'bought'));
  return out;
}

export function allTags(items) {
  const count = new Map();
  for (const i of items) for (const t of i.tags) count.set(t, (count.get(t) || 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

/** Estado inicial com uma lista e alguns exemplos para a primeira visita. */
export function createState({ withSamples = true } = {}) {
  const list = createList({ name: 'Meus desejos', emoji: '✨', color: LIST_COLORS[0] });
  const now = Date.now();
  const samples = withSamples
    ? [
        { name: 'Fone com cancelamento de ruído', price: 1499, saved: 900, priority: 3, tags: 'tech, música', note: 'Para trabalhar no silêncio.' },
        { name: 'Kindle Paperwhite', price: 799.9, saved: 200, priority: 2, tags: 'leitura' },
        { name: 'Viagem para a Chapada Diamantina', price: 3200, saved: 650, priority: 3, tags: 'viagem', note: 'Feriado de abril?' },
        { name: 'Planta costela-de-adão', price: 89.9, saved: 89.9, priority: 1, tags: 'casa', status: 'bought' },
      ].map((d, k) => createItem({ ...d, listId: list.id, createdAt: now - k * 60000 }))
    : [];
  return { version: VERSION, lists: [list], items: samples, activeListId: list.id };
}

export function serialize(state) {
  return JSON.stringify({ app: 'wishlist', version: VERSION, lists: state.lists, items: state.items, activeListId: state.activeListId });
}

export function deserialize(text) {
  const raw = typeof text === 'string' ? JSON.parse(text) : text;
  if (!raw || !Array.isArray(raw.lists) || !Array.isArray(raw.items)) throw new Error('Arquivo não parece ser uma wishlist.');
  const lists = raw.lists.map(createList);
  if (!lists.length) lists.push(createList({ name: 'Meus desejos' }));
  const ids = new Set(lists.map((l) => l.id));
  const items = raw.items
    .filter((i) => i && String(i.name || '').trim())
    .map((i) => createItem({ ...i, listId: ids.has(i.listId) ? i.listId : lists[0].id }));
  const activeListId = ids.has(raw.activeListId) ? raw.activeListId : lists[0].id;
  return { version: VERSION, lists, items, activeListId };
}

/** Junta listas importadas às atuais, gerando ids novos para não colidir. */
export function mergeState(state, incoming) {
  const idMap = new Map();
  const lists = incoming.lists.map((l) => {
    const nl = createList({ ...l, id: undefined });
    idMap.set(l.id, nl.id);
    return nl;
  });
  const items = incoming.items.map((i) => createItem({ ...i, id: undefined, listId: idMap.get(i.listId) }));
  return { ...state, lists: [...state.lists, ...lists], items: [...state.items, ...items], activeListId: lists[0]?.id || state.activeListId };
}

// Compartilhamento por link: a lista vai codificada no #hash, sem servidor.
function toB64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function fromB64Url(b64) {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeShare(list, items) {
  const compact = {
    n: list.name, e: list.emoji, c: list.color,
    // Fotos embutidas (data:) deixariam o link enorme; ficam de fora.
    i: items.map((i) => [i.name, i.price, i.priority, i.url, i.image.startsWith('data:') ? '' : i.image, i.note, i.tags.join(','), i.status === 'bought' ? 1 : 0]),
  };
  return toB64Url(JSON.stringify(compact));
}

export function decodeShare(code) {
  const c = JSON.parse(fromB64Url(code));
  const list = createList({ name: c.n, emoji: c.e, color: c.c });
  const items = (c.i || []).map(([name, price, priority, url, image, note, tags, bought]) =>
    createItem({ name, price, priority, url, image, note, tags, listId: list.id, status: bought ? 'bought' : 'wanted' }));
  return { list, items: items.filter((i) => i.name) };
}
