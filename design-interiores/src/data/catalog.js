// Catálogo de móveis. Medidas em metros: w = largura, d = profundidade, h = altura,
// elev = altura do chão até a base. Preços são estimativas em reais (editáveis no item).
export const CATEGORIES = [
  { id: 'sala', name: 'Sala' },
  { id: 'quarto', name: 'Quarto' },
  { id: 'cozinha', name: 'Cozinha e jantar' },
  { id: 'banheiro', name: 'Banheiro' },
  { id: 'escritorio', name: 'Escritório' },
  { id: 'decoracao', name: 'Decoração' },
  { id: 'aberturas', name: 'Portas e janelas' },
];

const item = (id, cat, name, shape, w, d, h, price, color, extra = {}) =>
  ({ id, cat, name, shape, w, d, h, price, color, elev: 0, ...extra });

export const CATALOG = [
  // Sala
  item('sofa3', 'sala', 'Sofá 3 lugares', 'sofa', 2.1, 0.9, 0.85, 2800, '#8a9a8b'),
  item('sofa2', 'sala', 'Sofá 2 lugares', 'sofa', 1.6, 0.9, 0.85, 2100, '#8a9a8b'),
  item('sofaL', 'sala', 'Sofá de canto (chaise)', 'sofaL', 2.6, 1.6, 0.85, 4200, '#b7a690'),
  item('poltrona', 'sala', 'Poltrona', 'armchair', 0.8, 0.8, 0.85, 1200, '#c98b5e'),
  item('mesacentro', 'sala', 'Mesa de centro', 'table', 1.0, 0.6, 0.4, 650, '#9b7653'),
  item('mesalateral', 'sala', 'Mesa lateral redonda', 'roundtable', 0.5, 0.5, 0.55, 320, '#9b7653'),
  item('rack', 'sala', 'Rack de TV', 'cabinet', 1.8, 0.45, 0.55, 1100, '#6e5640'),
  item('painel', 'sala', 'Painel de TV', 'panel', 1.8, 0.05, 1.2, 900, '#6e5640', { elev: 0.55 }),
  item('tv55', 'sala', 'TV 55"', 'tv', 1.23, 0.08, 0.72, 3200, '#1d1d1f', { elev: 0.75 }),
  item('estante', 'sala', 'Estante', 'shelf', 0.8, 0.35, 1.8, 700, '#a27d58'),
  item('aparador', 'sala', 'Aparador', 'cabinet', 1.2, 0.4, 0.8, 900, '#a27d58'),
  item('tapete', 'sala', 'Tapete 2,00 × 1,40', 'rug', 2.0, 1.4, 0.01, 450, '#d8cbb3'),
  item('tapetegrande', 'sala', 'Tapete 3,00 × 2,00', 'rug', 3.0, 2.0, 0.01, 900, '#d8cbb3'),

  // Quarto
  item('camasolteiro', 'quarto', 'Cama de solteiro', 'bed', 0.98, 2.0, 0.5, 900, '#e9e4da'),
  item('camacasal', 'quarto', 'Cama de casal', 'bed', 1.48, 2.0, 0.55, 1600, '#e9e4da'),
  item('camaqueen', 'quarto', 'Cama queen', 'bed', 1.68, 2.1, 0.55, 2300, '#e9e4da'),
  item('camaking', 'quarto', 'Cama king', 'bed', 2.03, 2.1, 0.55, 3200, '#e9e4da'),
  item('criado', 'quarto', 'Criado-mudo', 'cabinet', 0.5, 0.4, 0.55, 350, '#a27d58'),
  item('guardaroupa', 'quarto', 'Guarda-roupa', 'wardrobe', 2.0, 0.6, 2.2, 2600, '#d9d2c5'),
  item('comoda', 'quarto', 'Cômoda', 'cabinet', 1.2, 0.5, 0.85, 1100, '#d9d2c5'),
  item('penteadeira', 'quarto', 'Penteadeira', 'table', 1.0, 0.45, 0.78, 800, '#d9d2c5'),
  item('berco', 'quarto', 'Berço', 'bed', 0.7, 1.3, 0.9, 1100, '#f2efe8'),

  // Cozinha e jantar
  item('mesa4', 'cozinha', 'Mesa de jantar 4 lugares', 'table', 1.2, 0.8, 0.76, 1200, '#9b7653'),
  item('mesa6', 'cozinha', 'Mesa de jantar 6 lugares', 'table', 1.6, 0.9, 0.76, 1900, '#9b7653'),
  item('mesaredonda', 'cozinha', 'Mesa redonda Ø1,00', 'roundtable', 1.0, 1.0, 0.76, 1100, '#9b7653'),
  item('cadeira', 'cozinha', 'Cadeira de jantar', 'chair', 0.45, 0.5, 0.9, 380, '#6e5640'),
  item('banqueta', 'cozinha', 'Banqueta alta', 'stool', 0.4, 0.4, 0.75, 290, '#2f2f2f'),
  item('geladeira', 'cozinha', 'Geladeira', 'fridge', 0.7, 0.75, 1.85, 4200, '#d7dadd'),
  item('fogao', 'cozinha', 'Fogão 4 bocas', 'stove', 0.55, 0.65, 0.9, 1300, '#d7dadd'),
  item('balcao', 'cozinha', 'Balcão inferior com pia', 'counter', 1.2, 0.6, 0.9, 1500, '#f0ede6'),
  item('gabinete', 'cozinha', 'Armário inferior', 'cabinet', 0.8, 0.6, 0.9, 800, '#f0ede6'),
  item('aereo', 'cozinha', 'Armário aéreo', 'cabinet', 1.2, 0.35, 0.7, 700, '#f0ede6', { elev: 1.5 }),
  item('ilha', 'cozinha', 'Ilha / bancada', 'cabinet', 1.6, 0.9, 0.9, 2800, '#e6e0d4'),

  // Banheiro
  item('vaso', 'banheiro', 'Vaso sanitário', 'toilet', 0.38, 0.65, 0.8, 700, '#ffffff'),
  item('lavatorio', 'banheiro', 'Gabinete com cuba', 'counter', 0.8, 0.45, 0.85, 900, '#f0ede6'),
  item('box', 'banheiro', 'Box de chuveiro', 'shower', 0.9, 0.9, 1.9, 1200, '#bcd6df'),
  item('banheira', 'banheiro', 'Banheira', 'bathtub', 1.6, 0.75, 0.55, 3500, '#ffffff'),
  item('espelho', 'banheiro', 'Espelho', 'frame', 0.6, 0.03, 0.8, 250, '#c9d8de', { elev: 1.0 }),

  // Escritório
  item('escrivaninha', 'escritorio', 'Escrivaninha', 'table', 1.2, 0.6, 0.75, 700, '#c4a57f'),
  item('mesaL', 'escritorio', 'Mesa em L', 'tableL', 1.5, 1.2, 0.75, 1400, '#c4a57f'),
  item('cadeiraesc', 'escritorio', 'Cadeira de escritório', 'officechair', 0.6, 0.6, 1.1, 950, '#2f2f2f'),
  item('arquivo', 'escritorio', 'Gaveteiro', 'cabinet', 0.4, 0.5, 0.65, 400, '#d9d2c5'),
  item('nicho', 'escritorio', 'Prateleira de parede', 'shelf', 1.0, 0.25, 0.3, 180, '#a27d58', { elev: 1.4 }),
  item('mesapc', 'escritorio', 'Mesa de PC / gamer', 'table', 1.36, 0.6, 0.75, 700, '#2f2f2f'),
  item('cadeiragamer', 'escritorio', 'Cadeira gamer', 'officechair', 0.7, 0.7, 1.3, 1300, '#2f2f2f'),
  item('gabinetepc', 'escritorio', 'Gabinete do PC', 'pc', 0.21, 0.45, 0.46, 400, '#1d1d1f'),
  item('monitor24', 'escritorio', 'Monitor 24"', 'monitor', 0.54, 0.19, 0.42, 800, '#1d1d1f', { elev: 0.75 }),
  item('monitor27', 'escritorio', 'Monitor 27"', 'monitor', 0.61, 0.22, 0.46, 1200, '#1d1d1f', { elev: 0.75 }),
  item('monitor34uw', 'escritorio', 'Monitor ultrawide 34" curvo', 'monitorc', 0.81, 0.25, 0.46, 2200, '#1d1d1f', { elev: 0.75 }),
  item('odysseyg5_27', 'escritorio', 'Samsung Odyssey G5 27" (curvo)', 'monitorc', 0.617, 0.273, 0.477, 1500, '#1d1d1f', { elev: 0.75 }),
  item('notebook', 'escritorio', 'Notebook aberto', 'laptop', 0.36, 0.25, 0.24, 3500, '#9aa0a6', { elev: 0.75 }),

  // Decoração
  item('planta', 'decoracao', 'Planta em vaso', 'plant', 0.5, 0.5, 1.2, 180, '#5f8a5a'),
  item('luminaria', 'decoracao', 'Luminária de chão', 'lamp', 0.4, 0.4, 1.6, 420, '#e7d7b4'),
  item('pendente', 'decoracao', 'Pendente', 'pendant', 0.4, 0.4, 0.3, 350, '#2f2f2f', { elev: 2.0 }),
  item('quadro', 'decoracao', 'Quadro', 'frame', 0.8, 0.03, 0.6, 300, '#c0663f', { elev: 1.4 }),
  item('cortina', 'decoracao', 'Cortina', 'curtain', 2.0, 0.1, 2.5, 600, '#efe7d8'),
  item('puff', 'decoracao', 'Puff', 'stool', 0.45, 0.45, 0.42, 250, '#c98b5e'),

  // Aberturas (encaixam na parede mais próxima)
  item('porta', 'aberturas', 'Porta 0,80', 'door', 0.8, 0.15, 2.1, 900, '#b08a62', { opening: true }),
  item('porta70', 'aberturas', 'Porta 0,70', 'door', 0.7, 0.15, 2.1, 850, '#b08a62', { opening: true }),
  item('portadupla', 'aberturas', 'Porta dupla 1,40', 'door2', 1.4, 0.15, 2.1, 1800, '#b08a62', { opening: true }),
  item('vao', 'aberturas', 'Vão livre', 'gap', 1.0, 0.15, 2.1, 0, '#ffffff', { opening: true }),
  item('janela', 'aberturas', 'Janela 1,20', 'window', 1.2, 0.15, 1.0, 1100, '#ffffff', { opening: true, elev: 1.1 }),
  item('janelagrande', 'aberturas', 'Janela 2,00', 'window', 2.0, 0.15, 1.2, 1700, '#ffffff', { opening: true, elev: 1.0 }),
  item('portajanela', 'aberturas', 'Porta-janela de correr', 'slider', 2.0, 0.15, 2.1, 2400, '#ffffff', { opening: true }),
];

