# Desejário (wishlist)

Wishlist que roda no navegador, com cofrinho por desejo, várias listas e compartilhamento por link. Os dados ficam salvos no próprio navegador (localStorage), sem servidor e sem conta.

## O que faz

- **Céu de desejos** (tela principal): cada desejo é uma estrela num céu noturno. O tamanho mostra o preço, o brilho mostra quanto já foi guardado, a distância do centro mostra a prioridade, e a estrela pulsa quando o dinheiro está completo. Os conquistados formam a "Constelação dos realizados", no canto, em fileiras que crescem conforme a lista de conquistas aumenta. Clique numa estrela ou no nome dela (ou use Tab + Enter) para abrir o cartão do desejo num painel lateral; no celular ele abre como gaveta. Ao marcar um desejo como conquistado no céu, uma estrela cadente leva a estrela até a constelação (com movimento reduzido, nada pisca, deriva ou cruza o céu). O botão **Céu / Lista** troca para a grade de cartões, e a escolha fica lembrada.
- **Várias listas** com nome, emoji e cor. A cor da lista ativa tinge o fundo animado e os cards. Para editar uma lista, dê dois cliques na aba ou use o lápis ao lado do título.
- **Desejos** com nome, preço, prioridade (1 a 3 corações), link da loja, imagem (link, arquivo enviado ou colada com Ctrl+V), tags e notas. O formulário mostra uma prévia ao vivo do card. Sem imagem, o card ganha um degradê gerado a partir do nome.
- **Cofrinho:** guarde ou retire dinheiro de cada desejo, com atalhos (+10, +50, +100, "tudo que falta"). Cada card mostra a barra de progresso e quanto falta. Quando o valor fica completo, rola confete.
- **Conquistados:** marque um desejo como comprado (com confete e carimbo). Dá para desfazer.
- **Faixa de números** logo abaixo do céu: anel de progresso e totais (para conquistar, já guardado, falta, conquistados), com números animados.
- **Busca** que ignora acentos (nome, notas, loja e tags), **filtro** por situação e por tag, e **ordenação** por data, prioridade, preço, progresso ou nome. No céu, as estrelas que não passam no filtro ficam apagadas.
- **Compartilhar por link:** a lista vai codificada no `#hash` da URL. Quem abre vê a lista sem os valores do cofrinho e pode salvar uma cópia.
- **Backup:** baixa e importa `.json` (substituir tudo ou juntar às listas atuais).
- Céu sempre noturno, desfazer ao excluir, sincronia entre abas e respeito a `prefers-reduced-motion`.

## Como rodar

É um site estático, sem etapa de build. Ele precisa de um servidor local porque usa módulos ES:

```bash
cd wishlist
python3 -m http.server 8080
```

Depois abra `http://localhost:8080`.

Os testes do núcleo (preços, filtros, estatísticas, salvamento e link de compartilhamento) rodam com Node 18 ou mais novo:

```bash
npm test
```

Há também uma checagem do céu no navegador, com Playwright (fora do `npm test`). Com o servidor na porta 8765, ela abre a página, testa estrelas, painel, filtros, Céu/Lista, lista vazia, teclado e lista compartilhada, e imprime `{ ok: true, errs: [] }`. Se receber uma pasta, salva prints em 1300×900 e 390×844:

```bash
python3 -m http.server 8765 &
node tests/e2e-sky.cjs /tmp/prints
```

## Atalhos

| Ação | Tecla |
|------|-------|
| Novo desejo | `N` |
| Buscar | `/` |
| Limpar busca / fechar janela ou painel | `Esc` |
| Abrir a estrela em foco | `Enter` ou espaço |

## Estrutura

```
wishlist/
├── index.html
├── src/
│   ├── model.js     # regras e cálculos (sem DOM, testável)
│   ├── skyLayout.js # posição e tamanho das estrelas (sem DOM, testável)
│   ├── sky.js       # desenho do céu em SVG e clique/teclado nas estrelas
│   ├── storage.js   # localStorage e download
│   ├── fx.js        # confete, contagem animada, moedinhas
│   ├── main.js      # interface
│   └── styles.css
└── tests/
    ├── model.test.js
    ├── sky.test.js
    └── e2e-sky.cjs  # checagem no navegador (Playwright)
```

## Tecnologias

HTML, CSS, SVG e JavaScript puro (módulos ES), sem dependências. A checagem `tests/e2e-sky.cjs` usa Playwright, se estiver instalado. As fontes Fraunces e Manrope vêm do Google Fonts; sem internet, o app usa fontes do sistema.
