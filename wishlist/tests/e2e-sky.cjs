// Checagem visual e de comportamento do céu de desejos (fora do `npm test`).
// Uso: em wishlist/, `python3 -m http.server 8765 &` e depois `node tests/e2e-sky.cjs [pasta-dos-prints]`.
const { chromium } = require('playwright');

const URL = process.env.SKY_URL || 'http://localhost:8765/';
const SHOTS = process.argv[2] || null;

(async () => {
  const errs = [];
  const fail = (msg) => errs.push(msg);
  const check = (cond, msg) => { if (!cond) fail(msg); };

  const browser = await chromium.launch();
  const watch = (page) => {
    page.on('pageerror', (e) => fail(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      // Fontes do Google podem não carregar sem rede; o resto conta como erro.
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fail(`console: ${m.text()}`);
    });
    page.on('response', (r) => {
      if (r.url().startsWith(URL) && r.status() >= 400) fail(`HTTP ${r.status()} ${r.url()}`);
    });
  };

  // ---------- Computador ----------
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  watch(page);
  await page.goto(URL);
  await page.waitForSelector('#sky .star', { timeout: 5000 }).catch(() => fail('nenhuma .star apareceu'));

  const nStars = await page.locator('#sky .star').count();
  const nConst = await page.locator('#sky .cstar').count();
  check(nStars === 3, `esperava 3 .star, veio ${nStars}`);
  check(nConst === 1, `esperava 1 estrela na constelação, veio ${nConst}`);

  if (nStars) {
    const first = page.locator('#sky .star').first();
    const attrs = await first.evaluate((el) => ({
      tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role'), aria: el.getAttribute('aria-label'),
      x: el.dataset.x, y: el.dataset.y,
    }));
    check(attrs.tabindex === '0' && attrs.role === 'button', 'estrela sem tabindex=0/role=button');
    check(/^.+, (R\$\s?[\d.,]+|sem preço), \d+% guardado/.test(attrs.aria || ''), `aria-label fora do formato: ${attrs.aria}`);
    check(attrs.x && attrs.y, 'estrela sem data-x/data-y');

    // Clique abre o painel com o cartão.
    await first.click();
    await page.waitForTimeout(250);
    check(await page.locator('#wish-panel').isVisible(), 'painel não abriu no clique');
    check(await page.locator('#wish-panel .card').count() === 1, 'painel sem .card');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/sky-desktop-panel.png` });
    await page.locator('#wish-panel [data-panel-close]').click();
    await page.waitForTimeout(150);
    check(!(await page.locator('#wish-panel').isVisible()), 'painel não fechou no botão de fechar');
  }

  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sky-desktop.png` });

  // Filtro por tag apaga as outras estrelas.
  await page.locator('#tags [data-tag="viagem"]').click();
  await page.waitForTimeout(150);
  const lit = await page.locator('#sky .star:not(.dimmed)').count();
  check(lit === 1, `com #viagem esperava 1 estrela acesa, veio ${lit}`);
  const dim = page.locator('#sky .star.dimmed').first();
  if (await dim.count()) {
    const dimAttrs = await dim.evaluate((el) => ({ t: el.getAttribute('tabindex'), d: el.getAttribute('aria-disabled') }));
    check(dimAttrs.t === '-1' && dimAttrs.d === 'true', `estrela apagada ainda recebe foco: ${JSON.stringify(dimAttrs)}`);
    await dim.click({ force: true });
    await page.waitForTimeout(200);
    check(!(await page.locator('#wish-panel').isVisible()), 'clicar numa estrela apagada abriu o painel');
  } else fail('nenhuma estrela apagada com #viagem');

  // Excluir pelo painel fecha o painel.
  const viagem = page.locator('#sky .star:not(.dimmed)').first();
  if (await viagem.count()) {
    await viagem.click();
    await page.waitForTimeout(200);
    check(await page.locator('#wish-panel').isVisible(), 'painel não abriu na estrela filtrada');
    await page.locator('#wish-panel [data-action="delete"]').click();
    await page.waitForTimeout(700);
    check(!(await page.locator('#wish-panel').isVisible()), 'painel continuou aberto depois de excluir');
    check(await page.locator('#sky .star').count() === 2, 'estrela excluída continua no céu');
  }

  // Estrela selecionada que some com a busca fecha o painel.
  await page.locator('#sky .star').first().click();
  await page.waitForTimeout(200);
  await page.fill('#q', 'zzzz-nada');
  await page.waitForTimeout(400);
  check(!(await page.locator('#wish-panel').isVisible()), 'painel continuou aberto com a estrela fora do filtro');
  await page.fill('#q', '');
  await page.waitForTimeout(400);

  // Céu → Lista.
  await page.locator('#view [data-view="list"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('#grid .card').first().isVisible().catch(() => false), '#grid .card não ficou visível na Lista');
  check(!(await page.locator('#sky').isVisible()), '#sky continua visível na Lista');
  const savedView = await page.evaluate(() => JSON.parse(localStorage.getItem('desejario:prefs') || '{}').view);
  check(savedView === 'list', `prefs.view não foi salvo (${savedView})`);
  await page.locator('#view [data-view="sky"]').click();
  await page.waitForTimeout(300);
  check(await page.locator('#sky').isVisible(), '#sky não voltou');

  // Lista nova e vazia: estado vazio por cima do céu.
  await page.locator('#btn-new-list').click();
  await page.fill('#form-list [name="name"]', 'Vazia');
  await page.locator('#form-list [type="submit"]').click();
  await page.waitForTimeout(500);
  check(await page.locator('#empty').isVisible(), '#empty não apareceu na lista vazia');
  check(await page.locator('#sky').isVisible(), 'o céu sumiu na lista vazia');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sky-desktop-empty.png` });
  await page.locator('#lists [data-list]').first().click();
  await page.waitForTimeout(400);

  // Teclado: Tab até uma estrela e Enter.
  await page.locator('#hero-name').click();
  let onStar = false;
  for (let k = 0; k < 40 && !onStar; k++) {
    await page.keyboard.press('Tab');
    onStar = await page.evaluate(() => document.activeElement?.classList?.contains('star'));
  }
  check(onStar, 'Tab não chegou numa estrela');
  if (onStar) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    check(await page.locator('#wish-panel').isVisible(), 'Enter na estrela não abriu o painel');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    check(!(await page.locator('#wish-panel').isVisible()), 'Escape não fechou o painel');
    const back = await page.evaluate(() => document.activeElement?.classList?.contains('star'));
    check(back, 'o foco não voltou para a estrela ao fechar');
  }

  // Lista compartilhada (só leitura): céu e painel funcionam, sem ações.
  await page.locator('#btn-share').click();
  await page.waitForTimeout(200);
  const shareUrl = await page.inputValue('#share-url');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const ro = await ctx.newPage();
  watch(ro);
  await ro.goto(shareUrl);
  await ro.waitForSelector('#sky .star', { timeout: 5000 }).catch(() => fail('céu vazio na lista compartilhada'));
  await ro.locator('#sky .star').first().click();
  await ro.waitForTimeout(250);
  check(await ro.locator('#wish-panel').isVisible(), 'painel não abriu na lista compartilhada');
  check(!(await ro.locator('#wish-panel .card-actions').isVisible().catch(() => false)), 'ações visíveis na lista compartilhada');

  // Todos conquistados: o aviso aparece, mas as estrelas da constelação seguem clicáveis.
  for (let k = 0; k < 10 && await page.locator('#sky .star').count(); k++) {
    await page.locator('#sky .star').first().click();
    await page.waitForTimeout(200);
    await page.locator('#wish-panel [data-action="toggle"]').click();
    await page.waitForSelector('#sky .shoot', { state: 'detached' }).catch(() => {});
    await page.waitForTimeout(100);
    if (await page.locator('#wish-panel').isVisible()) await page.locator('#wish-panel [data-panel-close]').click();
    await page.waitForTimeout(150);
  }
  check(await page.locator('#sky .star').count() === 0, 'ainda há desejos não conquistados');
  check(await page.locator('#empty').isVisible(), '#empty não apareceu com tudo conquistado');
  const nC = await page.locator('#sky .cstar').count();
  check(nC === 3, `esperava 3 .cstar com tudo conquistado, veio ${nC}`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/sky-desktop-done.png` });
  await page.locator('#sky .cstar').first().click({ timeout: 3000 }).catch(() => fail('a .cstar está tampada (clique interceptado)'));
  await page.waitForTimeout(250);
  check(await page.locator('#wish-panel').isVisible(), 'clicar numa .cstar com tudo conquistado não abriu o painel');
  await ctx.close();

  // ---------- Estrela cadente ao conquistar ----------
  const sctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1 });
  const sp = await sctx.newPage();
  sp.setDefaultTimeout(5000);
  watch(sp);
  await sp.goto(URL);
  await sp.waitForSelector('#sky .star');
  check(await sp.locator('#sky .cstar').count() === 1, 'cadente: esperava 1 .cstar no início');
  await sp.locator('#sky .star').first().click();
  await sp.waitForTimeout(250);
  await sp.locator('#wish-panel [data-action="toggle"]').click();
  await sp.waitForSelector('#sky .shoot').catch(() => fail('cadente: .shoot não apareceu durante a animação'));
  check(await sp.locator('#sky .shoot').count() === 1, 'cadente: esperava exatamente 1 .shoot');
  // O estado já está salvo e desenhado: o destino fica escondido até a estrela pousar.
  check(await sp.locator('#sky .cstar').count() === 2, 'cadente: a constelação deveria já ter 2 estrelas durante o voo');
  check(await sp.locator('#sky .star').count() === 2, 'cadente: esperava 2 .star durante o voo');
  const hiddenDest = await sp.evaluate(() => [...document.querySelectorAll('#sky .cstar')].filter((e) => e.style.visibility === 'hidden').length);
  check(hiddenDest === 1, `cadente: esperava 1 destino escondido durante o voo, veio ${hiddenDest}`);
  const saved = await sp.evaluate(() => JSON.stringify(localStorage).includes('bought'));
  check(saved, 'cadente: o estado não foi salvo antes do fim do voo');
  if (SHOTS) await sp.screenshot({ path: `${SHOTS}/sky-shooting.png` });
  await sp.waitForSelector('#sky .shoot', { state: 'detached' });
  check(await sp.locator('#sky .cstar').count() === 2, 'cadente: a constelação não passou de 1 para 2 estrelas');
  check(await sp.locator('#sky .cstar[style*="hidden"]').count() === 0, 'cadente: destino continua escondido depois do pouso');
  check(await sp.locator('#sky .star').count() === 2, 'cadente: esperava 2 .star depois de conquistar');

  // Duplo clique durante o voo: a constelação cresce exatamente uma estrela.
  await sp.locator('#sky .star').first().click();
  await sp.waitForTimeout(250);
  await sp.locator('#wish-panel [data-action="toggle"]').dblclick().catch(() => {});
  await sp.waitForSelector('#sky .shoot', { state: 'detached' });
  await sp.waitForFunction(() => document.querySelectorAll('#sky .cstar').length >= 3);
  await sp.waitForTimeout(300);
  check(await sp.locator('#sky .cstar').count() === 3, `cadente: duplo clique deveria dar 3 .cstar, veio ${await sp.locator('#sky .cstar').count()}`);

  // Desfazer devolve a estrela ao céu.
  await sp.locator('.toast [data-toast-action], .toast button').last().click().catch(() => fail('cadente: botão Desfazer não encontrado'));
  await sp.waitForFunction(() => document.querySelectorAll('#sky .cstar').length === 2).catch(() => fail('cadente: Desfazer não tirou a estrela da constelação'));
  check(await sp.locator('#sky .star').count() === 2, 'cadente: Desfazer não devolveu a estrela ao céu');
  await sctx.close();

  // ---------- Movimento reduzido ----------
  const rctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const rp = await rctx.newPage();
  rp.setDefaultTimeout(5000);
  watch(rp);
  await rp.goto(URL);
  await rp.waitForSelector('#sky .star');
  await rp.waitForTimeout(300);
  const motion = await rp.evaluate(() => {
    const sel = ['.star', '.star .twk', '.star .halo', '.bg-star', '.bg-layer'];
    const out = {};
    for (const q of sel) {
      const els = [...document.querySelectorAll(`#sky ${q}`)];
      out[q] = {
        n: els.length,
        running: els.reduce((a, el) => a + el.getAnimations({ subtree: true }).length, 0),
        named: els.filter((el) => getComputedStyle(el).animationName !== 'none').length,
      };
    }
    return out;
  });
  for (const [q, v] of Object.entries(motion)) {
    check(v.n > 0, `reduzido: nenhum ${q}`);
    check(v.running === 0, `reduzido: ${q} tem ${v.running} animações rodando`);
    check(v.named === 0, `reduzido: ${q} com animationName diferente de none`);
  }
  await rp.locator('#sky .star').first().click();
  await rp.waitForTimeout(200);
  await rp.locator('#wish-panel [data-action="toggle"]').click();
  await rp.waitForFunction(() => document.querySelectorAll('#sky .cstar').length === 2);
  check(await rp.locator('#sky .shoot').count() === 0, 'reduzido: apareceu estrela cadente');
  check(await rp.locator('#sky .cstar').count() === 2, 'reduzido: conquistar não atualizou a constelação na hora');
  await rctx.close();

  // ---------- Celular ----------
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const m = await mctx.newPage();
  watch(m);
  await m.goto(URL);
  await m.waitForSelector('#sky .star', { timeout: 5000 }).catch(() => fail('celular: nenhuma .star'));
  const hiddenAlways = await m.evaluate(() => [...document.querySelectorAll('#sky .label.always')].every((t) => getComputedStyle(t).display === 'none' || getComputedStyle(t).opacity === '0'));
  check(hiddenAlways, 'celular: rótulos .always aparecem abaixo de 700px');
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/sky-mobile.png`, fullPage: true });
  await m.locator('#sky .star').first().tap();
  await m.waitForTimeout(500);
  check(await m.locator('#wish-panel').isVisible(), 'celular: gaveta não abriu');
  if (SHOTS) await m.screenshot({ path: `${SHOTS}/sky-mobile-panel.png` });
  await mctx.close();

  await browser.close();
  console.log(JSON.stringify({ ok: errs.length === 0, errs }, null, 1));
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