export const CATALOG_BY_ID = new Map(CATALOG.map((c) => [c.id, c]));

export const FLOOR_SWATCHES = ['#c9a77c', '#a47b55', '#7a5a3f', '#d9d4cb', '#b9b3a9', '#8d8a85', '#e8e1d3', '#55504a'];
export const WALL_SWATCHES = ['#f4f1ea', '#ffffff', '#e8dfd0', '#d7cfc2', '#c7d3c4', '#c9d5de', '#e9c9b5', '#6f7d73'];

// Paletas de estilo: aplicam cores de piso, parede e um tom de destaque.
export const PALETTES = [
  { name: 'Escandinavo', floor: '#d9c4a0', wall: '#f6f4ef', accent: ['#e9e4da', '#c9b89e', '#8a9a8b', '#2f2f2f'] },
  { name: 'Industrial', floor: '#8d8a85', wall: '#d7cfc2', accent: ['#2f2f2f', '#7a5a3f', '#b5651d', '#a9a9a9'] },
  { name: 'Boho', floor: '#a47b55', wall: '#efe3d0', accent: ['#c0663f', '#d8a25e', '#5f8a5a', '#efe7d8'] },
  { name: 'Moderno', floor: '#d9d4cb', wall: '#ffffff', accent: ['#1d1d1f', '#6f7d73', '#c9d5de', '#e6e0d4'] },
  { name: 'Clássico', floor: '#7a5a3f', wall: '#e8dfd0', accent: ['#5b3a29', '#a88b5f', '#38506b', '#efe7d8'] },
  { name: 'Praia', floor: '#e8e1d3', wall: '#fbfaf6', accent: ['#7fa7b5', '#d6c6a5', '#ffffff', '#5f8a5a'] },
];

