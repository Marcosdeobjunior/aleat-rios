// "Criar a partir de imagem": o Claude devolve um plano em operações simples
// (caixas, paredes, telhados, torres, aberturas) e este módulo converte em blocos.
// Sem dependência do navegador: testável no Node.
import { MATERIALS, MAT_INDEX } from './data/materials.js';
import { S } from './data/shapes.js';
import { encode, key, unkey } from './world.js';

export const MAX_CELLS = 300000;
const MAX_SIDE = 240;
const MAX_COORD = 1000; // blocos a partir da origem (a grade guarda até ±2048)
const MAX_WORK = 3000000; // limite de passos para nunca travar a página

// Rampas: lado alto em -z r0, +x r1, +z r2, -x r3. Canto externo: ápice -x-z r0, +x-z r1, +x+z r2, -x+z r3.
const HIGH = { '-z': 0, '+x': 1, '+z': 2, '-x': 3 };

const int = (v, d = 0) => (v !== null && v !== '' && Number.isFinite(+v) ? Math.round(+v) : d);
const coord = (v, d = 0) => Math.max(-MAX_COORD, Math.min(MAX_COORD, int(v, d)));
const clampSide = (v) => Math.max(1, Math.min(MAX_SIDE, int(v, 1)));
const vec3 = (a, d = [0, 0, 0]) => (Array.isArray(a) ? [coord(a[0], d[0]), coord(a[1], d[1]), coord(a[2], d[2])] : d);
const center2 = (a) => (Array.isArray(a) ? [a[0], a[1]].map((v) => Math.max(-MAX_COORD, Math.min(MAX_COORD, Number.isFinite(+v) ? +v : 0))) : [0, 0]);

function matIndex(id, kind = 'block') {
  if (MAT_INDEX.has(id)) return MAT_INDEX.get(id);
  return MAT_INDEX.get(kind === 'roof' ? 'roof_tiles' : 'regular_stone');
}

