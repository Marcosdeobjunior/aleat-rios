"""Integra um app copiado em src/apps/<id>/ ao Acervo.

Uso:  python3 scripts/integrar.py <id> [<id> ...]

- troca as fontes do app pelas do sistema (Fraunces + Instrument Sans);
- remove o <link> antigo do Google Fonts e coloca o do Acervo;
- injeta shared/ponte.js no começo do <head> e o adaptador shared/adapt/<id>.css no fim.
Rodar de novo não duplica nada (o script procura a marca "acervo:integrado").
"""
import pathlib
import re
import sys

SRC = pathlib.Path(__file__).resolve().parent.parent / 'src'
FONTS = ('https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..800,0..100,0..1;'
         '1,9..144,300..800,0..100,0..1&family=Instrument+Sans:ital,wdth,wght@0,75..100,400..700;1,75..100,400..700'
         '&family=JetBrains+Mono:wght@400;500&display=swap')
MARK = '<!-- acervo:integrado -->'

# nome antigo -> nome novo (só quando aparece como nome de fonte)
SWAPS = [
    (r"""(['"]?)Cinzel Decorative\1""", "Fraunces"),
    (r"""(['"]?)Alegreya Sans\1""", "Instrument Sans"),
    (r"""(['"]?)Cinzel\1(?=\s*[,;'"`}])""", "Fraunces"),
    (r"""(['"]?)Alegreya\1(?=\s*[,;'"`}])""", "Fraunces"),
    (r"""(['"]?)(Manrope|Karla|Archivo|Inter)\1(?=\s*[,;'"`}])""", "Instrument Sans"),
]


def swap_fonts(text: str) -> str:
    for pat, new in SWAPS:
        text = re.sub(r'(?<![\w/=+-])' + pat, new, text)
    return text


def integrate(app: str) -> None:
    root = SRC / 'apps' / app
    html = root / 'index.html'
    depth = '../../'
    doc = html.read_text(encoding='utf-8')
    if MARK not in doc:
        doc = re.sub(r'<link[^>]+fonts\.googleapis\.com/css2[^>]*>\s*', '', doc)
        head_open = re.search(r'<head[^>]*>', doc)
        inject_top = (f'\n{MARK}\n<script src="{depth}shared/ponte.js" data-app="{app}"></script>\n'
                      f'<link rel="stylesheet" href="{FONTS}">\n')
        doc = doc[:head_open.end()] + inject_top + doc[head_open.end():]
        doc = doc.replace('</head>', f'<link rel="stylesheet" href="{depth}shared/acervo.css">\n'
                                     f'<link rel="stylesheet" href="{depth}shared/adapt/{app}.css">\n</head>', 1)
    # troca de fontes fora das tags <script src> e links
    doc = swap_fonts(doc)
    html.write_text(doc, encoding='utf-8')
    for f in root.rglob('*'):
        if f.suffix in ('.css', '.js') and f.is_file():
            f.write_text(swap_fonts(f.read_text(encoding='utf-8')), encoding='utf-8')
    print('integrado:', app)


if __name__ == '__main__':
    for a in sys.argv[1:]:
        integrate(a)