// Tipos de forma que o usuário pode escolher ao criar um móvel próprio.
export const SHAPES = [
  ['cabinet', 'Armário / caixa'], ['table', 'Mesa'], ['tableL', 'Mesa em L'], ['roundtable', 'Mesa redonda'],
  ['chair', 'Cadeira'], ['officechair', 'Cadeira de escritório'], ['stool', 'Banqueta / puff'],
  ['sofa', 'Sofá'], ['sofaL', 'Sofá de canto'], ['armchair', 'Poltrona'], ['bed', 'Cama'],
  ['wardrobe', 'Guarda-roupa'], ['shelf', 'Estante / prateleira'], ['counter', 'Balcão com pia'],
  ['monitor', 'Monitor reto'], ['monitorc', 'Monitor curvo'], ['tv', 'TV'], ['laptop', 'Notebook'], ['pc', 'Gabinete de PC'],
  ['fridge', 'Geladeira'], ['stove', 'Fogão'], ['lamp', 'Luminária de chão'], ['pendant', 'Pendente'],
  ['plant', 'Planta'], ['rug', 'Tapete'], ['frame', 'Quadro / espelho'], ['curtain', 'Cortina'], ['panel', 'Painel'],
  ['toilet', 'Vaso sanitário'], ['shower', 'Box'], ['bathtub', 'Banheira'],
];
export const SHAPE_IDS = new Set(SHAPES.map(([id]) => id));
