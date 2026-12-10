// Testes do núcleo (sem navegador): node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_BY_ID, buildStamp, rotateStamp, stampSize, S } from '../src/data/shapes.js';
import { World, encode, decode, key, unkey } from '../src/world.js';
import { meshCells, shapeInfo } from '../src/mesher.js';
import { MATERIALS, MAT_INDEX } from '../src/data/materials.js';
import { serialize, deserialize } from '../src/storage.js';

const count = (id, size = 2) => buildStamp(TOOL_BY_ID.get(id), { size }).length;

test('custos das formas de 2 m batem com o jogo', () => {
  assert.equal(count('foundation'), 64);
  assert.equal(count('narrow_wall'), 32);
  assert.equal(count('wall'), 16);
  assert.equal(count('column'), 4);
  assert.equal(count('ceiling'), 16);
  assert.equal(count('stepped'), 6);
  assert.equal(count('stepped_inv'), 6);
});

test('formas de 4 m dobram as medidas', () => {
  const d = stampSize(buildStamp(TOOL_BY_ID.get('wall'), { size: 4 }));
  assert.deepEqual(d, { w: 8, h: 8, d: 1 });
});

test('girar 4 vezes volta ao original', () => {
  const base = buildStamp(TOOL_BY_ID.get('roof_outer'), { size: 2 });
  const back = rotateStamp(base, 4);
  const norm = (a) => a.map((c) => `${c.x},${c.y},${c.z},${c.s},${c.r}`).sort();
  assert.deepEqual(norm(back), norm(base));
  const r1 = stampSize(rotateStamp(buildStamp(TOOL_BY_ID.get('wall')), 1));
  assert.deepEqual(r1, { w: 1, h: 4, d: 4 });
});

test('chaves e códigos de bloco', () => {
  for (const p of [[0, 0, 0], [-5, 3, 17], [1000, -40, -1000]]) assert.deepEqual(unkey(key(...p)), p);
  assert.deepEqual(decode(encode(37, S.WEDGE, 3)), { m: 37, s: S.WEDGE, r: 3 });
});

test('mundo com desfazer e refazer', () => {
  const w = new World();
  w.apply([{ x: 0, y: 0, z: 0, v: encode(1, 0, 0) }, { x: 1, y: 0, z: 0, v: encode(1, 0, 0) }]);
  assert.equal(w.size, 2);
  w.apply([{ x: 0, y: 0, z: 0, v: undefined }]);
  assert.equal(w.size, 1);
  w.undo();
  assert.equal(w.size, 2);
  w.redo();
  assert.equal(w.size, 1);
});

test('faces encostadas somem; rampas têm normais para fora', () => {
  const w = new World();
  w.apply([{ x: 0, y: 0, z: 0, v: encode(0, 0, 0) }, { x: 1, y: 0, z: 0, v: encode(0, 0, 0) }]);
  const bufs = meshCells(w.cells.keys(), (x, y, z) => w.get(x, y, z));
  const tris = bufs.get(0).pos.length / 9;
  assert.equal(tris, 20); // 2 cubos × 6 faces − 2 escondidas = 10 faces = 20 triângulos
  for (const s of [S.WEDGE, S.OUTER, S.INNER]) for (let r = 0; r < 4; r++) {
    for (const f of shapeInfo(s, r).faces) for (const t of f.tris) {
      const c = t.reduce((a, p) => a.map((v, i) => v + p[i] / 3), [0, 0, 0]);
      // a normal aponta para longe do centro do cubo
      const out = f.n[0] * (c[0] - 0.5) + f.n[1] * (c[1] - 0.5) + f.n[2] * (c[2] - 0.5);
      assert.ok(out > -0.2, `forma ${s} r${r} normal invertida`);
    }
  }
});

