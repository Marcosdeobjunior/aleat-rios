// Testes do cálculo das posições do céu (sem navegador): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { createItem } from '../src/model.js';
import { SKY, hash01, starSize, layoutStars, layoutConstellation, labelText, constBox } from '../src/skyLayout.js';

const { W, H, CONST_BOX: B } = SKY;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function muitos(n, extra = () => ({})) {
  return Array.from({ length: n }, (_, k) =>
    createItem({ id: `d${k}`, name: `Desejo ${k}`, price: 10 * (1 + ((k * 37) % 500)), saved: k % 7 * 5, priority: (k % 3) + 1, createdAt: 1000 + k, ...extra(k) }));
}

test('hash01 é estável e fica em [0,1)', () => {
  assert.equal(hash01('abc', 1), hash01('abc', 1));
  assert.notEqual(hash01('abc', 1), hash01('abc', 2));
  for (let k = 0; k < 200; k++) {
    const h = hash01(`id${k}`, k % 4);
    assert.ok(h >= 0 && h < 1);
  }
});

test('posição é estável', () => {
  const items = muitos(20);
  const a = layoutStars(items);
  const b = layoutStars(items);
  assert.deepEqual(a.map((s) => [s.id, s.x, s.y]), b.map((s) => [s.id, s.x, s.y]));
});

test('prioridade aproxima do centro', () => {
  const items = [1, 2, 3].flatMap((p) =>
    Array.from({ length: 10 }, (_, k) => createItem({ id: `p${p}-${k}`, name: `n${p}${k}`, price: 100, priority: p })));
  const stars = layoutStars(items);
  const media = (p) => {
    const ss = stars.filter((s) => s.id.startsWith(`p${p}-`));
    return ss.reduce((t, s) => t + dist(s, { x: 500, y: 330 }), 0) / ss.length;
  };
  assert.ok(media(3) < media(2), 'p3 < p2');
  assert.ok(media(2) < media(1), 'p2 < p1');
});

test('tamanho cresce com o preço', () => {
  assert.equal(starSize(0), 4);
  assert.equal(starSize(10000), 16);
  assert.ok(starSize(100) < starSize(1000));
});

test('semSobreposicao: 80 desejos não se tocam e ficam na margem', () => {
  const stars = layoutStars(muitos(80));
  assert.equal(stars.length, 80);
  for (let i = 0; i < stars.length; i++) {
    const a = stars[i];
    assert.ok(a.x >= 24 && a.x <= W - 24 && a.y >= 24 && a.y <= H - 24, `${a.id} dentro da margem`);
    for (let j = i + 1; j < stars.length; j++) {
      const b = stars[j];
      assert.ok(dist(a, b) >= a.r + b.r, `${a.id} x ${b.id}`);
    }
  }
});

test('constelação fora do caminho', () => {
  for (const n of [10, 80]) {
    for (const s of layoutStars(muitos(n))) {
      const dentro = s.x >= B.x && s.x <= B.x + B.w && s.y >= B.y && s.y <= B.y + B.h;
      assert.equal(dentro, false, `${s.id} fora de CONST_BOX`);
    }
  }
});

test('sem preço continua visível', () => {
  const [s] = layoutStars([createItem({ id: 'x', name: 'Sem preço', price: 0, saved: 0 })]);
  assert.equal(s.r, 4);
  assert.equal(s.glow, 0.35);
  assert.equal(s.ready, false);
});

test('ready: guardou o valor todo', () => {
  const [s] = layoutStars([createItem({ id: 'x', name: 'Pronto', price: 100, saved: 100 })]);
  assert.equal(s.ready, true);
  assert.equal(s.glow, 1);
});

test('só desejos não comprados viram estrelas comuns', () => {
  const items = [createItem({ id: 'a', name: 'A', price: 10 }), createItem({ id: 'b', name: 'B', price: 10, status: 'bought', boughtAt: 5 })];
  assert.deepEqual(layoutStars(items).map((s) => s.id), ['a']);
});

