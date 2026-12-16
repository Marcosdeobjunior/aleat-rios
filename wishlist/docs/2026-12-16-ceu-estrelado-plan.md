# Céu de desejos — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIO: use superpowers:subagent-driven-development ou superpowers:executing-plans para executar tarefa por tarefa. Passos em checkbox (`- [ ]`).

**Objetivo:** trocar a tela principal do Desejário por um céu noturno onde cada desejo é uma estrela, mantendo a lista de cartões como vista alternativa.

**Arquitetura:**
- O cálculo das posições é puro e testável em Node, em `src/skyLayout.js`.
- O desenho em SVG e a interação ficam em `src/sky.js`.
- `main.js` liga o céu ao estado que já existe, ao painel do desejo e ao botão Céu/Lista.
- `model.js` não muda.

**Tecnologias:** JS puro (módulos ES), SVG, CSS, `node --test` e Playwright, este só para a checagem visual.

**Spec:** `wishlist/docs/2026-12-16-ceu-estrelado-design.md`

## Restrições globais
- Roda como artefato do Claude: sem imagens externas, só fontes do Google Fonts, `assets`/`db`/`downloads` como hoje.
- Com `prefers-reduced-motion: reduce`: sem cintilar, sem deriva e sem estrela cadente.
- O céu é sempre noturno. O botão de tema sai, e `data-theme` fica fixo em `dark`.
- Cores do céu: degradê de `#070a1f` para `#1d1242`; estrelas em branco quente e âmbar (matiz 30–55); destaque `#ff8fa3`.
- Cada estrela recebe foco pelo teclado (`tabindex="0"`, `role="button"`), tem `aria-label` "Nome, R$ X, NN% guardado" e responde a Enter e espaço.
- Os nomes ficam sempre visíveis só nos 6 desejos de maior prioridade, e só em telas de pelo menos 700 px.
- Commits com o prefixo `wishlist:`.

## Pontos de atenção
1. **Lista vazia ou todos conquistados:** o céu mostra a mensagem do estado vazio por cima, nunca um quadro preto mudo. Teste na Task 2.
2. **80 desejos:** nenhuma estrela fica em cima de outra e a tela não trava. Teste na Task 1 (`semSobreposicao`).
3. **Desejo sem preço:** recebe o tamanho mínimo e brilho de 0%, mas continua visível. Teste na Task 1.
4. **Nome longo:** o rótulo é cortado em 22 caracteres com "…". Teste na Task 1.
5. **Estrela selecionada que some com um filtro ou exclusão:** o painel fecha sozinho. Teste na Task 2.

---

### Task 1: Cálculo das posições do céu

**Arquivos:**
- Criar: `wishlist/src/skyLayout.js`
- Teste: `wishlist/tests/sky.test.js`

**Interfaces que produz:**
- `SKY = { W: 1000, H: 620, CONST_BOX: { x: 770, y: 40, w: 200, h: 150 } }`
- `hash01(str: string, salt = 0) -> number`, um número em [0,1) calculado de forma estável (FNV-1a).
- `starSize(price: number) -> number`, escala logarítmica de 4 a 16:
  - `4 + 12 * clamp((log10(max(price,10)) - 1) / 3, 0, 1)`
- `layoutStars(items: Item[]) -> Star[]`, só com os desejos não comprados. Cada `Star` tem:
  - `{ id, x, y, r, glow, hue, ready, label: string | null }`
- `layoutConstellation(items: Item[]) -> Star[]`, só com os comprados, em ordem de `boughtAt`, dentro de `CONST_BOX`.
- `labelText(name: string) -> string`, que corta em 22 caracteres com "…".

**Regras que a spec fixa:**
- **Centro:** (500, 330).
- **Ângulo:** `2π * hash01(id, 1)`.
- **Distância normalizada, por prioridade:**
  - prioridade 3 → [0.12, 0.32]
  - prioridade 2 → [0.36, 0.58]
  - prioridade 1 → [0.62, 0.86]
  - posição dentro da faixa: `hash01(id, 2)`
- **Posição:** `x = 500 + d * 440 * cos`, `y = 330 + d * 270 * sin`.
- **Brilho e cor:**
  - `glow = 0.35 + 0.65 * progress(item)`
  - `ready = progress >= 1`
  - `hue = 30 + 25 * hash01(id, 3)`
