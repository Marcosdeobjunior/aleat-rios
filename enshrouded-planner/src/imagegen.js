// Janela "Criar a partir de imagem": envia as vistas ao Claude (capacidade `sample`
// do artifact) e aplica o plano devolvido como uma única ação (desfazível).
import { planToCells, normalize, buildPrompt } from './generator.js';
import { VOXEL_M as V } from './data/shapes.js';
import { withB, transformCells, findSpot, occupancy } from './buildings.js';

const SLOTS = [
  ['front', 'Frente'], ['right', 'Lado direito'], ['back', 'Fundos'], ['left', 'Lado esquerdo'], ['top', 'De cima'],
];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ERRORS = {
  not_granted: 'O uso do Claude não foi permitido nesta página.',
  sampling_disabled: 'O Claude não está disponível para esta conta.',
  rate_limited: 'Limite de uso do Claude atingido. Tente de novo mais tarde.',
  invalid_json: 'A resposta veio fora do formato esperado. Tente de novo (ou peça o nível Simples).',
  image_rejected: 'Uma das imagens não foi aceita. Use JPG, PNG, WebP ou GIF menores.',
  images_unavailable: 'Esta visualização não consegue enviar imagens ao Claude.',
  refused: 'O Claude recusou este pedido. Tente outra imagem ou descrição.',
  prompt_too_large: 'O pedido ficou grande demais. Tente o nível Simples.',
  empty_completion: 'O Claude não devolveu nada. Tente de novo.',
  session_expired: 'Sua sessão expirou: entre de novo no Claude.',
  cancelled: 'Cancelado.',
};