test('salvar e abrir preserva blocos e materiais', () => {
  const w = new World();
  const m = MAT_INDEX.get('roof_tiles');
  w.apply([{ x: 2, y: 3, z: -4, v: encode(m, S.WEDGE, 2) }]);
  const data = JSON.parse(JSON.stringify(serialize(w, { name: 'x' })));
  const w2 = new World();
  const meta = deserialize(data, w2);
  assert.equal(meta.name, 'x');
  assert.deepEqual(decode(w2.get(2, 3, -4)), { m, s: S.WEDGE, r: 2 });
  assert.equal(new Set(MATERIALS.map((x) => x.id)).size, MATERIALS.length);
});

import { planToCells, normalize, buildPrompt } from '../src/generator.js';

test('gerador: casa com paredes, vão e telhado de duas águas', () => {
  const plan = { ops: [
    { op: 'box', from: [0, 0, 0], size: [10, 1, 8], mat: 'regular_stone' },
    { op: 'walls', from: [0, 1, 0], size: [10, 5, 8], mat: 'half_timbered' },
    { op: 'cut', from: [4, 1, 7], size: [2, 4, 1] },
    { op: 'roof', style: 'gable', from: [0, 6, 0], size: [10, 8], ridge: 'x', mat: 'roof_straw', endMat: 'refined_wood' },
    { op: 'nope' },
  ] };
  const { cells, warnings } = planToCells(plan);
  assert.equal(warnings.length, 1);
  assert.ok(cells.size > 300);
  assert.equal(cells.get(key(4, 1, 7)), undefined, 'porta aberta');
  assert.equal(decode(cells.get(key(0, 1, 0))).m, MAT_INDEX.get('half_timbered'));
  // cumeeira: com beiral 1, profundidade 10 → rampas sobem até y = 5 + 4
  const top = [...cells.keys()].map(unkey).reduce((a, p) => Math.max(a, p[1]), 0);
  assert.equal(top, 9);
  const { list, size } = normalize(cells);
  assert.equal(list.length, cells.size);
  assert.deepEqual(size, [12, 10, 10]);
});

test('gerador: entradas ruins não quebram', () => {
  assert.equal(planToCells(null).cells.size, 0);
  const { cells } = planToCells({ ops: [{ op: 'box', from: 'x', size: [1e9, -3, 'a'], mat: '???' }, { op: 'cylinder', center: [5, 5], y: 0, r: 3, h: 4, hollow: true, mat: 'castle' }, { op: 'roof', style: 'hip', from: [0, 4, 0], size: [7, 5], mat: 'roof_castle' }, { op: 'cone', center: [5, 5], y: 4, r: 3 }] });
  assert.ok(cells.size > 0 && cells.size <= 300000);
  assert.ok(buildPrompt({ views: ['front'], detail: 'detailed' }).includes('Lados sem imagem'));
});

test('gerador: planos enormes ou com coordenadas absurdas terminam rápido e dentro da grade', () => {
  const t0 = Date.now();
  const big = { ops: Array.from({ length: 500 }, (_, i) => ({ op: i % 2 ? 'cut' : 'box', from: [i * 5000, -9e9, 0], size: [240, 240, 240], mat: 'castle' })) };
  const { cells, warnings } = planToCells(big);
  assert.ok(Date.now() - t0 < 5000, 'demorou demais');
  assert.ok(cells.size <= 300000);
  for (const k of cells.keys()) for (const v of unkey(k)) assert.ok(Math.abs(v) <= 1000);
  assert.ok(warnings.length > 0);
});

test('gerador: altura informada considera o chão', () => {
  const { cells } = planToCells({ ops: [{ op: 'box', from: [0, 3, 0], size: [2, 2, 2], mat: 'castle' }] });
  assert.deepEqual(normalize(cells).size, [2, 5, 2]);
});

// ---------- conta (compactação) ----------
import { packCells, unpackCells, projectId } from '../src/cloud.js';

