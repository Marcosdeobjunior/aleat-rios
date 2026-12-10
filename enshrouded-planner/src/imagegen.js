// Janela "Criar a partir de imagem": envia as vistas ao Claude (capacidade `sample`
// do artifact) e aplica o plano devolvido como uma única ação (desfazível).
import { planToCells, normalize, buildPrompt } from './generator.js';
import { VOXEL_M as V } from './data/shapes.js';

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
    files: {}, urls: {}, notes: '', detail: 'detailed', widthM: '', place: 'replace',
    busy: false, ctl: null, last: null, lastInfo: null, status: '', chars: 0, started: 0, adjust: '',
    sample: null, limits: null, ready: false,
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
    $('modalTitle').textContent = 'Criar a partir de imagem';
    $('modalBody').innerHTML = `
      <p>Coloque de 1 a 4 vistas da construção (fotos, prints do jogo, desenhos). O Claude analisa e monta a planta com blocos de 0,5 m e os materiais do jogo. Os lados sem imagem ele completa no mesmo estilo.</p>
      ${!gen.ready ? '<p class="info">Conectando ao Claude…</p>' : ''}
      ${unavailable ? '<p class="info bad">Esta função só funciona com a planta aberta pelo Claude (claude.ai). Aqui você ainda pode colar um plano em JSON, no fim desta janela.</p>' : ''}
      ${noImg ? '<p class="info bad">Esta visualização não consegue enviar imagens. Descreva a construção no campo de detalhes.</p>' : ''}
      <div class="views">${SLOTS.map(slotHtml).join('')}</div>
      <label class="field">Detalhes (opcional)
        <textarea id="genNotes" rows="2" placeholder="Ex.: casa de 2 andares, base de pedra, telhado de palha">${esc(gen.notes)}</textarea>
      </label>
      <div class="genrow">
        <label class="field">Largura da frente (m, opcional)<input id="genWidth" type="number" min="1" max="80" step="0.5" value="${esc(gen.widthM)}"></label>
        <label class="field">Nível de detalhe<select id="genDetail"><option value="detailed">Detalhado</option><option value="simple">Simples (mais rápido)</option></select></label>
        <label class="field">Ao gerar<select id="genPlace"><option value="replace">Substituir a planta</option><option value="add">Adicionar no centro da vista</option></select></label>
      </div>
      <div class="saverow">
        <button class="primary" id="genGo" ${gen.busy || !gen.sample ? 'disabled' : ''}>Gerar planta</button>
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

  function setFile(id, file) {
    if (gen.urls[id]) URL.revokeObjectURL(gen.urls[id]);
    if (file) { gen.files[id] = file; gen.urls[id] = URL.createObjectURL(file); } else { delete gen.files[id]; delete gen.urls[id]; }
    render();
  }

  function bind() {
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
    $('genPlace').onchange = (e) => (gen.place = e.target.value);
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
    const views = SLOTS.map(([id]) => id).filter((id) => gen.files[id]);
    if (!adjust && !views.length && !gen.notes.trim()) return setStatus('Coloque pelo menos uma imagem (ou descreva a construção nos detalhes).', 'bad');
    if (views.length && !canImages()) return setStatus('Esta visualização não consegue enviar imagens.', 'bad');
    if (views.length > maxImages()) return setStatus(`Use no máximo ${maxImages()} imagens.`, 'bad');
    gen.busy = true;
    gen.ctl = new AbortController();
    gen.started = Date.now();
    gen.chars = 0;
    render();
    const timer = setInterval(() => {
      const s = Math.round((Date.now() - gen.started) / 1000);
      setStatus(`<span class="spin"></span>${gen.chars ? `Montando a planta… ${gen.chars.toLocaleString('pt-BR')} caracteres recebidos` : adjust ? 'Ajustando a planta…' : 'Analisando as imagens…'} (${s} s). Costuma levar de 1 a 3 minutos.`);
    }, 500);
    try {
      const prompt = buildPrompt({
        views, notes: gen.notes.trim(), detail: gen.detail, widthM: +gen.widthM || null,
        prev: adjust ? gen.last : null, adjust,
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
    const edits = [];
    let ox, oy, oz;
    if (isAdjust && gen.placed) {
      // ajuste: troca só o que foi gerado antes, no mesmo lugar
      [ox, oy, oz] = gen.placed.origin;
      // só apaga o que ainda é exatamente o bloco gerado (nada do que você mudou depois)
      for (const k of gen.placed.keys) if (world.get(k.x, k.y, k.z) === k.v) edits.push({ x: k.x, y: k.y, z: k.z, v: undefined });
    } else if (gen.place === 'replace') {
      ox = -Math.floor(size[0] / 2); oy = 0; oz = -Math.floor(size[2] / 2);
      for (const k of world.cells.keys()) { const [x, y, z] = app.unkey(k); edits.push({ x, y, z, v: undefined }); }
    } else {
      const t = state.cam === 'top' ? view.topControls.target : view.controls.target;
      ox = Math.floor(t.x / V) - Math.floor(size[0] / 2); oy = state.floor * state.floorH; oz = Math.floor(t.z / V) - Math.floor(size[2] / 2);
    }
    const keys = [];
    for (const c of list) { const p = { x: c.x + ox, y: c.y + oy, z: c.z + oz, v: c.v }; keys.push(p); edits.push(p); }
    world.apply(edits);
    gen.placed = { origin: [ox, oy, oz], keys };
    gen.last = plan;
    const name = String(plan?.name || 'Construção gerada').slice(0, 80);
    gen.lastInfo = {
      name,
      summary: String(plan?.summary || '').slice(0, 600),
      notes: [
        `${list.length.toLocaleString('pt-BR')} blocos · ${size[0] * V} × ${size[2] * V} m de base · ${size[1] * V} m de altura`,
        ...(Array.isArray(plan?.assumptions) ? plan.assumptions.slice(0, 8).map((a) => String(a).slice(0, 300)) : []),
        ...warnings,
      ],
    };
    if (gen.place === 'replace' && !isAdjust) app.setName(name);
    setStatus('Pronto. Ctrl+Z desfaz tudo de uma vez.', 'ok');
    view.frame(world.bounds());
    flash(`Planta gerada: ${name}`);
    if (isOpen()) render();
  }

  return {
    open: () => { $('modal').hidden = false; render(); },
    // outro projeto foi aberto: cancela a geração em andamento e esquece a anterior
    reset: () => { gen.ctl?.abort(); gen.placed = null; gen.last = null; gen.lastInfo = null; gen.status = ''; },
  };
}
