# atlas-dos-sonhos

Planejador de sonhos e metas de vida (casa própria, viagem, carreira, reserva financeira…) desenhado como um atlas 3D de partículas.

- **Atlas**: cada sonho é uma constelação no céu; quanto maior o progresso, mais partículas se juntam na forma.
- **Página de cada sonho** (`#sonho-<id>`): escultura de ~56 mil partículas (24 mil no celular) com forma própria (casa, globo, escada, coração, vórtice…), cores da área da vida, rotação, zoom, repulsão pelo cursor e ondas de luz ao tocar.
- **Plano**: valor-meta, quanto já foi guardado, prazo, quanto guardar por mês, marcos para ticar, "por que importa".
- Busca, filtros por status e área, editar, excluir com desfazer. Sonhos de exemplo aparecem até você criar o primeiro.

## Como rodar

Abra `src/index.html` num navegador moderno (precisa de internet para baixar three.js e as fontes):

```bash
python3 -m http.server -d src 8000
```

Publicado como artefato do Claude, os dados ficam na conta do usuário (capacidade `db`, privado por pessoa). Fora do Claude, ficam no `localStorage` do navegador.

## Tecnologias

- HTML, CSS e JavaScript sem build
- [three.js 0.160](https://threejs.org) via CDN (import map): `ShaderMaterial` com ruído simplex 3D no vertex shader (fluxo, morph entre formas, repulsão, ondas), `UnrealBloomPass` para o brilho, fundo de nebulosa em fbm
- Fontes Instrument Serif e Manrope (Google Fonts)
