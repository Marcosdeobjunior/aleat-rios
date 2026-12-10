// Projeto de exemplo: casinha de 6 × 6 m com telhado de duas águas e altar.
import { MAT_INDEX } from './data/materials.js';
import { S } from './data/shapes.js';
import { encode } from './world.js';

export function sampleHouse() {
  const M = (id) => MAT_INDEX.get(id);
  const e = [];
  const put = (x, y, z, id, s = S.CUBE, r = 0) => e.push({ x, y, z, v: encode(M(id), s, r) });

  // piso de pedra com varanda
  for (let x = -1; x <= 12; x++) for (let z = -2; z <= 12; z++) put(x, 0, z, 'regular_stone');
  // caminho
  for (let z = -7; z <= -3; z++) for (let x = 5; x <= 6; x++) put(x, 0, z, 'rough_stone');

  // paredes (2,5 m = 5 blocos)
  const door = (x, y, z) => z === 0 && x >= 5 && x <= 6 && y <= 4;
  const win = (x, y, z) => y >= 3 && y <= 4 && (((x === 0 || x === 11) && z >= 5 && z <= 6) || (z === 11 && ((x >= 2 && x <= 3) || (x >= 8 && x <= 9))));
  for (let y = 1; y <= 5; y++) {
    for (let i = 0; i <= 11; i++) {
      for (const [x, z] of [[i, 0], [i, 11], [0, i], [11, i]]) {
        if (door(x, y, z) || win(x, y, z)) continue;
        const corner = (x === 0 || x === 11) && (z === 0 || z === 11);
        put(x, y, z, corner || y === 5 ? 'rough_wood' : 'half_timbered');
      }
    }
  }
  // moldura da porta
  for (let x = 4; x <= 7; x++) put(x, 5, 0, 'rough_wood');

  // empena (oitão) de madeira
  for (let y = 6; y <= 10; y++) for (let z = y - 5; z <= 16 - y; z++) { put(0, y, z, 'refined_wood'); put(11, y, z, 'refined_wood'); }

  // telhado de duas águas com beiral de 0,5 m
  for (let x = -1; x <= 12; x++) {
    for (let z = -1; z <= 5; z++) { const y = 6 + z; put(x, y, z, 'roof_tiles', S.WEDGE, 2); if (y > 5) put(x, y - 1, z, 'roof_tiles'); }
    for (let z = 6; z <= 12; z++) { const y = 17 - z; put(x, y, z, 'roof_tiles', S.WEDGE, 0); if (y > 5) put(x, y - 1, z, 'roof_tiles'); }
  }

  // chaminé de tijolos
  for (let y = 1; y <= 12; y++) for (let x = 8; x <= 9; x++) for (let z = 8; z <= 9; z++) put(x, y, z, 'fired_bricks');

  // luminária
  put(3, 5, 5, 'lum_yellow');

  return { edits: e, altar: { x: 3, y: 1, z: 8 } };
}
