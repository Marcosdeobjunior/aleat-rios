# Desejário — redesign "Céu de desejos"

## Por quê
Deixar o app fora do comum, com uma ideia ligada ao tema: "fazer um desejo para uma estrela". A tela principal vira um céu noturno onde cada desejo é uma estrela. Tudo o que o app faz hoje continua funcionando.

## Metas
- O céu é a tela principal, ocupando a maior parte da primeira tela.
- Cada estrela mostra o estado do desejo sem precisar ler:
  - **Tamanho** = preço (em escala logarítmica, para um item de R$ 50 não sumir perto de um de R$ 5.000).
  - **Brilho e halo** = quanto já foi guardado.
  - **Distância do centro** = prioridade ("Preciso!" fica no meio).
  - **Cor** = um tom quente estável para cada desejo.
- A estrela de um desejo com dinheiro completo pulsa.
- Os desejos conquistados formam a **"Constelação dos realizados"**, no canto do céu, ligados por linhas na ordem em que foram conquistados. Marcar como conquistado anima a estrela cadente até lá, com confete.
- Clicar numa estrela abre o cartão atual (foto, preço, cofrinho e ações). No computador ele abre como painel lateral; no celular, como gaveta que sobe de baixo.
- Um botão alterna entre **Céu** e **Lista**. A lista é a grade de cartões de hoje.
- Busca, tags e filtros valem nas duas vistas: no céu, as estrelas que não batem com o filtro ficam apagadas.
- Os números (total, guardado, falta, conquistados) ficam numa faixa discreta logo abaixo do céu.

## Fora do escopo
- Mudar regras, dados, cofrinho, salvamento, fotos ou compartilhamento: o núcleo (`model.js`) não muda.
- Arrastar estrelas para outros lugares: a posição é calculada a partir do desejo.

## O que não pode acontecer
- Ficar bonito mas difícil de usar. Cada estrela precisa poder receber foco pelo teclado (Tab) e ser lida por leitores de tela, com nome, preço e % guardado.
- Nomes sobrepostos e ilegíveis.
- Travar no celular.

## Restrições
- Precisa rodar como artefato do Claude: só fontes do Google Fonts, sem imagens externas, e dados e fotos como já estão hoje.
- Precisa respeitar `prefers-reduced-motion`: sem cintilar, sem deriva e sem estrela cadente.

## Abordagens consideradas
1. **SVG** (escolhida): cada estrela é um elemento que pode receber foco, fica nítida em qualquer tamanho e é fácil de animar com CSS e de tornar acessível. As estrelas de fundo também são SVG, com cintilar via CSS.
2. **Canvas**: mais rápido com milhares de pontos, mas o foco pelo teclado, os leitores de tela e o clique teriam que ser recriados à mão. Não vale a pena para dezenas de desejos.
3. **Elementos HTML posicionados**: simples, mas as linhas da constelação e os halos ficam desajeitados.

## Decisões minhas (podem ser revistas)
- **Tema:** o céu é sempre noturno. O botão de tema claro/escuro sai, porque um céu de dia perde a ideia.
- **Posição das estrelas:** o ângulo vem de um cálculo a partir do id do desejo, então cada estrela fica sempre no mesmo lugar. Uma pequena repulsão evita que uma estrela fique em cima da outra.
- **Nomes:**
  - no computador, aparecem sempre os 6 desejos de maior prioridade;
  - os demais aparecem ao passar o mouse ou dar foco;
  - no celular, só ao tocar.
- **Ao abrir:** a vista Céu é a padrão, e a última vista escolhida fica lembrada.
- **Tipografia:** continua Fraunces + Manrope.
- **Cores do céu:**
  - fundo em degradê de azul-noite (#070a1f) para violeta (#1d1242);
  - estrelas em tons de branco quente e âmbar;
  - destaque em rosa (#ff8fa3), que vem da cor da lista.

## O que fica para quem construir
- Os detalhes de easing.
- Quantas estrelas de fundo usar (algo como 120).
- O desenho exato do brilho.
