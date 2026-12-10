// Materiais de construção do Enshrouded (versão 1.0), segundo wikis da comunidade.
// Cores e texturas são aproximações próprias (desenhadas por código), não arte do jogo.
// IMPORTANTE: a ordem/ids são usados nos projetos salvos. Só acrescente no fim.
//
// kind: 'block' = blocos comuns (paredes, pisos...); 'roof' = blocos de telhado.
// pattern: tipo de textura procedural (ver textures.js).
// recipe: receita na Bancada (Workbench), quando confirmada por mais de uma fonte.

export const MATERIALS = [
  // Madeira
  { id: 'rough_wood', en: 'Rough Wood Block', pt: 'Madeira bruta', cat: 'Madeira', kind: 'block', base: '#7a5634', accent: '#4a321d', pattern: 'logs', recipe: 'Toras de madeira' },
  { id: 'refined_wood', en: 'Refined Wood Block', pt: 'Madeira refinada', cat: 'Madeira', kind: 'block', base: '#a87a4a', accent: '#6b4a2a', pattern: 'planks', recipe: 'Tábuas + toras de madeira' },
  { id: 'half_timbered', en: 'Half-Timbered Block', pt: 'Enxaimel (argila)', cat: 'Madeira', kind: 'block', base: '#e2d6bc', accent: '#5a3b22', pattern: 'timber', recipe: 'Argila + toras de madeira' },
  { id: 'brick_timbered', en: 'Brick-Timbered Block', pt: 'Enxaimel de tijolo', cat: 'Madeira', kind: 'block', base: '#a5523a', accent: '#4f331e', pattern: 'brick_timber', recipe: 'Tijolos cozidos + toras de madeira' },

  // Pedra
  { id: 'rough_stone', en: 'Rough Stone Block', pt: 'Pedra bruta', cat: 'Pedra', kind: 'block', base: '#8a8780', accent: '#5f5c57', pattern: 'rough', recipe: 'Pedra' },
  { id: 'rough_flint', en: 'Rough Flintstone Block', pt: 'Sílex bruto', cat: 'Pedra', kind: 'block', base: '#5d6066', accent: '#3c3e43', pattern: 'rough', recipe: 'Sílex (Flintstone)' },
  { id: 'regular_stone', en: 'Regular Stone Block', pt: 'Pedra comum', cat: 'Pedra', kind: 'block', base: '#9a968d', accent: '#6c6962', pattern: 'stoneblocks', recipe: '10 Pedra' },
  { id: 'weathered_stone', en: 'Weathered Stone Block', pt: 'Pedra desgastada', cat: 'Pedra', kind: 'block', base: '#858a78', accent: '#5b6a48', pattern: 'mossy', recipe: 'Pedra + pedra de Revelwood' },
  { id: 'fancy_stone', en: 'Fancy Stone Block', pt: 'Pedra ornamentada', cat: 'Pedra', kind: 'block', base: '#c9c4b6', accent: '#8f8a7d', pattern: 'ornate', recipe: 'Calcário (+ tábuas)' },
  { id: 'fired_bricks', en: 'Fired Bricks Block', pt: 'Tijolos cozidos', cat: 'Pedra', kind: 'block', base: '#a24e35', accent: '#d8cbb5', pattern: 'bricks', recipe: '10 Tijolos cozidos' },
  { id: 'granite', en: 'Granite Block', pt: 'Granito', cat: 'Pedra', kind: 'block', base: '#a3908a', accent: '#6e5f5b', pattern: 'stoneblocks', recipe: '10 Granito' },
  { id: 'castle', en: 'Castle Block', pt: 'Pedra de castelo', cat: 'Pedra', kind: 'block', base: '#b8b2a3', accent: '#7c776c', pattern: 'castle', recipe: '5 Calcário de concha + 5 Granito' },

  // Areia e argila
  { id: 'sandstone', en: 'Regular Sandstone Block', pt: 'Arenito', cat: 'Arenito', kind: 'block', base: '#d1b07a', accent: '#a7864f', pattern: 'sand', recipe: '10 Arenito + 2 Argila' },
  { id: 'refined_sandstone', en: 'Refined Sandstone Block', pt: 'Arenito refinado', cat: 'Arenito', kind: 'block', base: '#e0c793', accent: '#b0955e', pattern: 'bricks_light', recipe: 'Arenito' },

  // Antigos (1.0)
  { id: 'ancient_stone', en: 'Ancient Stone Block', pt: 'Pedra antiga', cat: 'Antigos', kind: 'block', base: '#6f7a86', accent: '#46505b', pattern: 'stoneblocks', recipe: 'Pedra da lua + basalto' },
  { id: 'weathered_ancient', en: 'Weathered Ancient Stone Block', pt: 'Pedra antiga desgastada', cat: 'Antigos', kind: 'block', base: '#7d8579', accent: '#525a4c', pattern: 'mossy' },
  { id: 'ancient_circles', en: 'Ancient Circles Block', pt: 'Círculos antigos', cat: 'Antigos', kind: 'block', base: '#717c8a', accent: '#a9b7c6', pattern: 'circles' },
  { id: 'ancient_dungeon', en: 'Ancient Dungeon Block', pt: 'Masmorra antiga', cat: 'Antigos', kind: 'block', base: '#4e535c', accent: '#30343a', pattern: 'castle' },
  { id: 'moonstone', en: 'Moonstone Block', pt: 'Pedra da lua', cat: 'Antigos', kind: 'block', base: '#b9c3d6', accent: '#8391ab', pattern: 'stoneblocks' },
  { id: 'ancient_gold', en: 'Ancient Gold Block', pt: 'Ouro antigo', cat: 'Antigos', kind: 'block', base: '#c79a3a', accent: '#7f5c17', pattern: 'gold', metal: true },
  { id: 'ancient_beacon', en: 'Ancient Beacon Block', pt: 'Farol antigo', cat: 'Luminescentes', kind: 'block', base: '#5a6a7c', accent: '#ffd27a', pattern: 'glow_runes', glow: '#ffbf55' },

  // Luminescentes
  { id: 'lum_blue', en: 'Blue Luminescent Block', pt: 'Luminescente azul', cat: 'Luminescentes', kind: 'block', base: '#3d8fd6', accent: '#bfe6ff', pattern: 'glow', glow: '#59b4ff', recipe: '5 Pedra + 5 Crescimento luminoso' },
  { id: 'lum_green', en: 'Green Luminescent Block', pt: 'Luminescente verde', cat: 'Luminescentes', kind: 'block', base: '#4fb35a', accent: '#d2ffc8', pattern: 'glow', glow: '#6cff7a', recipe: '5 Pedra + 5 Gosma purificada' },
  { id: 'lum_white', en: 'White Luminescent Block', pt: 'Luminescente branco', cat: 'Luminescentes', kind: 'block', base: '#dfe6ea', accent: '#ffffff', pattern: 'glow', glow: '#ffffff', recipe: '5 Pedra + 5 Substância brilhante branca' },
  { id: 'lum_yellow', en: 'Yellow Luminescent Block', pt: 'Luminescente amarelo', cat: 'Luminescentes', kind: 'block', base: '#e6c13f', accent: '#fff3b8', pattern: 'glow', glow: '#ffd84a', recipe: '3 Vidro + 3 Açafrão + 4 Sílex' },

  // Terreno
  { id: 'dirt', en: 'Dirt (terrain)', pt: 'Terra (terreno)', cat: 'Terreno', kind: 'block', base: '#6b5038', accent: '#4a3624', pattern: 'dirt' },
  { id: 'grass', en: 'Grass (terrain)', pt: 'Grama (terreno)', cat: 'Terreno', kind: 'block', base: '#5f7d3c', accent: '#3f5a26', pattern: 'dirt' },

  // Telhados (13 blocos de telhado da 1.0)
  { id: 'roof_plant_fiber', en: 'Plant Fiber Roof Block', pt: 'Telhado de fibra vegetal', cat: 'Telhados', kind: 'roof', base: '#8c8a4e', accent: '#5f5d2e', pattern: 'thatch' },
  { id: 'roof_straw', en: 'Straw Roof Block', pt: 'Telhado de palha', cat: 'Telhados', kind: 'roof', base: '#c9a75a', accent: '#8d6f30', pattern: 'thatch', recipe: '5 Palha' },
  { id: 'roof_tarred_straw', en: 'Tarred Straw Block', pt: 'Palha alcatroada', cat: 'Telhados', kind: 'roof', base: '#6e5a3a', accent: '#3c3020', pattern: 'thatch', recipe: '4 Palha + 1 Alcatrão' },
  { id: 'roof_stone_shingle', en: 'Stone Shingle Roof Block', pt: 'Telhado de lascas de pedra', cat: 'Telhados', kind: 'roof', base: '#7d7f82', accent: '#505255', pattern: 'shingles', recipe: '5 Pedra + 5 Sílex' },
  { id: 'roof_tarred_shingle', en: 'Tarred Shingle Roof Block', pt: 'Telhas de madeira alcatroada', cat: 'Telhados', kind: 'roof', base: '#4a3a2c', accent: '#2a2018', pattern: 'shingles', recipe: '5 Alcatrão + 5 Toras' },
  { id: 'roof_tiles', en: 'Roof Tiles Block', pt: 'Telhas de barro', cat: 'Telhados', kind: 'roof', base: '#b0553a', accent: '#6e2f1f', pattern: 'tiles', recipe: '4 Tijolos cozidos + 1 Argila + 1 Fibra vegetal' },
  { id: 'roof_shell_limestone', en: 'Shell Limestone Shingles', pt: 'Telhas de calcário de concha', cat: 'Telhados', kind: 'roof', base: '#cfc8b3', accent: '#918a76', pattern: 'shingles', recipe: '5 Argila + 5 Calcário de concha' },
  { id: 'roof_desert_shingle', en: 'Desert Shingle Roof Block', pt: 'Telhas do deserto', cat: 'Telhados', kind: 'roof', base: '#c98b4f', accent: '#2f6f8f', pattern: 'tiles', recipe: '10 Argila + 1 Barra de bronze + 1 Lápis-lazúli' },
  { id: 'roof_granite_shingle', en: 'Granite Shingle Roof Block', pt: 'Telhas de granito', cat: 'Telhados', kind: 'roof', base: '#8f7f7a', accent: '#5d504c', pattern: 'shingles', recipe: '10 Granito' },
  { id: 'roof_granite_ornamented', en: 'Granite Ornamented Roof Block', pt: 'Granito ornamentado', cat: 'Telhados', kind: 'roof', base: '#9b8a84', accent: '#d9d9de', pattern: 'scales', recipe: '10 Granito + 1 Barra de prata' },
  { id: 'roof_castle', en: 'Castle Roof Block', pt: 'Telhado de castelo', cat: 'Telhados', kind: 'roof', base: '#4d6178', accent: '#2c3a4a', pattern: 'scales', recipe: 'Calcário de concha' },
  { id: 'roof_palm_leaf', en: 'Palm Leaf Roof Block', pt: 'Folha de palmeira', cat: 'Telhados', kind: 'roof', base: '#6f8f3e', accent: '#3f5a22', pattern: 'leaves', recipe: '5 Folhas de palmeira' },
  { id: 'roof_drak_temple', en: 'Drak Temple Roof Block', pt: 'Templo Drak', cat: 'Telhados', kind: 'roof', base: '#2f6a6a', accent: '#c9a54a', pattern: 'scales', recipe: 'Calcário de concha' },
];

export const MAT_INDEX = new Map(MATERIALS.map((m, i) => [m.id, i]));

export const CATEGORIES = [...new Set(MATERIALS.map((m) => m.cat))];
