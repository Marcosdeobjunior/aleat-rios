// Testes do núcleo (sem navegador): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProject, createRoom, createItem, corners, overlapDepth, snapOpening, resnapOpenings,
  wallSegments, checkRoom, roomBudget, projectBudget, budgetCSV, serialize, deserialize,
  wallArea, floorArea, containsPoint, clearances, findFreeSpot, makeCustom,
} from '../src/model.js';
import { CATALOG } from '../src/data/catalog.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('cantos respeitam a rotação', () => {
  const it = { x: 1, y: 1, w: 2, d: 1, rot: 90 };
  const c = corners(it);
  const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
  near(Math.max(...xs) - Math.min(...xs), 1);
  near(Math.max(...ys) - Math.min(...ys), 2);
  assert.ok(containsPoint(it, 1, 1.9));
  assert.ok(!containsPoint(it, 1.9, 1));
});

test('sobreposição pelo eixo separador', () => {
  const a = corners({ x: 0, y: 0, w: 1, d: 1, rot: 0 });
  near(overlapDepth(a, corners({ x: 0.8, y: 0, w: 1, d: 1, rot: 0 })), 0.2);
  assert.equal(overlapDepth(a, corners({ x: 1.0, y: 0, w: 1, d: 1, rot: 0 })), 0);
  assert.equal(overlapDepth(a, corners({ x: 1.3, y: 1.3, w: 1, d: 1, rot: 45 })), 0);
});

test('porta encaixa na parede mais próxima e gira para dentro', () => {
  const r = createRoom('Q', 4, 3);
  const d = createItem('porta', r, 3.8, 2.9);
  assert.equal(d.wall, 2); assert.equal(d.rot, 180); assert.equal(d.y, 3);
  near(d.x, 3.6); // não passa do canto
  snapOpening(r, d, 0.1, 1.5);
  assert.equal(d.wall, 3); assert.equal(d.x, 0);
  r.items.push(d);
  r.length = 2; resnapOpenings(r);
  assert.equal(d.wall, 3); assert.ok(d.y <= 2 - d.w / 2 + 1e-9);
});

test('paredes descontam portas e janelas', () => {
  const r = createRoom('Q', 4, 3);
  r.items.push(createItem('janela', r, 2, 0)); // 1,20 × 1,00 a 1,10 do chão
  const top = wallSegments(r).filter((s) => s.wall === 0);
  assert.equal(top.length, 4); // esquerda, peitoril, verga, direita
  const area = top.reduce((s, p) => s + (p.to - p.from) * (p.top - p.bottom), 0);
  near(area, 4 * 2.7 - 1.2 * 1.0, 1e-9);
  near(wallArea(r), 2 * 7 * 2.7 - 1.2, 1e-9);
  near(floorArea(r), 12);
});

test('verificações: fora, encostando e porta bloqueada', () => {
  const r = createRoom('Q', 3, 3);
  const door = createItem('porta', r, 1.5, 3); r.items.push(door);
  const a = createItem('gabinete', r, 1, 1); r.items.push(a);
  const b = createItem('gabinete', r, 1.5, 1); r.items.push(b);
  const out = createItem('gabinete', r, 2.9, 1); r.items.push(out);
  const blocker = createItem('poltrona', r, 1.5, 2.5); r.items.push(blocker);
  const rug = createItem('tapete', r, 1.5, 1.5); r.items.push(rug);
  const iss = checkRoom(r);
  assert.ok(iss.get(a.id).some((m) => m.includes('Encosta')));
  assert.ok(iss.get(out.id).includes('Fora do ambiente'));
  assert.ok(iss.get(blocker.id).some((m) => m.includes('Bloqueia')));
  assert.ok(iss.get(door.id).some((m) => m.includes('bloqueada')));
  assert.ok(!iss.has(rug.id));
  // aéreo acima do armário inferior não conta como encostado
  const aereo = createItem('aereo', r, 1, 1); r.items.push(aereo);
  assert.ok(!checkRoom(r).has(aereo.id));
});

