// Persistência no navegador (localStorage).
import { createState, serialize, deserialize } from './model.js';

const KEY = 'desejario:v1';
const PREFS = 'desejario:prefs';

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return deserialize(raw);
  } catch (e) {
    console.warn('Não foi possível ler os dados salvos; começando do zero.', e);
  }
  return createState();
}

export function saveState(state) {
  try {
    const json = serialize(state);
    pushCloud(json);
    localStorage.setItem(KEY, json);
    return true;
  } catch (e) {
    console.warn('Falha ao salvar', e);
    return false;
  }
}

export function loadPrefs() {
  const fallback = {
    theme: window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark',
    sort: 'recent',
    status: 'all',
  };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(PREFS) || '{}') };
  } catch {
    return fallback;
  }
}

export function savePrefs(prefs) {
  try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* modo privado */ }
}

// Quando a página roda como artefato do Claude, os dados também ficam na conta da pessoa (db privado).
const cloud = { db: null, path: null, timer: 0, ready: false };

export function claudeUse(name) {
  return typeof window.claude?.use === 'function' ? window.claude.use(name).catch(() => null) : Promise.resolve(null);
}

/** Liga a sincronia. `onRemote(state)` recebe o estado salvo na conta, se houver. Devolve true se ativou. */
export async function initCloud(onRemote) {
  const [db, user] = await Promise.all([claudeUse('db'), claudeUse('user')]);
  if (!db || !user) return false;
  try {
    const id = await user.id();
    if (!id) return false;
    cloud.db = db;
    cloud.path = `data/users/${id}/desejario`;
    const snap = await db.doc(cloud.path).get();
    if (snap.exists && snap.data()?.json) onRemote(deserialize(snap.data().json));
    // Só grava depois de ler de verdade o que está salvo, para nunca sobrescrever com dados antigos.
    if (snap.exists || !snap.metadata?.fromCache) cloud.ready = true;
    return cloud.ready;
  } catch (e) {
    console.warn('Sincronia indisponível', e);
    return false;
  }
}

function pushCloud(json) {
  if (!cloud.ready) return;
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(() => {
    cloud.db.doc(cloud.path).set({ json, savedAt: Date.now() }).catch((e) => console.warn('Falha ao sincronizar', e));
  }, 600);
}

export async function download(filename, text, type = 'application/json') {
  const dl = await claudeUse('downloads');
  if (dl) return dl.save({ filename, data: new Blob([text], { type }) });
  if (typeof window.claude?.use === 'function') throw new Error('download indisponível');
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
