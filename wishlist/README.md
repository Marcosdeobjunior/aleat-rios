# Desejário (wishlist)

Wishlist que roda no navegador, com cofrinho por desejo, várias listas e compartilhamento por link. Os dados ficam salvos no próprio navegador (localStorage), sem servidor e sem conta.

## O que faz

- **Várias listas** com nome, emoji e cor. A cor da lista ativa tinge o fundo animado e os cards. Para editar uma lista, dê dois cliques na aba ou use o lápis ao lado do título.
- **Desejos** com nome, preço, prioridade (1 a 3 corações), link da loja, imagem (link, arquivo enviado ou colada com Ctrl+V), tags e notas. O formulário mostra uma prévia ao vivo do card. Sem imagem, o card ganha um degradê gerado a partir do nome.
- **Cofrinho:** guarde ou retire dinheiro de cada desejo, com atalhos (+10, +50, +100, "tudo que falta"). Cada card mostra a barra de progresso e quanto falta. Quando o valor fica completo, rola confete.
- **Conquistados:** marque um desejo como comprado (com confete e carimbo). Dá para desfazer.
- **Painel da lista:** anel de progresso e totais (para conquistar, já guardado, falta, conquistados), com números animados.
- **Busca** que ignora acentos (nome, notas, loja e tags), **filtro** por situação e por tag, e **ordenação** por data, prioridade, preço, progresso ou nome.
- **Compartilhar por link:** a lista vai codificada no `#hash` da URL. Quem abre vê a lista sem os valores do cofrinho e pode salvar uma cópia.
- **Backup:** baixa e importa `.json` (substituir tudo ou juntar às listas atuais).
- Tema claro e escuro, desfazer ao excluir, sincronia entre abas e respeito a `prefers-reduced-motion`.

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

## Atalhos

| Ação | Tecla |
|------|-------|
| Novo desejo | `N` |
| Buscar | `/` |
| Limpar busca / fechar janela | `Esc` |

## Estrutura

```
wishlist/
├── index.html
├── src/
│   ├── model.js     # regras e cálculos (sem DOM, testável)
│   ├── storage.js   # localStorage e download
│   ├── fx.js        # confete, contagem animada, moedinhas
│   ├── main.js      # interface
│   └── styles.css
└── tests/model.test.js
```

## Tecnologias

HTML, CSS e JavaScript puro (módulos ES), sem dependências. As fontes Fraunces e Manrope vêm do Google Fonts; sem internet, o app usa fontes do sistema.
