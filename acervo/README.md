# Acervo

Hub que reúne sete projetos num só artefato, com um sistema de design único: papel e tinta, azul-ultramar, vermelhão e latão, Fraunces nos títulos e Instrument Sans no texto. Moderno na precisão e no movimento, vintage na matéria.

## O que tem

| Projeto | O que é |
|---------|---------|
| Vale Cinzento | RPG em texto |
| Corredor dos sonhos | Metas de vida num jardim 3D |
| Desejário | Wishlist com cofrinho |
| Finanças da casa | Orçamento e projeção do saldo |
| Estante | Livros, mangás, filmes e séries (design original do canvas, intacto) |
| Enshrouded base design | Planejador 3D de bases (mesmo projeto de `enshrouded-planner/`) |
| Estúdio de Interiores | Planta 2D e 3D (mesmo projeto de `design-interiores/`) |

- Tela inicial em forma de gaveteiro de fichas, cada uma com uma gravura própria.
- Cada projeto abre por inteiro, com uma barra para trocar de projeto, voltar e abrir a versão original.
- Busca rápida com `Ctrl K` (`⌘ K` no Mac); `Alt ←` volta ao início; `#id` na URL abre um projeto direto.
- Os três últimos projetos abertos ficam vivos em segundo plano: trocar entre eles é instantâneo.

## Como funciona

```
acervo/
├── src/
│   ├── index.html          # o hub
│   ├── shared/
│   │   ├── acervo.css      # tokens e componentes do sistema
│   │   ├── ponte.js        # liga cada app ao hub (capacidades, banco, tema, atalhos)
│   │   └── adapt/<id>.css  # adaptador visual de cada app
│   ├── apps/<id>/          # cópia de cada projeto
│   ├── apps/estante/dc-lite.js # interpreta o formato do canvas de design
│   └── vendor/             # three.js, compartilhado pelos apps 3D
├── fontes/estante/        # arquivo original da Estante (Main.dc.html) e cursores
└── scripts/
    ├── integrar.py         # aplica fontes, ponte e adaptador num app copiado
    └── montar-estante.py   # gera apps/estante a partir do original, sem mudar o design
```

- Cada app roda num `<iframe>` da mesma origem. `ponte.js` repassa as capacidades do Claude da página do hub (`db`, `user`, `sample`, `downloads`, `assets`, `mcp`) e isola o banco: `data/users/<id>/…` vira `data/users/<id>/apps/<app>/…`, então um projeto nunca lê os dados de outro.
- A Estante mantém o design original sem alterações: o template, o CSS e o script do canvas entram intactos e `dc-lite.js` interpreta o formato (`sc-if`, `sc-for`, `{{ }}`). Os itens passam a ser salvos no navegador e na conta.
- O tema segue o do visualizador; os apps que só têm um tema (3D, jogo) ficam fixos no deles.

## Rodar localmente

```bash
cd acervo/src && python3 -m http.server 8000
```

Abra `http://localhost:8000`. Fora do Claude, cada app salva só no navegador.

## Atualizar um projeto

Estante: substitua `fontes/estante/Main.dc.html` e rode `python3 scripts/montar-estante.py`.

Os demais:

1. Copie a versão nova para `src/apps/<id>/` (troque `../vendor/` por `../../../vendor/` nos imports de three.js).
2. Rode `python3 scripts/integrar.py <id>`.
3. Ajuste `src/shared/adapt/<id>.css` se o app mudou de variáveis.

## Tecnologias

HTML, CSS e JavaScript sem build; three.js (vendor) nos apps 3D; Python 3 só para o script de integração. Sem dependências instaladas.