test('orçamento soma itens, piso, pintura e extras', () => {
  const r = createRoom('Q', 4, 3);
  const s = createItem('sofa2', r); s.price = 1000; s.status = 'bought'; r.items.push(s);
  const t = createItem('mesacentro', r); t.price = 500; r.items.push(t);
  r.floorPrice = 100; r.paintPrice = 10;
  r.extras.push({ id: 'e1', desc: 'Mão de obra', value: 300, status: 'planned' });
  const b = roomBudget(r);
  near(b.total, 1000 + 500 + 1200 + 10 * wallArea(r) + 300, 1e-6);
  near(b.bought, 1000);
  const p = projectBudget({ rooms: [r, r], budgetGoal: 1 });
  near(p.total, b.total * 2, 1e-6);
  const csv = budgetCSV({ rooms: [r] });
  assert.ok(csv.startsWith('﻿'));
  assert.ok(csv.includes('"Mão de obra"'));
  assert.ok(csv.includes('"Comprado"'));
});

test('salvar e abrir mantém o projeto', () => {
  const p = createProject();
  const q = deserialize(serialize(p));
  assert.equal(q.rooms.length, 1);
  assert.equal(q.rooms[0].items.length, p.rooms[0].items.length);
  assert.deepEqual(q.rooms[0].items.map((i) => i.name), p.rooms[0].items.map((i) => i.name));
  assert.equal(q.activeRoom, p.activeRoom);
  assert.throws(() => deserialize('{"x":1}'));
  const bad = deserialize({ rooms: [{ width: 'abc', items: [{ catalogId: 'nada', x: 'y' }] }] });
  assert.equal(bad.rooms[0].width, 4);
  assert.equal(bad.rooms[0].items[0].shape, 'cabinet');
});

test('projeto de exemplo não tem problemas', () => {
  const p = createProject();
  const iss = checkRoom(p.rooms[0]);
  assert.equal(iss.size, 0, JSON.stringify([...iss]));
  const c = clearances(p.rooms[0], p.rooms[0].items.find((i) => i.catalogId === 'sofa3'));
  assert.ok(c.bottom > 0.3);
});

test('catálogo tem ids únicos e medidas válidas', () => {
  const ids = new Set(CATALOG.map((c) => c.id));
  assert.equal(ids.size, CATALOG.length);
  for (const c of CATALOG) assert.ok(c.w > 0 && c.d > 0 && c.h > 0, c.id);
});

test('lugar livre evita outros móveis', () => {
  const r = createRoom('Q', 3, 3);
  const bed = createItem('camacasal', r); r.items.push(bed);
  const ns = createItem('criado', r);
  const spot = findFreeSpot(r, ns);
  assert.ok(spot);
  Object.assign(ns, { x: spot[0], y: spot[1] }); r.items.push(ns);
  assert.ok(!checkRoom(r).has(ns.id));
  const huge = createItem('guardaroupa', r); huge.w = 5;
  assert.equal(findFreeSpot(r, huge), null);
});

test('meus móveis: criar, usar e salvar no arquivo', () => {
  const r = createRoom('Q', 3, 3);
  const tpl = makeCustom({ name: 'Mesa do PC', shape: 'table', w: '1.2', d: 0.6, h: 0.74, color: '#000000', price: 500, shape2: 'x' });
  assert.ok(tpl.id.startsWith('u'));
  const it = createItem(tpl, r); r.items.push(it);
  assert.equal(it.name, 'Mesa do PC'); assert.equal(it.w, 1.2); assert.equal(it.catalogId, tpl.id);
  assert.equal(makeCustom({ shape: '<script>' }).shape, 'cabinet');
  const p = { name: 'P', rooms: [r], custom: [tpl], activeRoom: r.id };
  const q = deserialize(serialize(p));
  assert.equal(q.custom.length, 1); assert.equal(q.custom[0].name, 'Mesa do PC');
  assert.equal(q.rooms[0].items[0].shape, 'table'); assert.equal(q.rooms[0].items[0].catalogId, tpl.id);
  assert.deepEqual(deserialize({ rooms: [] }).custom, []);
});

test('monitor sobre a mesa não conta como encostado', () => {
  const r = createRoom('Q', 3, 3);
  const desk = createItem('mesapc', r, 1.5, 0.3); r.items.push(desk);
  const mon = createItem('odysseyg5_27', r, 1.5, 0.2); r.items.push(mon);
  assert.equal(mon.elev, 0.75);
  assert.ok(!checkRoom(r).has(mon.id));
});