// Converte o plano em Map(chave -> código). Retorna { cells, warnings }.
export function planToCells(plan) {
  const cells = new Map();
  const warnings = [];
  const ops = Array.isArray(plan?.ops) ? plan.ops : [];
  let over = false, work = 0, tooMuch = false;
  // cada passo conta; passou do limite, as operações seguintes são ignoradas
  const step = () => { if (++work > MAX_WORK) { tooMuch = true; throw new Error('limite'); } };
  const put = (x, y, z, m, s = S.CUBE, r = 0) => {
    step();
    if (Math.abs(x) > MAX_COORD || Math.abs(y) > MAX_COORD || Math.abs(z) > MAX_COORD) return;
    if (cells.size >= MAX_CELLS && !cells.has(key(x, y, z))) { over = true; return; }
    cells.set(key(x, y, z), encode(m, s, r));
  };
  const del = (x, y, z) => { step(); cells.delete(key(x, y, z)); };

  ops.slice(0, 400).forEach((op, n) => {
    if (tooMuch) return;
    try {
      if (!op || typeof op !== 'object') throw new Error('formato inválido');
      const kind = op.op;
      if (kind === 'box' || kind === 'walls' || kind === 'cut') {
        const [x0, y0, z0] = vec3(op.from);
        const [w, h, d] = (Array.isArray(op.size) ? op.size : [1, 1, 1]).map(clampSide);
        const t = Math.max(1, int(op.t, 1));
        const m = matIndex(op.mat);
        if (kind === 'walls') {
          // só o contorno: não percorre o miolo vazio
          for (let x = x0; x < x0 + w; x++) for (let z = z0; z < z0 + d; z++) {
            if (!(x < x0 + t || x >= x0 + w - t || z < z0 + t || z >= z0 + d - t)) continue;
            for (let y = y0; y < y0 + h; y++) put(x, y, z, m);
          }
        } else for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) for (let z = z0; z < z0 + d; z++) {
          if (kind === 'cut') del(x, y, z); else put(x, y, z, m);
        }
      } else if (kind === 'block') {
        const [x, y, z] = vec3(op.at);
        const shape = { cube: S.CUBE, wedge: S.WEDGE, outer: S.OUTER, inner: S.INNER }[op.shape] ?? S.CUBE;
        put(x, y, z, matIndex(op.mat), shape, int(op.rot) & 3);
      } else if (kind === 'roof') {
        roof(op, put);
      } else if (kind === 'cylinder') {
        const [cx, cz] = center2(op.center);
        const r = Math.max(0.5, Math.min(MAX_SIDE / 2, +op.r || 2));
        const y0 = coord(op.y), h = clampSide(op.h), t = Math.max(1, int(op.t, 1));
        const m = matIndex(op.mat);
        for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) {
          const dist = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
          if (dist > r) continue;
          if (op.hollow && dist <= r - t) continue;
          for (let y = y0; y < y0 + h; y++) put(x, y, z, m);
        }
      } else if (kind === 'cone') {
        const [cx, cz] = center2(op.center);
        const r = Math.max(0.5, Math.min(MAX_SIDE / 2, +op.r || 2));
        const y0 = coord(op.y), h = op.h ? clampSide(op.h) : Math.ceil(r);
        const m = matIndex(op.mat, 'roof');
        for (let k = 0; k < h; k++) {
          const rk = r * (1 - k / h);
          if (rk < 0.35) break;
          for (let x = Math.floor(cx - rk); x <= Math.ceil(cx + rk); x++) for (let z = Math.floor(cz - rk); z <= Math.ceil(cz + rk); z++) {
            const dist = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
            if (dist <= rk) put(x, y0 + k, z, m);
          }
        }
      } else if (kind === 'stairs') {
        const [x0, y0, z0] = vec3(op.from);
        const w = clampSide(op.width || 2), n = clampSide(op.steps || 4);
        const dir = ['+x', '-x', '+z', '-z'].includes(op.dir) ? op.dir : '+z';
        const m = matIndex(op.mat);
        for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) {
          const [x, z] = dir === '+z' ? [x0 + j, z0 + i] : dir === '-z' ? [x0 + j, z0 - i] : dir === '+x' ? [x0 + i, z0 + j] : [x0 - i, z0 + j];
          for (let y = y0; y <= y0 + i; y++) put(x, y, z, m);
        }
      } else warnings.push(`Operação ${n + 1} desconhecida: ${String(kind).slice(0, 20)}`);
    } catch (e) {
      if (!tooMuch) warnings.push(`Operação ${n + 1} ignorada (${e.message})`);
    }
  });
  if (ops.length > 400) warnings.push('Só as primeiras 400 operações foram usadas.');
  if (tooMuch) warnings.push('Plano pesado demais: parte das operações foi ignorada.');
  if (over) warnings.push(`Plano grande demais: limitado a ${MAX_CELLS.toLocaleString('pt-BR')} blocos.`);
  return { cells, warnings };
}

