# Acervo

Hub que reúne sete projetos num só artefato, com um sistema de design único: papel e tinta, azul-ultramar, vermelhão e latão, Fraunces nos títulos e Instrument Sans no texto. Moderno na precisão e no movimento, vintage na matéria.

## O que tem

| Projeto | O que é |
|---------|---------|
| Vale Cinzento | RPG em texto |
| Corredor dos sonhos | Metas de vida num jardim 3D |
| Desejário | Wishlist com cofrinho |
| Finanças da casa | Orçamento e projeção do saldo |
| Estante | Livros, mangás, filmes e séries (reescrita para o Acervo) |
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
│   └── vendor/             # three.js, compartilhado pelos apps 3D
└── scripts/integrar.py     # aplica fontes, ponte e adaptador num app copiado
```

- Cada app roda num `<iframe>` da mesma origem. `ponte.js` repassa as capacidades do Claude da página do hub (`db`, `user`, `sample`, `downloads`, `assets`, `mcp`) e isola o banco: `data/users/<id>/…` vira `data/users/<id>/apps/<app>/…`, então um projeto nunca lê os dados de outro.
- O tema segue o do visualizador; os apps que só têm um tema (3D, jogo) ficam fixos no deles.

## Rodar localmente

```bash
cd acervo/src && python3 -m http.server 8000
```

Abra `http://localhost:8000`. Fora do Claude, cada app salva só no navegador.

## Atualizar um projeto

1. Copie a versão nova para `src/apps/<id>/` (troque `../vendor/` por `../../../vendor/` nos imports de three.js).
2. Rode `python3 scripts/integrar.py <id>`.
3. Ajuste `src/shared/adapt/<id>.css` se o app mudou de variáveis.

## Tecnologias

HTML, CSS e JavaScript sem build; three.js (vendor) nos apps 3D; Python 3 só para o script de integração. Sem dependências instaladas.
