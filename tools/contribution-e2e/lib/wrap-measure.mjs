// Text-wrapping check: the measurement that runs IN the page (tools/contribution-e2e/text-wrap.mjs uses it on the local stack). It only
// reads the page (sizes and styles); it changes nothing. measure(marks) returns the code to evaluate; marks are the starts of the long
// texts, so the check can tell whether a page shows any of them.
const J = JSON.stringify;
export const measure = (MARKS) => `(function(){
  var MARKS = ${J(MARKS)}, out = { hscroll: document.scrollingElement.scrollWidth > window.innerWidth + 1, outside: [], broken: [], covers: [], texts: 0, long: 0 };
  var styles = new Map();
  function st(e){ var s = styles.get(e); if (!s) { s = getComputedStyle(e); styles.set(e, s); } return s; }
  function name(e){ var s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id; var c = typeof e.className === 'string' ? e.className.trim() : ''; if (c) s += '.' + c.split(/\\s+/).slice(0, 2).join('.'); return s; }
  function gone(e){ for (var x = e; x && x !== document.documentElement; x = x.parentElement) { var s = st(x); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return true; if (x.getAttribute('aria-hidden') === 'true' || x.hidden) return true; } return false; }
  function srOnly(e){ for (var x = e; x && x !== document.body; x = x.parentElement) { var r = x.getBoundingClientRect(), s = st(x); if (s.position === 'absolute' && r.width <= 2 && r.height <= 2) return true; } return false; }
  function scrollsX(e){ return /(auto|scroll)/.test(st(e).overflowX); }
  function ellipsis(e){ var s = st(e); return s.textOverflow === 'ellipsis' && /(hidden|clip)/.test(s.overflowX); }
  // the boxes around a rectangle: it must stay inside each one, up to the page (the first box that scrolls sideways ends the walk)
  function check(L, R, from, label, top){
    for (var b = from; b && b !== document.documentElement; b = b.parentElement) {
      if (b !== from && scrollsX(b)) return;
      var s = st(b);
      if (s.display === 'inline' || s.display === 'contents') continue;
      if (ellipsis(b)) return;
      var r = b.getBoundingClientRect(), left = r.left + (parseFloat(s.borderLeftWidth) || 0), right = r.right - (parseFloat(s.borderRightWidth) || 0);
      if (R > right + 1 || L < left - 1) { out.outside.push({ text: label, box: name(b), by: Math.round(Math.max(R - right, left - L)), top: Math.round(top || 0) }); return; }
      if (s.position === 'fixed' || s.position === 'absolute') return; // its own layer (a dialog, a drawer): the page's boxes are not around it
    }
  }
  var controls = Array.prototype.filter.call(document.querySelectorAll('button, .btn, [role="button"], img, svg, input, select, textarea'), function(c){
    var r = c.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !gone(c) && !c.closest('.recharts-wrapper');
  }).map(function(c){ // only the part of a control on the screen counts (a row scrolled out of view inside its table's box is not there)
    var r = c.getBoundingClientRect(), k = clipOf(c.parentElement || c);
    if (k) r = { left: Math.max(r.left, k.left), right: Math.min(r.right, k.right), top: Math.max(r.top, k.top), bottom: Math.min(r.bottom, k.bottom) };
    return { el: c, r: r };
  }).filter(function(c){ return c.r.right - c.r.left > 1 && c.r.bottom - c.r.top > 1; });
  var LAYERS = 'dialog, [role="dialog"], [aria-modal="true"], .rv-pp-drawer, .rv-pp-modal, .cw-modal, .cw-drawer';
  // the box that cuts a text off (overflow hidden or clip, e.g. a one-line name with "…"; or a box that scrolls, e.g. a table with its
  // own height: the rows scrolled out of view are not on the screen): only the part inside it can cover anything
  function clipOf(e){ for (var x = e, i = 0; x && x !== document.body && i < 14; x = x.parentElement, i++) { var s = st(x); if (/(hidden|clip|auto|scroll)/.test(s.overflowX + ' ' + s.overflowY)) return x.getBoundingClientRect(); } return null; }
  var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode()) && out.texts < 8000) {
    if (!n.data.trim()) continue;
    var el = n.parentElement;
    // charts draw their own labels (SVG and positioned legends): not text in a box
    if (!el || el.closest('script,style,noscript,template,textarea,select,option,svg,head,.recharts-wrapper')) continue;
    if (gone(el) || srOnly(el)) continue;
    // the characters' boxes, spaces left out (a space at the end of a wrapped line may hang past the line's edge: that is normal)
    var rects = [], wm, wre = /\\S+/g;
    while ((wm = wre.exec(n.data))) {
      var wrg = document.createRange(); wrg.setStart(n, wm.index); wrg.setEnd(n, wm.index + wm[0].length);
      Array.prototype.forEach.call(wrg.getClientRects(), function(r){ if (r.width > 0.5 && r.height > 0.5) rects.push(r); });
    }
    if (!rects.length) continue;
    var L = Infinity, R = -Infinity, TOP = Infinity;
    rects.forEach(function(r){ L = Math.min(L, r.left); R = Math.max(R, r.right); TOP = Math.min(TOP, r.top); });
    if (R < 0 || L > window.innerWidth) continue; // parked off-screen on purpose (a "Skip to main content" link until it is focused)
    out.texts++;
    if (MARKS.some(function(k){ return n.data.indexOf(k) >= 0; })) out.long++;
    check(L, R, el, n.data.trim().slice(0, 50), TOP + window.scrollY); // top: where it is on the page (for a screenshot crop)
    var re = /[A-Za-z]{4,}/g, m; // a word of fewer than 20 letters is never broken inside ...
    while ((m = re.exec(n.data))) {
      if (m[0].length >= 20) continue;
      var s0 = m.index, e0 = m.index + m[0].length; // ... unless it is part of a long string (a file name, a link, an email address)
      while (s0 > 0 && !/\\s/.test(n.data[s0 - 1])) s0--;
      while (e0 < n.data.length && !/\\s/.test(n.data[e0])) e0++;
      if (e0 - s0 >= 20) continue;
      var wr = document.createRange(); wr.setStart(n, m.index); wr.setEnd(n, m.index + m[0].length);
      var ws = Array.prototype.filter.call(wr.getClientRects(), function(x){ return x.width > 0.5; });
      if (ws.length > 1 && Math.abs(ws[0].top - ws[ws.length - 1].top) > 2) out.broken.push(m[0] + ' in ' + name(el));
    }
    // an open drawer or dialog lies over the page: text inside it is compared with its own controls only, page text with the page's
    var layer = el.closest(LAYERS);
    var own = el.closest('button, a, [role="button"]'), cut = clipOf(el);
    if (own && /(absolute|fixed)/.test(st(own).position)) cut = { left: 0, right: -1, top: 0, bottom: -1 }; // an overlay button by design ("Show" in a password field)
    for (var i = 0; i < controls.length; i++) {
      var c = controls[i];
      if (c.el.contains(el) || el.contains(c.el) || st(c.el).position === 'fixed') continue;
      if ((c.el.closest(LAYERS) || null) !== (layer || null)) continue;
      for (var k = 0; k < rects.length; k++) {
        var t = rects[k];
        if (cut) t = { left: Math.max(t.left, cut.left), right: Math.min(t.right, cut.right), top: Math.max(t.top, cut.top), bottom: Math.min(t.bottom, cut.bottom) };
        var ox = Math.min(t.right, c.r.right) - Math.max(t.left, c.r.left), oy = Math.min(t.bottom, c.r.bottom) - Math.max(t.top, c.r.top);
        if (ox > 2 && oy > 2) { out.covers.push(n.data.trim().slice(0, 40) + ' over ' + name(c.el)); break; }
      }
    }
  }
  // form fields: the field itself stays inside its box (a long value scrolls inside a one-line field; a textarea wraps)
  Array.prototype.forEach.call(document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea'), function(f){
    if (gone(f) || srOnly(f)) return;
    var r = f.getBoundingClientRect(); if (r.width < 2) return;
    check(r.left, r.right, f.parentElement, '[field ' + name(f) + ']', r.top + window.scrollY);
  });
  // for review (not a failure): boxes that scroll sideways on purpose and do scroll here (a wide table inside its card)
  out.scrollers = Array.prototype.filter.call(document.querySelectorAll('body *'), function(e){ return e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && scrollsX(e) && !gone(e); })
    .slice(0, 6).map(function(e){ return name(e) + ' +' + (e.scrollWidth - e.clientWidth) + 'px'; });
  out.outside = out.outside.slice(0, 12); out.broken = out.broken.slice(0, 8); out.covers = out.covers.slice(0, 8);
  return out;
})()`;