export function initImageGen(app) {
  const { $, world, view, state, openModal, flash } = app;
  const gen = {
    files: {}, urls: {}, notes: '', detail: 'detailed', widthM: '', place: 'new',
    busy: false, ctl: null, last: null, lastInfo: null, status: '', chars: 0, started: 0, adjust: '',
    sample: null, limits: null, ready: false, mode: 'image',
  };

  const isOpen = () => !$('modal').hidden && $('modal').dataset.kind === 'image';
  const canImages = () => !!gen.limits?.images;
  const maxImages = () => gen.limits?.images?.maxCount ?? 5;

  // a capacidade só existe quando a página é aberta pelo Claude
  (async () => {
    try {
      gen.sample = window.claude ? await window.claude.use('sample') : null;
      if (gen.sample) gen.limits = await gen.sample.limits().catch(() => null);
    } catch { gen.sample = null; }
    gen.ready = true;
    if (isOpen()) render();
  })();

  function setStatus(text, cls = '') { gen.status = text; gen.statusCls = cls; if (isOpen()) { const el = $('genStatus'); el.innerHTML = text; el.className = 'info ' + cls; } }

  function slotHtml([id, label]) {
    const url = gen.urls[id];
    return `<label class="slot${url ? ' has' : ''}" data-view="${id}">
      ${url ? `<img src="${url}" alt="">` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 17l5-5 4 4 3-3 4 4M4 5h16v14H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`}
      <span class="lbl"><b>${label}</b>${url ? '' : '<br>clique ou solte'}</span>
      <input type="file" accept="${(gen.limits?.images?.mediaTypes || ['image/jpeg', 'image/png', 'image/webp', 'image/gif']).join(',')}" aria-label="Imagem: ${label}">
      ${url ? `<button class="x" data-clear="${id}" aria-label="Remover imagem ${label}">×</button>` : ''}
    </label>`;
  }

  function resultHtml() {
    if (!gen.lastInfo) return '';
    const i = gen.lastInfo;
    return `<div class="result">
      <h3>${esc(i.name)}</h3>
      <div>${esc(i.summary)}</div>
      <ul>${i.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
      <label class="field">Quer mudar algo? Descreva o ajuste
        <textarea id="genAdjust" rows="2" placeholder="Ex.: deixe a torre mais alta e troque o telhado por palha">${esc(gen.adjust)}</textarea>
      </label>
      <div class="saverow"><button id="genAdjustGo" ${gen.busy || !gen.sample ? 'disabled' : ''}>Aplicar ajuste</button></div>
    </div>`;
  }

  function render() {
    $('modal').dataset.kind = 'image';
    document.querySelector('#modal .card').classList.add('wide');
    const unavailable = gen.ready && !gen.sample;
    const noImg = gen.ready && gen.sample && !canImages();
    const text = gen.mode === 'text';
    $('modalTitle').textContent = text ? 'Criar a partir de texto' : 'Criar a partir de imagem';
    $('modalBody').innerHTML = `
      <div class="seg small" id="genMode"><button data-m="image" class="${text ? '' : 'on'}">Com imagem</button><button data-m="text" class="${text ? 'on' : ''}">Só texto</button></div>
      <p>${text ? 'Descreva a construção que você quer (tipo, tamanho, andares, materiais, estilo). O Claude monta a planta com blocos de 0,5 m e os materiais do jogo, e inventa no mesmo estilo o que você não disser.' : 'Coloque de 1 a 4 vistas da construção (fotos, prints do jogo, desenhos). O Claude analisa e monta a planta com blocos de 0,5 m e os materiais do jogo. Os lados sem imagem ele completa no mesmo estilo.'}</p>
      <p class="info">${esc(areaLine())}</p>
      ${!gen.ready ? '<p class="info">Conectando ao Claude…</p>' : ''}
      ${unavailable ? '<p class="info bad">Esta função só funciona com a planta aberta pelo Claude (claude.ai). Aqui você ainda pode colar um plano em JSON, no fim desta janela.</p>' : ''}
      ${noImg && !text ? '<p class="info bad">Esta visualização não consegue enviar imagens. Use "Só texto".</p>' : ''}
      ${text ? '' : `<div class="views">${SLOTS.map(slotHtml).join('')}</div>`}
      <label class="field">${text ? 'Descrição da construção' : 'Detalhes (opcional)'}
        <textarea id="genNotes" rows="${text ? 5 : 2}" placeholder="${text ? 'Ex.: torre de vigia de pedra com 3 andares, escada interna, telhado cônico de telha escura e uma varanda de madeira no topo' : 'Ex.: casa de 2 andares, base de pedra, telhado de palha'}">${esc(gen.notes)}</textarea>
      </label>
      <div class="genrow">
        <label class="field">${text ? 'Largura (m, opcional)' : 'Largura da frente (m, opcional)'}<input id="genWidth" type="number" min="1" max="80" step="0.5" value="${esc(gen.widthM)}"></label>
        <label class="field">Nível de detalhe<select id="genDetail"><option value="detailed">Detalhado</option><option value="simple">Simples (mais rápido)</option></select></label>
        <label class="field">Ao gerar<select id="genPlace"><option value="new">Nova construção, num espaço livre</option><option value="replace">Substituir "${esc(app.bName(state.activeB))}"</option></select></label>
      </div>
      <div class="saverow">
        <button class="primary" id="genGo" ${gen.busy || !gen.sample ? 'disabled' : ''}>${text ? 'Criar construção' : 'Gerar planta'}</button>
        <button id="genStop" ${gen.busy ? '' : 'hidden'}>Parar</button>
      </div>
      <p id="genStatus" class="info ${gen.statusCls || ''}">${gen.status}</p>
      <div id="genResult">${resultHtml()}</div>
      <details><summary>Colar plano em JSON</summary>
        <textarea id="genJson" rows="5" placeholder='{"name":"...","ops":[{"op":"box","from":[0,0,0],"size":[8,1,8],"mat":"regular_stone"}]}'></textarea>
        <button id="genJsonGo" ${gen.busy ? 'disabled' : ''}>Aplicar JSON</button>
      </details>`;
    $('genDetail').value = gen.detail;
    $('genPlace').value = gen.place;
    bind();
  }

  function areaLine() {
    const site = app.siteInfo(gen.place === 'replace' ? state.activeB : null);
    const m = (b) => (b / 2).toLocaleString('pt-BR');
    const [fw, fd] = site.free;
    return (site.sideB ? `Área do altar: ${m(site.sideB)} × ${m(site.sideB)} m, até ${m(site.maxH)} m de altura. ` : 'Sem altar na planta: a área não tem limite fixo. ')
      + (site.others.length ? `${site.others.length} construção(ões) já ocupam o terreno. ` : '')
      + `Maior espaço livre: ${m(fw)} × ${m(fd)} m. O Claude vai fazer a construção caber nele.`;
  }

  function setFile(id, file) {
    if (gen.urls[id]) URL.revokeObjectURL(gen.urls[id]);
    if (file) { gen.files[id] = file; gen.urls[id] = URL.createObjectURL(file); } else { delete gen.files[id]; delete gen.urls[id]; }
    render();
  }

  function bind() {
    for (const b of document.querySelectorAll('#genMode button')) b.onclick = () => { if (gen.mode !== b.dataset.m) { gen.mode = b.dataset.m; render(); } };
    for (const slot of document.querySelectorAll('#modalBody .slot')) {
      const id = slot.dataset.view;
      slot.querySelector('input').onchange = (e) => { const f = e.target.files[0]; if (f) setFile(id, f); };
      slot.ondragover = (e) => { e.preventDefault(); slot.classList.add('drag'); };
      slot.ondragleave = () => slot.classList.remove('drag');
      slot.ondrop = (e) => { e.preventDefault(); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/')); if (f) setFile(id, f); };
    }
    for (const b of document.querySelectorAll('#modalBody [data-clear]')) b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); setFile(b.dataset.clear, null); };
    $('genNotes').oninput = (e) => (gen.notes = e.target.value);
    $('genWidth').oninput = (e) => (gen.widthM = e.target.value);
    $('genDetail').onchange = (e) => (gen.detail = e.target.value);
    $('genPlace').onchange = (e) => { gen.place = e.target.value; render(); };
    $('genGo').onclick = () => run();
    $('genStop').onclick = () => gen.ctl?.abort();
    if ($('genAdjust')) {
      $('genAdjust').oninput = (e) => (gen.adjust = e.target.value);
      $('genAdjustGo').onclick = () => { if (gen.adjust.trim()) run(gen.adjust.trim()); };
    }
    $('genJsonGo').onclick = () => {
      let plan;
      try { plan = JSON.parse($('genJson').value); } catch { return setStatus('JSON inválido.', 'bad'); }
      apply(plan);
    };
  }

  async function run(adjust) {
    // no modo texto as imagens carregadas antes ficam de fora
    const views = gen.mode === 'text' ? [] : SLOTS.map(([id]) => id).filter((id) => gen.files[id]);
    if (!adjust && !views.length && !gen.notes.trim()) return setStatus(gen.mode === 'text' ? 'Descreva a construção que você quer.' : 'Coloque pelo menos uma imagem (ou use "Só texto").', 'bad');
    if (views.length && !canImages()) return setStatus('Esta visualização não consegue enviar imagens.', 'bad');
    if (views.length > maxImages()) return setStatus(`Use no máximo ${maxImages()} imagens.`, 'bad');
    gen.busy = true;
    gen.ctl = new AbortController();
    gen.started = Date.now();
    gen.chars = 0;
    render();
    const timer = setInterval(() => {
      const s = Math.round((Date.now() - gen.started) / 1000);
      setStatus(`<span class="spin"></span>${gen.chars ? `Montando a planta… ${gen.chars.toLocaleString('pt-BR')} caracteres recebidos` : adjust ? 'Ajustando a planta…' : views.length ? 'Analisando as imagens…' : 'Planejando a construção…'} (${s} s). Costuma levar de 1 a 3 minutos.`);
    }, 500);
    try {
      const prompt = buildPrompt({
        views, notes: gen.notes.trim(), detail: gen.detail, widthM: +gen.widthM || null,
        prev: adjust ? gen.last : null, adjust,
        site: app.siteInfo(adjust ? gen.bid : gen.place === 'replace' ? state.activeB : null),
      });
      const opts = { modelTier: 'complex', signal: gen.ctl.signal, cache: false, onText: ({ text }) => { gen.chars = text.length; } };
      if (views.length) opts.images = views.map((id) => gen.files[id]);
      const plan = await gen.sample.json(prompt, opts);
      clearInterval(timer);
      apply(plan, !!adjust);
      if (adjust) gen.adjust = '';
    } catch (e) {
      clearInterval(timer);
      const msg = ERRORS[e?.code] || 'Não deu certo desta vez. Tente de novo.';
      setStatus(msg, e?.code === 'cancelled' ? '' : 'bad');
      if (!isOpen() && e?.code !== 'cancelled') flash(msg);
    } finally {
      gen.busy = false;
      gen.ctl = null;
      if (isOpen()) render();
    }
  }

  function apply(plan, isAdjust = false) {
    const { cells, warnings } = planToCells(plan);
    if (!cells.size) return setStatus('O plano veio sem blocos. Tente de novo com mais detalhes.', 'bad');
    const { list, size } = normalize(cells);
    const name = String(plan?.name || 'Construção gerada').slice(0, 60);
    // em qual construção entra: a do ajuste, a selecionada (substituir) ou uma nova
    let bid = isAdjust && state.buildings.some((b) => b.id === gen.bid) ? gen.bid : !isAdjust && gen.place === 'replace' ? state.activeB : null;
    const old = bid ? app.cellsOfBuilding(bid) : [];
    const site = app.siteInfo(bid);
    const edits = old.map((c) => ({ x: c.x, y: c.y, z: c.z, v: undefined }));
    // onde colocar: no lugar da antiga (se couber), senão no espaço livre mais perto do altar
    let cellsL = list, w = size[0], d = size[2];
    const fits = (x, z, ww, dd) => {
      const i = x - site.occ.x0, j = z - site.occ.z0;
      return i >= 0 && j >= 0 && i + ww <= site.occ.w && j + dd <= site.occ.d && !site.occ.busy(i, j, ww, dd);
    };
    let spot = null, rotated = false, outside = false;
    if (old.length) {
      const mx = Math.min(...old.map((c) => c.x)), mz = Math.min(...old.map((c) => c.z));
      if (fits(mx, mz, w, d)) spot = [mx, mz];
    }
    const near = old.length ? [old[0].x, old[0].z] : site.near;
    spot = spot || findSpot(site.occ, [w, d], near) || findSpot(site.occ, [w, d], near, { gap: 0, step: 1 });
    if (!spot && w !== d) { // tenta girada 90°
      const s2 = findSpot(site.occ, [d, w], near) || findSpot(site.occ, [d, w], near, { gap: 0, step: 1 });
      if (s2) { spot = s2; rotated = true; cellsL = transformCells(list, 1); [w, d] = [d, w]; }
    }
    if (!spot) { // não coube: põe ao lado da área, fora dela
      outside = true;
      const cols = [];
      for (const [k, v] of world.cells) { const [x, , z] = app.unkey(k); if (!bid || (v >>> 15) !== bid) cols.push([x, z]); }
      const big = occupancy({ x0: site.near[0] - 300, z0: site.near[1] - 300, w: 600, d: 600 }, cols);
      spot = findSpot(big, [w, d], site.near) || [site.near[0] + 300, site.near[1]];
    }
    if (!bid) bid = app.newBuilding(name);
    const oy = site.baseY;
    for (const c of cellsL) edits.push({ x: c.x + spot[0], y: c.y + oy, z: c.z + spot[1], v: withB(c.v, bid) });
    world.apply(edits);
    state.activeB = bid;
    gen.bid = bid;
    gen.last = plan;
    const notes = [];
    if (rotated) notes.push('Girei a construção 90° para caber no espaço livre.');
    if (outside) notes.push('Não coube no espaço livre da área do altar: ficou ao lado, fora da área. Libere espaço ou suba o nível do altar e use "Mover".');
    if (site.maxH && size[1] > site.maxH) notes.push(`A altura (${size[1] * V} m) passa do limite da área do altar (${site.maxH * V} m acima do altar).`);
    gen.lastInfo = {
      name,
      summary: String(plan?.summary || '').slice(0, 600),
      notes: [
        `${list.length.toLocaleString('pt-BR')} blocos · ${w * V} × ${d * V} m de base · ${size[1] * V} m de altura`,
        ...notes,
        ...(Array.isArray(plan?.assumptions) ? plan.assumptions.slice(0, 8).map((a) => String(a).slice(0, 300)) : []),
        ...warnings,
      ],
    };
    app.refreshBuildings();
    setStatus(outside ? 'Pronto, mas fora da área do altar (veja abaixo). Ctrl+Z desfaz.' : 'Pronto. Ctrl+Z desfaz tudo de uma vez.', outside ? 'bad' : 'ok');
    view.frame({ min: [spot[0], oy, spot[1]], max: [spot[0] + w, oy + size[1], spot[1] + d] });
    flash(`Construção gerada: ${name}`);
    if (isOpen()) render();
  }

  return {
    open: (mode) => { if (mode) gen.mode = mode; $('modal').hidden = false; render(); },
    // outro projeto foi aberto: cancela a geração em andamento e esquece a anterior
    reset: () => { gen.ctl?.abort(); gen.bid = null; gen.last = null; gen.lastInfo = null; gen.status = ''; },
  };
}