test('compactação da conta: ida e volta e tamanho', () => {
  const cells = [];
  for (let x = -40; x < 40; x++) for (let z = -40; z < 40; z++) cells.push(x, 0, z, 1, 0, 0, 1); // piso 80x80
  cells.push(5, 3, 2, 7, 1, 3, 2, -2000, 1999, 7, 2, 3, 1, 250);
  const parts = packCells(cells);
  assert.equal(parts.length, 1);
  assert.ok(parts[0].length < 2000, 'piso vira poucas corridas');
  const back = unpackCells(parts);
  const norm = (a) => { const out = []; for (let i = 0; i < a.length; i += 7) out.push(a.slice(i, i + 7).join(',')); return out.sort(); };
  assert.deepEqual(norm(back), norm(cells));
  assert.deepEqual(unpackCells(packCells([])), []);
});

test('compactação da conta: base grande divide em pedaços < 256 KiB', () => {
  const cells = [];
  for (let i = 0; i < 60000; i++) cells.push((i % 300) * 2, Math.floor(i / 90000), Math.floor(i / 300), i % 5, i % 4, (i >> 2) % 4, 1 + (i % 3));
  const parts = packCells(cells);
  assert.ok(parts.length >= 2);
  for (const p of parts) assert.ok(JSON.stringify({ gen: 'x', b: p }).length < 256 * 1024);
  assert.equal(unpackCells(parts).length, cells.length);
});

test('id de projeto segue a gramática de caminho', () => {
  for (const n of ['Minha base', 'Casa/Torre 2 ção', '..', '😀 castelo']) assert.match(projectId(n), /^p_[A-Za-z0-9_-]+$/);
  assert.notEqual(projectId('a'), projectId('b'));
});

// ---------- construções ----------
import { withB, bOf, transformCells, occupancy, findSpot, maxFreeRect } from '../src/buildings.js';

test('construção fica guardada no bloco e sobrevive a salvar/abrir', () => {
  const w = new World();
  w.apply([{ x: 0, y: 0, z: 0, v: withB(encode(3, 1, 2), 7) }, { x: 1, y: 0, z: 0, v: withB(encode(3, 0, 0), 2) }]);
  assert.equal(bOf(w.get(0, 0, 0)), 7);
  assert.deepEqual(decode(w.get(0, 0, 0)).m, 3);
  assert.equal(decode(w.get(0, 0, 0)).s, 1);
  const data = serialize(w, { name: 't' });
  const w2 = new World(); deserialize(data, w2);
  assert.equal(w2.get(0, 0, 0), w.get(0, 0, 0));
  assert.equal(bOf(w2.get(1, 0, 0)), 2);
  // formato antigo (v1, 6 números) vai para a construção 1
  const w3 = new World(); deserialize({ v: 1, mats: ['wood'], cells: [4, 0, 4, 0, 0, 0] }, w3);
  assert.equal(bOf(w3.get(4, 0, 4)), 1);
});

test('girar construção: 4 giros voltam ao original e a rotação acompanha', () => {
  const src = [{ x: 10, y: 2, z: 5, v: withB(encode(1, 1, 0), 3) }, { x: 13, y: 2, z: 5, v: withB(encode(1, 0, 0), 3) }, { x: 10, y: 3, z: 6, v: withB(encode(1, 2, 3), 3) }];
  const r1 = transformCells(src, 1);
  assert.deepEqual(r1.map((c) => [c.x, c.z]).sort(), [[0, 0], [1, 0], [1, 3]].sort());
  assert.equal(decode(r1[0].v).r, 1);
  assert.equal(bOf(r1[0].v), 3);
  const r4 = transformCells(src, 4, 10, 2, 5);
  assert.deepEqual(r4, src);
});

test('espaço livre: acha lugar sem encostar e mede o maior retângulo', () => {
  const cols = [];
  for (let x = 0; x < 20; x++) for (let z = 0; z < 40; z++) cols.push([x, z]); // metade ocupada
  const occ = occupancy({ x0: 0, z0: 0, w: 40, d: 40 }, cols);
  assert.deepEqual(maxFreeRect(occ).slice(0, 2), [20, 40]);
  const spot = findSpot(occ, [12, 12], [20, 20]);
  assert.ok(spot && spot[0] >= 22, 'com folga de 2 blocos');
  assert.equal(spot[0] % 4, 0);
  assert.equal(findSpot(occ, [30, 10], [20, 20]), null);
});
