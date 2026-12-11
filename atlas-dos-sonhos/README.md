# atlas-dos-sonhos

**Corredor dos sonhos**: planejador de sonhos e metas de vida (casa própria, viagem, carreira, reserva financeira…) desenhado como um jardim 3D cottagecore ao ar livre.

- **Corredor**: canal de água no centro (reflexo e ondas), caminhos de pedra dos dois lados, grama ao vento, flores, sebes, árvores, varal de luzinhas e céu de fim de tarde.
- **Portal**: no fim do corredor, uma grande porta de madeira rosa aberta para um portal rosa que solta pétalas e brilhos.
- **Uma porta por sonho**: portas pintadas na cor da área da vida, em arcos de pedra cobertos de rosas (quanto maior o progresso, mais rosas florescem), com placa de madeira, lanterna e janelinha que acende.
- **Página de cada sonho** (`#sonho-<id>`): a câmera caminha até a porta, ela se abre e mostra as partículas formando o sonho (casa, globo, escada, coração…), junto do plano: valor-meta, quanto já foi guardado, prazo, quanto guardar por mês, marcos e "por que importa".
- Navegação por rolagem, arraste ou ↑/↓; lista com busca e filtros; editar, excluir com desfazer. Sonhos de exemplo aparecem até você criar o primeiro.

## Como rodar

Abra `src/index.html` num navegador moderno (precisa de internet para baixar three.js e as fontes):

```bash
python3 -m http.server -d src 8000
```

Publicado como artefato do Claude, os dados ficam na conta do usuário (capacidade `db`, privado por pessoa). Fora do Claude, ficam no `localStorage` do navegador.

## Tecnologias

- HTML, CSS e JavaScript sem build
- [three.js 0.160](https://threejs.org) via CDN (import map): `Water2`, `RoundedBoxGeometry`, `ExtrudeGeometry` (arcos), `TubeGeometry` (fios das luzes), `InstancedMesh` (grama, flores, pedras, folhagem), sombras suaves, ambiente PMREM do céu
- Shaders GLSL próprios: céu com nuvens fbm, portal em redemoinho, pétalas e vaga-lumes, partículas dos sonhos, vento na grama (`onBeforeCompile`)
- Pós-processamento: `UnrealBloomPass` e correção de cor quente com vinheta e grão
- Texturas procedurais em canvas (pedra, madeira, grama, folhas)
- Fontes Fraunces e Karla (Google Fonts)
