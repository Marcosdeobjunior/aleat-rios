# Estúdio de Interiores

Sistema de design de interiores que roda no navegador. Ele junta três coisas: a planta 2D em escala, a prévia 3D e o orçamento da compra dos móveis.

## O que faz

- **Ambientes:** o projeto pode ter vários cômodos retangulares. Cada um tem largura, comprimento e pé-direito, além de cor de piso e de parede. Dá para duplicar, renomear e excluir cômodos.
- **Catálogo com cerca de 65 itens** em 7 categorias: sala, quarto, cozinha e jantar, banheiro, escritório, decoração, e portas e janelas. As medidas são as usuais no Brasil. Você pode adicionar um item com um clique (ele vai para um espaço livre) ou arrastá-lo para a planta.
- **Meus móveis:** cadastre os móveis que você já tem ou quer comprar, com medidas reais (largura, profundidade, altura e altura do chão), tipo de desenho, cor, preço e link. Também dá para salvar em "Meus móveis" qualquer item que você editou. Eles ficam no topo do catálogo e vão junto no arquivo `.json`.
- **Itens de escritório e setup:** mesa de PC, cadeira gamer, gabinete, monitores de 24", 27" e 34" ultrawide, notebook e o Samsung Odyssey G5 27" curvo (61,7 × 27,3 × 47,7 cm com pé, conforme a ficha da Samsung). Monitores e notebook já vêm a 75 cm do chão, em cima da mesa.
- **Planta 2D:** cada móvel tem um símbolo visto de cima. Dá para arrastar, girar (de 15 em 15° ou livre), duplicar e excluir. A planta tem zoom e pan, ímã de 5 cm e ímã de parede. Ao selecionar um móvel, aparecem as distâncias até as paredes em cm.
- **Portas e janelas** grudam na parede mais próxima e abrem o vão no 3D. A porta mostra o arco de abertura, e o lado da dobradiça pode ser invertido.
- **Alertas:** o contorno fica vermelho quando um móvel sai do ambiente, encosta em outro (a altura também conta, então um armário aéreo sobre o balcão não gera alerta), bloqueia a abertura de uma porta ou passa do pé-direito.
- **Prévia 3D (three.js):** mostra paredes com vãos, sombras e móveis feitos com formas simples. As paredes do lado da câmera somem sozinhas. Há três câmeras: perspectiva, de cima e altura dos olhos. Clique para selecionar e arraste o item selecionado para movê-lo.
- **Visualização:** você escolhe entre só a planta, só o 3D ou as duas lado a lado.
- **Orçamento:** inclui o preço de cada item, o piso (R$/m² × área) e a pintura (R$/m² × área das paredes sem os vãos), além de outros custos como mão de obra e frete. Você marca o que já foi comprado e define uma meta, e a barra mostra quanto foi comprado e quanto falta. O orçamento pode ser exportado em CSV (abre no Excel) ou impresso junto com a planta.
- **Paletas de estilo:** escandinavo, industrial, boho, moderno, clássico e praia. Elas aplicam cores ao piso e às paredes. As cores de destaque pintam o móvel selecionado.
- **Arquivo:** o projeto é salvo sozinho no navegador (localStorage). Dá para desfazer e refazer, abrir e salvar em `.json` e exportar a planta 2D e a imagem 3D em PNG.

## Como rodar

O app é um site estático, sem etapa de build. Ele precisa de um servidor local porque usa módulos ES:

```bash
cd design-interiores
python3 -m http.server 8080
```

Depois abra `http://localhost:8080`.

Os testes do núcleo (geometria, alertas, orçamento e salvamento) rodam com Node 18 ou mais novo:

```bash
npm test
```

## Atalhos

| Ação | Entrada |
|------|---------|
| Mover móvel | Arrastar · setas (1 cm) · Shift+setas (10 cm) |
| Girar | R / Shift+R (90°) · Q / E (15°) · alça redonda |
| Duplicar | Ctrl+D ou Alt+arrastar |
| Excluir | Delete |
| Desfazer / refazer | Ctrl+Z / Ctrl+Y |
| Mover a planta / zoom | Arrastar no vazio ou botão direito · roda do mouse |
| Enquadrar | F |
| Vistas | 1 planta · 2 dividido · 3 3D |

## Tecnologias

- HTML, CSS e JavaScript puro (módulos ES), sem dependências de npm
- [three.js](https://threejs.org) r170 e OrbitControls, copiados em `vendor/` (licença MIT)
- Fontes Fraunces e Inter do Google Fonts (opcionais: sem internet, o app usa as fontes do sistema)

## Estrutura

```
design-interiores/
├── index.html          # layout da página
├── src/
│   ├── main.js         # interface, estado, desfazer, atalhos e exportações
│   ├── model.js        # núcleo sem DOM: geometria, alertas, orçamento, salvar/abrir
│   ├── plan2d.js       # planta 2D em canvas
│   ├── view3d.js       # cena 3D (paredes com vãos e móveis por primitivas)
│   ├── storage.js      # salvamento automático no localStorage
│   ├── styles.css
│   └── data/catalog.js # catálogo de móveis, cores e paletas
├── vendor/             # three.js e OrbitControls
└── tests/model.test.js
```

## Limitações

- Os ambientes são sempre retangulares. Para fazer um L, junte dois ambientes ou use móveis como referência.
- Os preços do catálogo são estimativas. Edite cada item com o valor real da loja.
- No 3D os móveis são formas simplificadas, feitas para dar noção de volume e circulação, e não para um render realista.
