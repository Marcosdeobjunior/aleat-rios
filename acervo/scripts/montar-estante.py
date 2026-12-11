"""Monta src/apps/estante/index.html a partir do arquivo original do canvas (fontes/estante/Main.dc.html).

Uso:  python3 scripts/montar-estante.py

O template, o CSS e o script da Estante entram sem nenhuma alteração. Só muda:
- os cursores, que no canvas eram /_blob/… e aqui são arquivos em apps/estante/cursores/;
- o formato do canvas é interpretado por apps/estante/dc-lite.js;
- os itens passam a ser salvos (navegador e conta), o que o protótipo não fazia.
"""
import html
import json
import pathlib
import re
import shutil

BASE = pathlib.Path(__file__).resolve().parent.parent
SRC = BASE / 'fontes' / 'estante' / 'Main.dc.html'
OUT = BASE / 'src' / 'apps' / 'estante'
CURSORES = {
    '8d57fc0e1970df6e0c76247f807979e6': 'cursores/livros.svg',
    '98b0cd0d1ecea7516cfc9d202cb6f2a8': 'cursores/mangas.svg',
    '4842f569a7cdb7369e94f0748070e294': 'cursores/telas.svg',
}

PERSIST = r"""
{
  const KEY = 'estante-original:v1';
  const strip = (items, dropData) => items.map((x) => {
    const y = Object.assign({}, x);
    for (const k of ['cover', 'trailer']) {
      const v = String(y[k] || '');
      if (/^blob:/.test(v) || (dropData && /^data:/.test(v))) { y[k] = ''; if (k === 'cover') y.coverVideo = false; }
    }
    return y;
  });
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  let last = '', cloud = null, ready = false, timer = 0;
  function toCloud(st) {
    if (!cloud || !ready) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const full = JSON.stringify({ items: strip(st.items, false), nextId: st.nextId });
      cloud.set({ json: full, savedAt: Date.now() }).catch(() => {
        cloud.set({ json: JSON.stringify({ items: strip(st.items, true), nextId: st.nextId }), savedAt: Date.now() }).catch(() => {});
      });
    }, 800);
  }
  function persist(st) {
    const s = JSON.stringify({ items: strip(st.items, false), nextId: st.nextId });
    if (s === last) return;
    last = s;
    try { localStorage.setItem(KEY, s); } catch (e) {
      try { localStorage.setItem(KEY, JSON.stringify({ items: strip(st.items, true), nextId: st.nextId })); } catch (_) {}
    }
    toCloud(st);
  }
  const comp = dcLite.mount(Component, {
    template: document.getElementById('dc-tpl'),
    root: document.getElementById('dc-root'),
    props: __PROPS__,
    before(c) {
      if (saved && Array.isArray(saved.items)) { c.state.items = saved.items; c.state.nextId = saved.nextId || c.state.nextId; }
      last = JSON.stringify({ items: strip(c.state.items, false), nextId: c.state.nextId });
    },
    after(c) { persist(c.state); }
  });
  (async () => {
    try {
      if (!window.claude || typeof window.claude.use !== 'function') return;
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      const id = db && user && await user.id();
      if (!id) return;
      const ref = db.doc('data/users/' + id + '/estante');
      const snap = await ref.get();
      cloud = ref;
      if (snap.exists && snap.data() && snap.data().json) {
        const v = JSON.parse(snap.data().json);
        ready = true;
        if (Array.isArray(v.items)) comp.setState({ items: v.items, nextId: v.nextId || comp.state.nextId });
      } else if (!(snap.metadata && snap.metadata.fromCache)) {
        ready = true;
        toCloud(comp.state);
      }
    } catch (e) {}
  })();
}
"""


def main() -> None:
    doc = SRC.read_text(encoding='utf-8')
    helmet = re.search(r'<helmet>(.*?)</helmet>', doc, re.S).group(1)
    for blob, path in CURSORES.items():
        helmet = helmet.replace('/_blob/' + blob, path)
    body = re.search(r'<x-dc>(.*)</x-dc>', doc, re.S).group(1)
    body = re.sub(r'<helmet>.*?</helmet>', '', body, flags=re.S)
    m = re.search(r'<script type="text/x-dc" data-dc-script data-props=\'([^\']*)\'>(.*?)</script>', doc, re.S)
    meta, script = json.loads(html.unescape(m.group(1))), m.group(2)
    props = {k: v['default'] for k, v in meta.items() if not k.startswith('$') and 'default' in v}
    title = re.search(r'<title>(.*?)</title>', doc).group(1)
    page = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="claude:search" content="Estante pessoal de livros, mangás, filmes e séries com três salas de visual próprio: biblioteca verde e dourada, página de mangá com retícula e onomatopeias, e sala de cinema escura. Marque o que quer ver, está vendo ou terminou, dê estrelas, avance páginas, capítulos e episódios e troque capas e trailers.">
<script src="../../shared/ponte.js" data-app="estante"></script>
{helmet.strip()}
</head>
<body>
<div id="dc-root"></div>
<template id="dc-tpl">{body}</template>
<script src="dc-lite.js"></script>
<script>{script}</script>
<script>{PERSIST.replace('__PROPS__', json.dumps(props))}</script>
</body>
</html>
"""
    (OUT / 'index.html').write_text(page, encoding='utf-8')
    shutil.copytree(BASE / 'fontes' / 'estante' / 'cursores', OUT / 'cursores', dirs_exist_ok=True)
    print('estante montada:', props)


if __name__ == '__main__':
    main()