- **Rótulos:** recebem `label` os 6 primeiros por `priority` desc e depois `createdAt` desc. Os demais ficam com `null`.

**Algoritmo de afastamento** (o teste não determina, por isso vai aqui):
- Até 60 rodadas. Para cada par cuja distância seja menor que `rA + rB + 14`, empurre os dois metade da diferença cada, ao longo da linha entre eles.
- Depois, prenda cada estrela à margem de 24 unidades do quadro.
- Toda estrela dentro de `CONST_BOX` expandida em 16 é empurrada para fora pelo lado mais próximo.
- Pare quando uma rodada não mover nada.

- [ ] **Passo 1: escrever os testes que falham**, em `tests/sky.test.js`:
  - `posição é estável`: `layoutStars` chamado duas vezes devolve os mesmos x/y.
  - `prioridade aproxima do centro`: com 10 itens de cada prioridade, a distância média ao centro segue a ordem p3 < p2 < p1.
  - `tamanho cresce com o preço`: `starSize(0) === 4`, `starSize(10000) === 16`, e `starSize(100) < starSize(1000)`.
  - `semSobreposicao`: com 80 itens de preços variados, para todo par vale `dist >= rA + rB` e toda estrela fica dentro de [24, W−24] × [24, H−24].
  - `constelação fora do caminho`: nenhuma estrela comum fica dentro de `CONST_BOX`.
  - `sem preço continua visível`: item com `price 0` dá `r === 4` e `glow === 0.35`.
  - `ready`: item com `saved >= price` dá `ready === true`.
  - `rótulos`: com 10 itens há exatamente 6 `label` diferentes de null, e `labelText('a'.repeat(30))` tem 22 caracteres e termina em "…".
  - `constelação`: só itens comprados, em ordem de `boughtAt`, todos dentro de `CONST_BOX`.
- [ ] **Passo 2:** rodar `cd wishlist && npm test`. Esperado: FAIL, porque o módulo `skyLayout.js` ainda não existe.
- [ ] **Passo 3:** implementar `src/skyLayout.js` com as assinaturas acima. Importar `progress` de `model.js`.
- [ ] **Passo 4:** rodar `npm test`. Esperado: tudo PASS, os 14 testes antigos e os novos.
- [ ] **Passo 5:** fazer commit com `wishlist: cálculo das posições do céu de desejos`.

### Task 2: Céu na tela, painel do desejo e botão Céu/Lista

**Arquivos:**
- Criar: `wishlist/src/sky.js`
- Alterar: `wishlist/index.html`, `wishlist/src/main.js`, `wishlist/src/styles.css`
- Checagem: `wishlist/tests/e2e-sky.cjs` (script Playwright rodado à mão, fora do `npm test`)

**Interfaces:**
- Usa da Task 1: `SKY`, `layoutStars`, `layoutConstellation`, `labelText`.
- Produz:
  - `renderSky(svg: SVGSVGElement, { stars, constellation, dimmedIds: Set<string>, selectedId: string | null }) -> void`. Desenha a camada de estrelas e a constelação. As estrelas de fundo são geradas uma única vez.
  - Cada estrela é um `<g class="star" data-id>` com halo (círculo com `filter: blur`), núcleo e um rótulo `<text>` opcional.
  - O clique e o teclado em uma estrela disparam `CustomEvent('star:select', { detail: { id } })` no svg.

**Mudanças:**
- **`index.html`:**
  - a nova `<section class="sky-wrap">` com `<svg id="sky" viewBox="0 0 1000 620">` fica entre o hero e a barra de filtros;
  - o botão segmentado `#view` com as opções "Céu" e "Lista";
  - o `<aside id="wish-panel">`, com botão de fechar e um contêiner para o cartão;
  - sai `#btn-theme`.
- **`main.js`:**
  - `prefs.view` começa em `'sky'`; a grade `#grid` aparece só com `view === 'list'`, e o céu só com `'sky'`;
  - `dimmedIds` = desejos da lista que não passam em `filterSort`;
  - o painel mostra `cardHTML(item)` e reaproveita o tratamento de clique da grade;
  - `selectedId` vira null quando o item some do resultado filtrado ou é excluído;
  - o estado vazio aparece sobre o céu.
