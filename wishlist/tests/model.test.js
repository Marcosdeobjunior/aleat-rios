// Testes do núcleo (sem navegador): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parsePrice, formatBRL, domainOf, normalizeUrl, parseTags, createItem, normalizeImage, validateItem, progress,
  addSaving, markBought, stats, filterSort, allTags, createState, serialize, deserialize,
  mergeState, encodeShare, decodeShare, createList, updateItem,
} from '../src/model.js';

test('lê preços nos formatos brasileiro e internacional', () => {
  assert.equal(parsePrice('R$ 1.299,90'), 1299.9);
  assert.equal(parsePrice('1,299.90'), 1299.9);
  assert.equal(parsePrice('89,9'), 89.9);
  assert.equal(parsePrice('1.299'), 1299);
  assert.equal(parsePrice('12.5'), 12.5);
  assert.equal(parsePrice('2.000.000'), 2000000);
  assert.equal(parsePrice(42), 42);
  assert.equal(parsePrice('abc'), null);
  assert.equal(parsePrice('-5'), null);
  assert.equal(parsePrice(''), null);
});

test('formata em reais', () => {
  assert.equal(formatBRL(1299.9), 'R$ 1.299,90');
  assert.equal(formatBRL(NaN), 'R$ 0,00');
});

test('links: domínio, normalização e bloqueio de esquemas perigosos', () => {
  assert.equal(domainOf('https://www.amazon.com.br/dp/123'), 'amazon.com.br');
  assert.equal(domainOf('loja.com/x'), 'loja.com');
  assert.equal(normalizeUrl('loja.com/x'), 'https://loja.com/x');
  assert.equal(normalizeUrl('javascript:alert(1)'), '');
  assert.equal(normalizeUrl('data:text/html,oi'), '');
  assert.equal(normalizeUrl('  '), '');
});

test('tags sem repetição, minúsculas e com limite', () => {
  assert.deepEqual(parseTags('Tech, #casa, tech,  '), ['tech', 'casa']);
  assert.equal(parseTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 8);
});

test('validação do formulário', () => {
  assert.ok(validateItem({ name: '' }).name);
  assert.ok(validateItem({ name: 'x', price: 'abc' }).price);
  assert.ok(validateItem({ name: 'x', url: 'javascript:void(0)' }).url);
  assert.deepEqual(validateItem({ name: 'x', price: '10,00', url: 'loja.com' }), {});
});

test('progresso, economias e compra', () => {
  let it = createItem({ name: 'Fone', price: 200, saved: 50 });
  assert.equal(progress(it), 0.25);
  it = addSaving(it, '100');
  assert.equal(it.saved, 150);
  it = addSaving(it, '-500'); // valor inválido é ignorado
  assert.equal(it.saved, 150);
  it = markBought(it);
  assert.equal(it.status, 'bought');
  assert.equal(progress(it), 1);
  assert.equal(it.saved, 200);
  it = markBought(it, false);
  assert.equal(it.status, 'wanted');
  assert.equal(it.boughtAt, null);
  assert.equal(progress(createItem({ name: 'grátis' })), 0);
});

test('updateItem preserva id e data de criação', () => {
  const a = createItem({ name: 'A', price: 10 });
  const b = updateItem(a, { name: 'B', id: 'outro', createdAt: 1 });
  assert.equal(b.id, a.id);
  assert.equal(b.createdAt, a.createdAt);
  assert.equal(b.name, 'B');
});

test('estatísticas ignoram itens comprados no total a juntar', () => {
  const items = [
    createItem({ name: 'a', price: 100, saved: 40 }),
    createItem({ name: 'b', price: 50, saved: 80 }), // guardou a mais: conta só até o preço
    createItem({ name: 'c', price: 30, status: 'bought' }),
  ];
  const s = stats(items);
  assert.equal(s.count, 3);
  assert.equal(s.bought, 1);
  assert.equal(s.total, 150);
  assert.equal(s.saved, 90);
  assert.equal(s.remaining, 60);
  assert.equal(s.spent, 30);
  assert.equal(s.ratio, 0.6);
});