// Telhados de 45° feitos de rampas, como as peças de telhado do jogo.
function roof(op, put) {
  const style = ['gable', 'hip', 'shed', 'flat', 'pyramid'].includes(op.style) ? op.style : 'gable';
  const [fx, fy, fz] = vec3(op.from);
  const size = Array.isArray(op.size) ? op.size : [4, 4];
  const W0 = clampSide(size[0]), D0 = clampSide(size[size.length === 3 ? 2 : 1]);
  const o = Math.max(0, Math.min(4, int(op.overhang, 1)));
  const thick = Math.max(1, Math.min(3, int(op.thick, 1)));
  const m = matIndex(op.mat, 'roof');
  const x0 = fx - o, z0 = fz - o, W = W0 + 2 * o, D = D0 + 2 * o, yb = fy - o;
  const endMat = op.endMat ? matIndex(op.endMat) : null;

  if (style === 'flat') {
    for (let x = fx; x < fx + W0; x++) for (let z = fz; z < fz + D0; z++) for (let t = 0; t < thick; t++) put(x, fy + t, z, m);
    return;
  }

  const column = (x, z, h, s, r) => {
    put(x, h, z, m, s, r);
    for (let t = 1; t <= thick; t++) if (h - t >= yb) put(x, h - t, z, m);
  };

  if (style === 'shed') {
    const dir = ['+x', '-x', '+z', '-z'].includes(op.high) ? op.high : '-z';
    for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
      const e = dir === '+x' ? i : dir === '-x' ? W - 1 - i : dir === '+z' ? j : D - 1 - j;
      column(x0 + i, z0 + j, yb + e, S.WEDGE, HIGH[dir]);
    }
    if (endMat != null) {
      // laterais triangulares do telhado de uma água
      for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
        const e = dir === '+x' ? i : dir === '-x' ? W - 1 - i : dir === '+z' ? j : D - 1 - j;
        const x = x0 + i, z = z0 + j;
        const side = dir === '+x' || dir === '-x' ? z === fz || z === fz + D0 - 1 : x === fx || x === fx + W0 - 1;
        if (side && x >= fx && x < fx + W0 && z >= fz && z < fz + D0) for (let y = fy; y < yb + e - thick; y++) put(x, y, z, endMat);
      }
    }
    return;
  }

  const ridgeX = style === 'gable' ? (op.ridge === 'z' ? false : op.ridge === 'x' ? true : W >= D) : null;

  // empenas (oitões) primeiro, o telhado por cima
  if (style === 'gable' && endMat != null) {
    for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
      const x = x0 + i, z = z0 + j;
      const end = ridgeX ? x === fx || x === fx + W0 - 1 : z === fz || z === fz + D0 - 1;
      if (!end || x < fx || x >= fx + W0 || z < fz || z >= fz + D0) continue;
      const e = ridgeX ? Math.min(j, D - 1 - j) : Math.min(i, W - 1 - i);
      for (let y = fy; y < yb + e - thick + 1; y++) put(x, y, z, endMat);
    }
  }

  for (let i = 0; i < W; i++) for (let j = 0; j < D; j++) {
    const x = x0 + i, z = z0 + j;
    const dx = Math.min(i, W - 1 - i), dz = Math.min(j, D - 1 - j);
    if (style === 'gable') {
      if (ridgeX) {
        const mid = j === D - 1 - j;
        column(x, z, yb + dz, mid ? S.CUBE : S.WEDGE, j < D - 1 - j ? HIGH['+z'] : HIGH['-z']);
      } else {
        const mid = i === W - 1 - i;
        column(x, z, yb + dx, mid ? S.CUBE : S.WEDGE, i < W - 1 - i ? HIGH['+x'] : HIGH['-x']);
      }
      continue;
    }
    // quatro águas / pirâmide
    const e = Math.min(dx, dz);
    const left = i < W - 1 - i, front = j < D - 1 - j;
    const midX = i === W - 1 - i, midZ = j === D - 1 - j;
    if (dx < dz) column(x, z, yb + e, midX ? S.CUBE : S.WEDGE, left ? HIGH['+x'] : HIGH['-x']);
    else if (dz < dx) column(x, z, yb + e, midZ ? S.CUBE : S.WEDGE, front ? HIGH['+z'] : HIGH['-z']);
    else if (midX || midZ) column(x, z, yb + e, S.CUBE, 0);
    else column(x, z, yb + e, S.OUTER, left && front ? 2 : !left && front ? 3 : !left && !front ? 0 : 1);
  }
}

// Desloca as células para começarem em (0,0,0) no canto e retorna as dimensões.
export function normalize(cells) {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const k of cells.keys()) { const p = unkey(k); for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); } }
  if (!cells.size) return { list: [], size: [0, 0, 0] };
  const list = [];
  for (const [k, v] of cells) { const [x, y, z] = unkey(k); list.push({ x: x - mn[0], y: y - Math.min(0, mn[1]), z: z - mn[2], v }); }
  return { list, size: [mx[0] - mn[0] + 1, mx[1] - Math.min(0, mn[1]) + 1, mx[2] - mn[2] + 1] };
}

