/* Acervo · ponte entre o hub e cada app (carregada primeiro no <head> de cada app).
   - Repassa as capacidades do Claude (db, user, sample, downloads, mcp…) da página do hub para o app.
   - Isola o banco de cada app: data/users/<id>/… vira data/users/<id>/apps/<app>/…
   - Sincroniza o tema com o hub e repassa atalhos de teclado (Ctrl/⌘+K, Alt+←). */
(function () {
  var me = document.currentScript;
  var app = (me && me.dataset.app) || 'app';
  var top = null;
  try { if (window.parent !== window && window.parent.acervo) top = window.parent; } catch (e) { top = null; }
  document.documentElement.classList.add('in-acervo');
  if (!top) { document.documentElement.classList.remove('in-acervo'); return; }

  /* ---------- tema ---------- */
  function syncTheme() {
    try {
      var t = top.acervo.theme();
      if (document.documentElement.dataset.theme !== t) document.documentElement.dataset.theme = t;
    } catch (e) {}
  }
  syncTheme();
  top.addEventListener('acervo-theme', syncTheme);
  // alguns apps definem o próprio tema ao iniciar: o hub manda
  new MutationObserver(function () { syncTheme(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- capacidades do Claude ---------- */
  function rw(p) {
    p = String(p).replace(/^\/+/, '');
    var m = /^data\/users\/([^/]+)(?:\/(.*))?$/.exec(p);
    if (m) return 'data/users/' + m[1] + '/apps/' + app + (m[2] ? '/' + m[2] : '');
    return 'apps/' + app + '/' + p;
  }
  function wrapDb(db) {
    var w = {};
    var seen = {};
    var o = db;
    while (o && o !== Object.prototype) {
      Object.getOwnPropertyNames(o).forEach(function (k) {
        if (seen[k] || k === 'constructor') return;
        seen[k] = 1;
        var v = db[k];
        w[k] = typeof v === 'function' ? v.bind(db) : v;
      });
      o = Object.getPrototypeOf(o);
    }
    w.doc = function (p) { return db.doc(rw(p)); };
    w.collection = function (p) { return db.collection(rw(p)); };
    return w;
  }
  function parentClaude() {
    return new Promise(function (res) {
      var t0 = Date.now();
      (function look() {
        var c = null;
        try { c = top.claude; } catch (e) {}
        if (c && typeof c.use === 'function') return res(c);
        if (Date.now() - t0 > 8000) return res(null);
        setTimeout(look, 60);
      })();
    });
  }
  var cache = {};
  var bridge = {
    use: function (name) {
      if (!cache[name]) {
        cache[name] = parentClaude().then(function (c) {
          if (!c) return null;
          return c.use(name).then(function (ns) { return ns && name === 'db' ? wrapDb(ns) : ns; });
        });
      }
      return cache[name];
    }
  };
  try {
    Object.defineProperty(window, 'claude', { value: bridge, configurable: true, writable: true });
  } catch (e) { window.claude = bridge; }

  /* ---------- teclado e foco ---------- */
  addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); top.acervo.palette(); }
    else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); top.acervo.home(); }
  }, true);
  addEventListener('load', function () { try { top.acervo.loaded(app); } catch (e) {} });
})();