test('busca sem acento, filtros e ordenação', () => {
  const items = [
    createItem({ name: 'Câmera', price: 900, priority: 3, tags: 'foto', createdAt: 1 }),
    createItem({ name: 'Livro', price: 50, priority: 1, createdAt: 2, url: 'https://livraria.com' }),
    createItem({ name: 'Tênis', price: 400, priority: 2, status: 'bought', createdAt: 3 }),
  ];
  assert.deepEqual(filterSort(items, { query: 'camera' }).map((i) => i.name), ['Câmera']);
  assert.deepEqual(filterSort(items, { query: 'livraria' }).map((i) => i.name), ['Livro']);
  assert.deepEqual(filterSort(items, { sort: 'recent' }).map((i) => i.name), ['Livro', 'Câmera', 'Tênis']);
  assert.deepEqual(filterSort(items, { sort: 'priceAsc', status: 'wanted' }).map((i) => i.name), ['Livro', 'Câmera']);
  assert.deepEqual(filterSort(items, { status: 'bought' }).map((i) => i.name), ['Tênis']);
  assert.deepEqual(filterSort(items, { tag: 'foto' }).map((i) => i.name), ['Câmera']);
  assert.deepEqual(filterSort(items, { sort: 'name' }).map((i) => i.name), ['Câmera', 'Livro', 'Tênis']);
});

test('tags mais usadas primeiro', () => {
  const items = [createItem({ name: 'a', tags: 'x,y' }), createItem({ name: 'b', tags: 'y' })];
  assert.deepEqual(allTags(items), ['y', 'x']);
});

test('salva e carrega o estado; arquivo inválido gera erro', () => {
  const st = createState();
  const back = deserialize(serialize(st));
  assert.equal(back.items.length, st.items.length);
  assert.equal(back.activeListId, st.activeListId);
  assert.deepEqual(back.items[0], st.items[0]);
  assert.throws(() => deserialize('{"foo":1}'));
  const orphan = deserialize({ lists: [], items: [{ name: 'x', listId: 'nada' }] });
  assert.equal(orphan.items[0].listId, orphan.lists[0].id);
});

test('mesclar importação cria ids novos', () => {
  const st = createState();
  const merged = mergeState(st, st);
  assert.equal(merged.lists.length, 2);
  assert.equal(merged.items.length, st.items.length * 2);
  assert.equal(new Set(merged.items.map((i) => i.id)).size, merged.items.length);
  assert.ok(merged.items.slice(st.items.length).every((i) => i.listId === merged.lists[1].id));
});

test('link de compartilhamento ida e volta, com acentos e emoji', () => {
  const list = createList({ name: 'Presentes 🎁', emoji: '🎁' });
  const items = [createItem({ name: 'Caneca São João', price: 39.9, tags: 'casa', listId: list.id, status: 'bought' })];
  const code = encodeShare(list, items);
  assert.match(code, /^[A-Za-z0-9_-]+$/);
  const out = decodeShare(code);
  assert.equal(out.list.name, 'Presentes 🎁');
  assert.equal(out.items[0].name, 'Caneca São João');
  assert.equal(out.items[0].price, 39.9);
  assert.equal(out.items[0].status, 'bought');
  assert.deepEqual(out.items[0].tags, ['casa']);
});

test('imagens: links, fotos enviadas e embutidas', () => {
  assert.equal(normalizeImage('/_blob/abc123_DEF'), '/_blob/abc123_DEF');
  assert.equal(normalizeImage('data:image/jpeg;base64,AAAA'), 'data:image/jpeg;base64,AAAA');
  assert.equal(normalizeImage('data:text/html;base64,AAAA'), '');
  assert.equal(normalizeImage('/_blob/../x'), '');
  const list = createList({ name: 'L' });
  const out = decodeShare(encodeShare(list, [createItem({ name: 'a', image: 'data:image/png;base64,AAAA' })]));
  assert.equal(out.items[0].image, '');
});