const VIEW_LABEL = {
  front: 'FRENTE (vista de quem está em +z olhando para -z; esquerda da foto = -x, direita = +x)',
  right: 'LADO DIREITO (vista de +x olhando para -x; esquerda da foto = frente (z grande), direita = fundos (z = 0))',
  back: 'FUNDOS (vista de z negativo olhando para +z; esquerda da foto = +x, direita = -x)',
  left: 'LADO ESQUERDO (vista de -x olhando para +x; esquerda da foto = fundos (z = 0), direita = frente (z grande))',
  top: 'VISTA DE CIMA (topo da foto = fundos (z = 0), base da foto = frente (z grande), esquerda = -x)',
};

// Texto da área disponível (site vem de siteInfo() do main, em blocos de 0,5 m).
export function siteText(site) {
  if (!site) return '';
  const m = (b) => (b / 2).toLocaleString('pt-BR');
  const lines = ['', 'ÁREA DISPONÍVEL NO TERRENO'];
  if (site.sideB) {
    lines.push(`- A base fica dentro da área do Altar da Chama: um quadrado de ${site.sideB}×${site.sideB} blocos (${m(site.sideB)} × ${m(site.sideB)} m) em volta do altar, e só dá para construir até ${site.maxH} blocos (${m(site.maxH)} m) acima do chão do altar.`);
  } else lines.push('- Não há altar marcado na planta, então não há limite fixo de área; mesmo assim mantenha um tamanho razoável.');
  if (site.others.length) {
    lines.push(`- Já existem ${site.others.length} construção(ões) nesse terreno, que a nova NÃO pode ocupar:`);
    for (const o of site.others.slice(0, 20)) lines.push(`  - "${String(o.name).slice(0, 40)}": ${o.w}×${o.d} blocos de base, ${o.h} de altura.`);
  }
  const [fw, fd] = site.free;
  lines.push(`- O maior espaço livre contínuo tem ${fw}×${fd} blocos (${m(fw)} × ${m(fd)} m). A construção inteira, com beirais e escadas, DEVE caber nesse retângulo (pode girar: largura e profundidade podem trocar) e na altura máxima.`);
  lines.push('- Se a imagem ou o pedido indicar algo maior que isso, reduza a escala mantendo as proporções (ou simplifique partes) e diga isso em "assumptions". Este limite vale mais que a largura informada.');
  return lines.join('\n') + '\n';
}