- **`styles.css`:**
  - o céu ocupa `min(62vh, 640px)` de altura e a largura toda;
  - as estrelas cintilam com `animation` em `opacity`, com atraso a partir do hash;
  - o halo usa `hsl(hue 90% 75% / glow)`;
  - `.star.ready` ganha um pulso;
  - `.star:focus-visible` ganha um anel `#ff8fa3`;
  - estrelas apagadas ficam com `opacity .18`;
  - o painel é fixo à direita, com 380 px, abaixo de 720 px vira gaveta (`bottom: 0`, `max-height: 75vh`) e entra deslizando;
  - a faixa de números `.stats` fica compacta numa linha logo abaixo do céu;
  - rótulos com classe `.always` ficam escondidos abaixo de 700 px.

- [ ] **Passo 1: escrever o script `tests/e2e-sky.cjs`.** Ele abre `http://localhost:8765/` e verifica:
  - existem 3 `.star` (os exemplos não comprados) e 1 estrela na constelação;
  - ao clicar na primeira estrela, `#wish-panel` fica visível e contém `.card`;
  - ao filtrar pela tag `#viagem`, só 1 estrela fica sem a classe `dimmed`;
  - ao excluir pelo painel a estrela selecionada, o painel fecha;
  - ao trocar para Lista, `#grid .card` fica visível e `#sky` some;
  - numa lista nova e vazia, `#empty` aparece;
  - Tab até uma estrela e Enter abrem o painel;
  - o script imprime `{ ok: true, errs: [] }`.
- [ ] **Passo 2:** rodar `cd wishlist && python3 -m http.server 8765 & node tests/e2e-sky.cjs`. Esperado: falha, porque `.star` ainda não existe.
- [ ] **Passo 3:** implementar `sky.js` e as mudanças acima.
- [ ] **Passo 4:** rodar `node tests/e2e-sky.cjs` e `npm test`. Esperado: `ok: true`, sem erros, e todos os testes PASS. Tirar print em 1300×900 e em 390×844 e conferir se há nomes sobrepostos.
- [ ] **Passo 5:** fazer commit com `wishlist: céu de desejos como vista principal`.

### Task 3: Estrela cadente, movimento reduzido e publicação

**Arquivos:**
- Alterar: `wishlist/src/sky.js`, `wishlist/src/main.js`, `wishlist/src/styles.css`, `wishlist/README.md`, `README.md` (raiz)

**Interfaces:**
- Usa: `renderSky` (Task 2).
- Produz: `shootingStar(svg, from: {x,y}, to: {x,y}) -> Promise<void>`. Desenha um traço com rastro de `from` até `to` em 900 ms, com easing `cubic-bezier(.22,1,.36,1)`. Com movimento reduzido, resolve na hora.

**Mudanças:**
- **Ao marcar como conquistado no céu:** pegar a posição antiga da estrela e a nova posição em `layoutConstellation`, chamar `shootingStar` antes do `commit()` e soltar confete no ponto final.
- **Movimento reduzido:** desliga o cintilar, a deriva do céu (`transform` lento no grupo de fundo, 120 s) e o pulso.
- **README:** a seção "O que faz" descreve o céu e a Constelação dos realizados, e o tema claro sai da lista. Atualizar a descrição na tabela da raiz.

- [ ] **Passo 1:** acrescentar ao `e2e-sky.cjs`: ao marcar um desejo como conquistado, a constelação passa de 1 para 2 estrelas. Com `reducedMotion: 'reduce'` no contexto, `getAnimations()` das estrelas devolve uma lista vazia.
- [ ] **Passo 2:** rodar o script. Esperado: falha na contagem da constelação ou nas animações.
- [ ] **Passo 3:** implementar `shootingStar`, ligá-la ao fluxo de conquistar e aplicar as regras de movimento reduzido.
- [ ] **Passo 4:** rodar `node tests/e2e-sky.cjs` e `npm test`. Esperado: `ok: true` e PASS.
- [ ] **Passo 5:** publicar o artefato.
  - Antes, conferir com `get_artifact` se a versão no ar ainda é `1796996659-2158`; se não for, ler o artefato e incorporar as mudanças.
  - Publicar `index.html` e `src/*` com `publish_files`. As capacidades não mudam.
- [ ] **Passo 6:** fazer commit com `wishlist: estrela cadente ao conquistar e README do céu` e dar push.
