/* dc-lite: roda fora do canvas de design um arquivo .dc.html (template com sc-if, sc-for e {{ }}).
   Só interpreta o formato: o visual e a lógica vêm intactos do arquivo original da Estante. */
(function () {
  var EVENTS = { onclick: 'click', onsubmit: 'submit', onerror: 'error', onload: 'load', onloadeddata: 'loadeddata', onmousemove: 'mousemove', onmouseenter: 'mouseenter', onmouseleave: 'mouseleave' };
  var ONLY = /^\{\{\s*([\w$.]+)\s*\}\}$/;
  var ANY = /\{\{\s*([\w$.]+)\s*\}\}/g;
  var VALUED = { INPUT: 1, TEXTAREA: 1, SELECT: 1 };

  function get(scope, path) {
    var parts = path.split('.'), v = scope[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function text(scope, s) { return s.replace(ANY, function (_, p) { var v = get(scope, p); return v == null || v === false ? '' : String(v); }); }
  function changeEvent(el) {
    if (el.tagName === 'TEXTAREA') return 'input';
    if (el.tagName === 'INPUT' && !/^(file|checkbox|radio)$/i.test(el.type)) return 'input';
    return 'change';
  }
  function listen(el) {
    if (!el.__h) return;
    el.__l = el.__l || {};
    Object.keys(el.__h).forEach(function (t) {
      if (el.__l[t]) return;
      el.__l[t] = true;
      el.addEventListener(t, function (e) { var f = el.__h && el.__h[t]; if (typeof f === 'function') f(e); });
    });
  }

  function build(node, scope, out) {
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) { out.appendChild(document.createTextNode(c.nodeValue.indexOf('{{') >= 0 ? text(scope, c.nodeValue) : c.nodeValue)); continue; }
      if (c.nodeType !== 1) continue;
      var tag = c.localName;
      if (tag === 'sc-if') { if (get(scope, (ONLY.exec(c.getAttribute('value')) || [])[1] || '')) build(c, scope, out); continue; }
      if (tag === 'sc-for') {
        var list = get(scope, (ONLY.exec(c.getAttribute('list')) || [])[1] || '') || [];
        var as = c.getAttribute('as');
        for (var i = 0; i < list.length; i++) { var s = Object.create(scope); s[as] = list[i]; build(c, s, out); }
        continue;
      }
      var el = document.importNode(c, false);
      var attrs = Array.prototype.slice.call(c.attributes);
      for (var a = 0; a < attrs.length; a++) {
        var name = attrs[a].name, val = attrs[a].value, lname = name.toLowerCase();
        if (lname.indexOf('hint-') === 0) { el.removeAttribute(name); continue; }
        if (lname.indexOf('on') === 0) {
          el.removeAttribute(name);
          var m = ONLY.exec(val);
          var f = m ? get(scope, m[1]) : null;
          if (typeof f === 'function') { el.__h = el.__h || {}; el.__h[lname === 'onchange' ? changeEvent(el) : (EVENTS[lname] || lname.slice(2))] = f; }
          continue;
        }
        if (val.indexOf('{{') < 0) continue;
        var only = ONLY.exec(val), v;
        if (only) {
          v = get(scope, only[1]);
          if (v == null || v === false) el.removeAttribute(name);
          else el.setAttribute(name, v === true ? '' : String(v));
        } else { v = text(scope, val); el.setAttribute(name, v); }
        if (lname === 'value' && VALUED[el.tagName]) el.__val = v == null || v === false ? '' : String(v);
      }
      if (el.hasAttribute && el.hasAttribute('muted')) el.muted = true;
      build(c, scope, el);
      listen(el);
      out.appendChild(el);
    }
    return out;
  }

  function setVal(a, v) {
    if (v === undefined || (a.tagName === 'INPUT' && a.type === 'file')) return;
    if (a.value !== v) a.value = v;
  }
  function morph(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.parentNode.replaceChild(b, a); setDeep(b); return; }
    if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    var i, at = a.attributes, bt = b.attributes;
    for (i = at.length - 1; i >= 0; i--) if (!b.hasAttribute(at[i].name)) a.removeAttribute(at[i].name);
    for (i = 0; i < bt.length; i++) if (a.getAttribute(bt[i].name) !== bt[i].value) a.setAttribute(bt[i].name, bt[i].value);
    a.__h = b.__h; listen(a);
    morphChildren(a, b);
    if (VALUED[a.tagName]) setVal(a, b.__val);
  }
  function morphChildren(a, b) {
    var ac = Array.prototype.slice.call(a.childNodes), bc = Array.prototype.slice.call(b.childNodes), i;
    for (i = 0; i < bc.length; i++) {
      if (i < ac.length) morph(ac[i], bc[i]);
      else { a.appendChild(bc[i]); setDeep(bc[i]); }
    }
    for (i = bc.length; i < ac.length; i++) a.removeChild(ac[i]);
  }
  function setDeep(n) {
    if (n.nodeType !== 1) return;
    if (VALUED[n.tagName]) setVal(n, n.__val);
    for (var c = n.firstChild; c; c = c.nextSibling) setDeep(c);
  }

  var pending = false, app = null;
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (p) {
    var patch = typeof p === 'function' ? p(this.state, this.props) : p;
    this.state = Object.assign({}, this.state, patch);
    if (!pending) { pending = true; Promise.resolve().then(render); }
  };
  function render() {
    pending = false;
    var vals = app.comp.renderVals();
    var fresh = build(app.tpl, vals, document.createElement('div'));
    morphChildren(app.root, fresh);
    if (app.after) app.after(app.comp);
  }
  window.DCLogic = DCLogic;
  window.dcLite = {
    mount: function (Comp, opts) {
      app = { tpl: opts.template.content, root: opts.root, after: opts.after };
      app.comp = new Comp(opts.props || {});
      if (opts.before) opts.before(app.comp);
      render();
      return app.comp;
    }
  };
})();
