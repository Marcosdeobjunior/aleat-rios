// Salvamento automático no navegador.
import { serialize, deserialize } from './model.js';

const KEY = 'design-interiores:projeto';
let timer = 0;

export function loadProject() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? deserialize(raw) : null;
  } catch {
    return null;
  }
}

export function saveProject(project) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, serialize(project)); } catch { /* cota cheia ou modo privado */ }
  }, 250);
}