export function buildPrompt({ views, notes, detail, widthM, prev, adjust, site }) {
  const mats = MATERIALS.map((m) => `${m.id} | ${m.pt} (${m.en}) | ${m.kind === 'roof' ? 'telhado' : 'bloco'} | cor ${m.base}`).join('\n');
  const imgs = views.map((v, i) => `Imagem ${i + 1}: ${VIEW_LABEL[v] || v}`).join('\n');
  const missing = ['front', 'right', 'back', 'left'].filter((v) => !views.includes(v));
  const textOnly = !views.length;
  return `${textOnly ? 'Você cria, a partir de uma descrição em texto, a planta de blocos de uma construção para o jogo Enshrouded. Invente os detalhes que faltarem no estilo do jogo (fantasia medieval) e liste as escolhas em "assumptions".' : 'Você converte imagens de uma construção numa planta de blocos para o jogo Enshrouded.'}

ESCALA DO JOGO
- 1 bloco = 0,5 m. Uma pessoa tem ~1,8 m (≈4 blocos).
- Paredes comuns: 1 bloco de espessura. Pé-direito típico de um andar: 5 a 6 blocos (2,5–3 m) incluindo o piso de 1 bloco.
- Porta: 2–3 blocos de largura × 4–5 de altura. Janela típica: 2×2 ou 2×3 blocos.
- Peças da marreta medem 4 blocos (2 m). Prefira medidas múltiplas de 2 ou 4 quando fizer sentido.
- Mantenha a construção dentro de 160×160×160 blocos.${widthM ? `\n- A frente da construção tem aproximadamente ${widthM} m de largura (≈ ${Math.round(widthM * 2)} blocos). Use isso como escala.` : ''}

COORDENADAS (em blocos, inteiros)
- x = largura (esquerda→direita para quem olha a FRENTE), y = altura (0 = chão), z = profundidade.
- Os FUNDOS ficam em z = 0 e a FRENTE no maior z (a fachada principal aponta para +z).

${textOnly ? 'SEM IMAGENS: monte a construção só pela descrição do usuário abaixo, com os quatro lados coerentes entre si.' : `IMAGENS RECEBIDAS
${imgs}
${missing.length ? `Lados sem imagem: ${missing.join(', ')}. Complete esses lados de forma coerente com o estilo (simetria, mesmos materiais, telhado contínuo, uma porta nos fundos se fizer sentido).` : 'Os quatro lados foram enviados: respeite cada um.'}`}

MATERIAIS (use só estes ids; escolha o mais parecido com a cor/textura da imagem; telhados com materiais de telhado)
${mats}

OPERAÇÕES (aplicadas em ordem; a última vence)
- {"op":"box","from":[x,y,z],"size":[w,h,d],"mat":"id"}  bloco maciço (pisos, fundações, lajes, vigas, chaminés).
- {"op":"walls","from":[x,y,z],"size":[w,h,d],"mat":"id","t":1}  só o contorno (paredes de um cômodo), espessura t.
- {"op":"cut","from":[x,y,z],"size":[w,h,d]}  remove blocos (portas, janelas, arcos, vãos).
- {"op":"roof","style":"gable|hip|shed|flat|pyramid","from":[x,y,z],"size":[w,d],"ridge":"x|z","high":"+x|-x|+z|-z","mat":"id","overhang":1,"thick":1,"endMat":"id"}
    telhado de 45° sobre a área [x..x+w-1]×[z..z+d-1], começando na altura y (normalmente o topo das paredes). gable = duas águas (ridge = eixo da cumeeira); hip = quatro águas; shed = uma água (high = lado alto); pyramid = quatro águas em base quadrada; flat = laje. endMat preenche os oitões/laterais (gable e shed). A altura do telhado é metade da menor largura.
- {"op":"cylinder","center":[cx,cz],"y":y,"r":raio,"h":altura,"mat":"id","hollow":true,"t":1}  torre redonda.
- {"op":"cone","center":[cx,cz],"y":y,"r":raio,"h":altura,"mat":"id"}  telhado cônico de torre.
- {"op":"stairs","from":[x,y,z],"width":2,"steps":5,"dir":"+z","mat":"id"}  escada maciça.
- {"op":"block","at":[x,y,z],"mat":"id","shape":"cube|wedge|outer|inner","rot":0}  detalhe pontual (rampa: rot 0 alta em -z, 1 em +x, 2 em +z, 3 em -x).

COMO MONTAR
1. Piso/fundação → paredes de cada andar → pisos intermediários → vãos (cut) para portas e janelas → telhados → detalhes (vigas, molduras, chaminé, luminárias, varandas, cercas).
2. Use materiais diferentes para destacar estrutura (vigas e cantos de madeira, base de pedra etc.) quando a imagem mostrar isso.
3. ${detail === 'simple' ? 'Nível SIMPLES: formas principais, no máximo ~40 operações.' : 'Nível DETALHADO: capture molduras, vigas aparentes, beirais, chaminés, varandas e janelas fiéis à imagem; até ~150 operações.'}
4. Se a imagem não for uma construção (personagem, objeto, paisagem), faça uma escultura/estrutura de blocos que a represente.
${siteText(site)}${notes ? `\nPEDIDO DO USUÁRIO: ${notes}\n` : ''}${prev ? `\nPLANO ATUAL (JSON):\n${JSON.stringify(prev)}\n\nAJUSTE PEDIDO: ${adjust}\nDevolva o plano COMPLETO já ajustado.\n` : ''}
RESPOSTA: só um objeto JSON, sem texto fora dele:
{"name":"nome curto","summary":"1-2 frases em português do que foi montado","assumptions":["o que você supôs sobre lados não vistos, escala etc."],"ops":[ ... ]}`;
}