test('rótulos: 6 mais prioritários; nome longo é cortado', () => {
  const stars = layoutStars(muitos(10));
  assert.equal(stars.filter((s) => s.label !== null).length, 6);
  const rotulados = stars.filter((s) => s.label !== null);
  assert.ok(rotulados.every((s) => s.label.startsWith('Desejo')));
  const l = labelText('a'.repeat(30));
  assert.equal(l.length, 22);
  assert.ok(l.endsWith('…'));
  assert.equal(labelText('curto'), 'curto');
});

test('rótulos priorizam prioridade e depois o mais recente', () => {
  const items = [
    createItem({ id: 'velho3', name: 'v3', price: 10, priority: 3, createdAt: 1 }),
    createItem({ id: 'novo3', name: 'n3', price: 10, priority: 3, createdAt: 9 }),
    ...Array.from({ length: 5 }, (_, k) => createItem({ id: `m${k}`, name: `m${k}`, price: 10, priority: 2, createdAt: 100 + k })),
  ];
  const stars = layoutStars(items);
  const sem = stars.filter((s) => s.label === null).map((s) => s.id);
  assert.deepEqual(sem, ['m0']);
});

test('constelação: só comprados, em ordem de boughtAt, dentro de CONST_BOX', () => {
  const items = [
    createItem({ id: 'c', name: 'C', price: 50, status: 'bought', boughtAt: 30 }),
    createItem({ id: 'w', name: 'W', price: 50 }),
    createItem({ id: 'a', name: 'A', price: 5000, status: 'bought', boughtAt: 10 }),
    createItem({ id: 'b', name: 'B', price: 50, status: 'bought', boughtAt: 20 }),
  ];
  const c = layoutConstellation(items);
  assert.deepEqual(c.map((s) => s.id), ['a', 'b', 'c']);
  for (const s of c) {
    assert.ok(s.x >= B.x && s.x <= B.x + B.w && s.y >= B.y && s.y <= B.y + B.h);
  }
  assert.deepEqual(layoutConstellation([]), []);
});

test('rótulo: corta por caractere, sem surrogate solto nem espaço antes do "…"', () => {
  const comEmoji = labelText(`${'a'.repeat(20)}🎉🎉🎉`);
  assert.equal(comEmoji, `${'a'.repeat(20)}🎉…`);
  assert.equal([...comEmoji].length, 22);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(comEmoji), 'surrogate solto');
  assert.equal(labelText(`${'a'.repeat(20)} bcdef`), `${'a'.repeat(20)}…`);
  assert.equal(labelText(`${'🎁'.repeat(22)}`), '🎁'.repeat(22));
});

test('constelação com 30 conquistados: espaçada, dentro do quadro e longe das estrelas', () => {
  const GAP = 14;
  const items = [
    ...muitos(30, (k) => ({ id: `c${k}`, status: 'bought', boughtAt: 5000 + k })),
    ...muitos(40, (k) => ({ id: `w${k}` })),
  ];
  const c = layoutConstellation(items);
  assert.equal(c.length, 30);
  const box = constBox(30);
  for (let i = 0; i < c.length; i++) {
    const a = c[i];
    assert.ok(a.x - a.r >= 0 && a.x + a.r <= W && a.y - a.r >= 0 && a.y + a.r <= H, `${a.id} dentro do quadro`);
    assert.ok(a.x >= box.x && a.x <= box.x + box.w && a.y >= box.y && a.y <= box.y + box.h, `${a.id} dentro da caixa`);
    for (let j = i + 1; j < c.length; j++) {
      const b = c[j];
      assert.ok(dist(a, b) >= a.r + b.r + GAP, `${a.id} x ${b.id}: ${dist(a, b).toFixed(1)}`);
    }
  }
  const stars = layoutStars(items);
  for (const s of stars) {
    for (const k of c) assert.ok(dist(s, k) >= s.r + k.r + GAP, `${s.id} encosta em ${k.id}`);
    const dentro = s.x >= box.x && s.x <= box.x + box.w && s.y >= box.y && s.y <= box.y + box.h;
    assert.equal(dentro, false, `${s.id} dentro da caixa da constelação`);
  }
});
