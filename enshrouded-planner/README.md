# Planta de base para Enshrouded

Planejador 3D de construções para o jogo **Enshrouded**. Você monta a base no navegador e depois reproduz no jogo, andar por andar.

## O que faz

- **Mesma unidade do jogo:** cada bloco tem 0,5 m. Peças de 2 m ocupam 4 blocos e peças de 4 m ocupam 8.
- **Formas da marreta:** fundação, parede estreita, moldura de janela, parede, moldura de porta, coluna, teto/piso, escada, parede em degraus e degraus invertidos. Os atalhos de 1 a 0 seguem a ordem do jogo. Tudo pode ser usado em 2 m ou 4 m.
- **Telhados de 45°:** água reta, canto externo, canto interno, cumeeira e telhado plano. Usam só os 13 materiais de telhado.
- **Bloco a bloco:** cubo com pincel de 1, 2 ou 4 blocos, além de rampa e cantos de 0,5 m para detalhes.
- **Materiais:** cerca de 40 blocos da versão 1.0 (madeira, pedra, arenito, blocos antigos, luminescentes, terreno e telhados). As texturas são desenhadas por código.
- **Vista por andar:** sobe e desce de andar. Dá para ver tudo, ver até o andar atual ou ver só o andar atual. As paredes cortadas aparecem como seção escura, como numa planta baixa.
- **Câmera:** 3D livre ou planta vista de cima (tecla T).
- **Altar da Chama:** posicione o altar e veja o cubo da área de construção nos níveis 1 a 4 (40, 80, 120 e 160 blocos). A ferramenta conta quantos blocos ficam fora da área.
- **Coordenadas:** a barra inferior mostra a posição do cursor em blocos e metros, contada a partir do altar.
- **Criar a partir de imagem:** envie de 1 a 4 vistas (frente, lados, fundos e, se quiser, de cima). O Claude analisa e devolve um plano em operações simples, como piso, paredes, vãos, telhados de 45°, torres e escadas, e o planejador converte o plano em blocos. Os lados sem imagem são completados no mesmo estilo. Depois dá para pedir ajustes por texto, e Ctrl+Z desfaz tudo de uma vez. Essa função só funciona com a página aberta pelo claude.ai, porque usa a capacidade `sample` do artifact e a conta de quem está usando. Fora dele, dá para colar um plano em JSON.
- **Edição:** desfazer e refazer, arrastar para repetir peças em linha ou área, e copiar material com o conta-gotas. O projeto é salvo sozinho e você pode guardar vários projetos.
- **Várias construções por altar:** cada projeto é um terreno com várias construções (casa, torre, galpão…), listadas no painel direito. Os blocos novos entram na construção selecionada; cada uma pode ser renomeada, excluída (Ctrl+Z traz de volta) e **movida ou girada inteira** (M: R gira, PageUp/PageDown sobe/desce, clique solta; não deixa soltar em cima de outra). O painel mostra quantos blocos de cada uma ficam fora da área do altar.
- **Criar a partir de texto:** botão "Criar a partir de texto" (ou "Só texto" na janela): você descreve a construção e o Claude monta a planta, inventando no estilo do jogo o que não foi dito.
- **Geração respeitando a área:** ao criar a partir de imagem, o Claude recebe o tamanho da área do altar, a altura máxima e as construções que já existem, e a nova construção é colocada sozinha no espaço livre mais perto do altar (girada se precisar). Também dá para substituir a construção selecionada.
- **Projetos na sua conta:** aberto pelo claude.ai, o projeto atual e os projetos salvos ficam na sua conta (área privada, só você vê) e aparecem em qualquer PC. Os blocos são compactados em corridas e divididos em pedaços para caber no limite de 256 KiB por documento. Fora do claude.ai, tudo fica no navegador (localStorage). Na primeira vez em cada navegador, os projetos que já estavam nele são enviados para a conta.

## Como rodar

O app é um site estático, sem etapa de build. Ele precisa de um servidor local porque usa módulos ES:

```bash
cd enshrouded-planner
python3 -m http.server 8080
```

Abra `http://localhost:8080`. Os testes do núcleo (formas, custos, armazenamento e malha) rodam assim:

```bash
npm test
```

## Controles

| Ação | Entrada |
|------|---------|
| Construir / apagar / pintar | Botão esquerdo (arraste para repetir) |
| Girar câmera | Botão direito |
| Mover câmera / zoom | Botão do meio, WASD ou setas / roda |
| Formas da marreta | 1 a 0 · V = bloco |
| Girar peça | R (Shift+R ao contrário) |
| Modos | B construir · X apagar · P pintar · I copiar |
| Andar | PageUp / PageDown ou + / − |
| Planta de cima | T |
| Encaixe na grade de 2 m | G |
| Enquadrar a base | F |
| Desfazer / refazer | Ctrl+Z / Ctrl+Y |

## Estrutura

```
enshrouded-planner/
├── index.html           # layout da página
├── src/
│   ├── main.js          # interface, ferramentas e atalhos
│   ├── scene.js         # cena three.js, câmeras, corte por andar e altar
│   ├── mesher.js        # blocos → triângulos (esconde faces encostadas)
│   ├── world.js         # grade de blocos em chunks e desfazer/refazer
│   ├── storage.js       # salvar/abrir no localStorage
│   ├── buildings.js     # construções: girar/mover, espaço livre na área do altar
│   ├── cloud.js         # salvar/abrir na conta do claude.ai (compactação + db)
│   ├── generator.js     # plano do Claude (JSON) → blocos, e o prompt
│   ├── imagegen.js      # janela "Criar a partir de imagem"
│   ├── textures.js      # texturas procedurais dos materiais
│   ├── sample.js        # projeto de exemplo (casinha)
│   ├── styles.css
│   └── data/
│       ├── materials.js # lista de materiais do jogo
│       └── shapes.js    # formas da marreta, telhados e voxels
├── vendor/              # three.js r170 (MIT) e OrbitControls
└── tests/core.test.js
```

## Fontes e limitações

- As medidas e os nomes vêm de wikis e guias da comunidade da versão 1.0, como enshrouded.wiki.gg, enshrouded.tools, pindrop.gg e allthings.how. Os custos das formas de 2 m no jogo são: fundação 64, parede estreita 32, parede 16, janela 26, porta 12, coluna 4, teto 16, escada 12 e degraus 6.
- Fundação, parede, parede estreita, coluna, teto e degraus batem exatamente com esses custos. Janela, porta e escada têm formato aproximado. O planejador sempre mostra a contagem real de blocos.
- As fontes divergem sobre a área do Altar da Chama: algumas dizem 40 blocos de lado no nível 1, outras dizem 40 m. Por isso há a opção "Medida da área" (blocos ou metros). O cubo fica centrado no altar.
- Os nomes dos materiais aparecem em português, traduzidos livremente, com o nome original em inglês ao lado. Cores e texturas são aproximações e não usam imagens do jogo.
- O Enshrouded não tem integridade estrutural, então o planejador também não verifica apoio.
- Projeto de fã, sem ligação com a Keen Games.
