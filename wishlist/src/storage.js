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
    localStorage.setItem(KEY, serialize(state));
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

export function download(filename, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
