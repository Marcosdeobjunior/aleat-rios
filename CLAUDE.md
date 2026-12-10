# CLAUDE.md

Repositório de **projetos pequenos e testes**. Cada projeto é independente e precisa ser bem organizado.

## Estrutura

- Uma pasta por projeto na raiz, nome curto em kebab-case (ex.: `calculadora-imc/`, `teste-api-clima/`).
- Nada de arquivos de projeto soltos na raiz. Na raiz ficam apenas `README.md`, `CLAUDE.md` e `.gitignore`.
- Estrutura sugerida de cada projeto:

```
nome-do-projeto/
├── README.md        # obrigatório
├── src/             # código-fonte
├── tests/           # testes (quando houver)
├── .gitignore       # ignora artefatos do próprio projeto
└── package.json / requirements.txt / etc.
```

## Regras por projeto

- **README.md obrigatório**: o que faz, como rodar (comandos), tecnologias e dependências.
- **Dependências isoladas**: cada projeto tem seu próprio arquivo de dependências; nunca compartilhar entre projetos.
- **Sem artefatos versionados**: `node_modules/`, `venv/`, `dist/`, `build/`, `__pycache__/`, `.env` etc. ficam no `.gitignore`.
- **Sem segredos** no código; usar `.env.example` quando precisar de variáveis.

## Índice

- Ao criar, renomear ou remover um projeto, atualizar a tabela de projetos no `README.md` da raiz.

## Commits

- Prefixar a mensagem com o nome da pasta do projeto: `calculadora-imc: adiciona validação`.
- Mudanças gerais do repositório usam o prefixo `repo:`.
