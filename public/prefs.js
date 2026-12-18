// Reader settings from the settings sheet, applied before the page is drawn so nothing jumps.
// Saved only in this browser (localStorage). public/app.js changes them; this file only reads them.
(function () {
  try {
    var d = document.documentElement, s = window.localStorage;
    var ts = s.getItem('pref-ts');
    if (ts === 's' || ts === 'l' || ts === 'xl') d.setAttribute('data-ts', ts);
    // Pinch zoom: the reader's choice, otherwise off in the installed app (where it should feel like an app)
    // and on in a browser tab.
    var z = s.getItem('pref-zoom');
    if (z !== 'on' && z !== 'off') {
      var app = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
      z = app ? 'off' : 'on';
    }
    if (z === 'off') {
      d.setAttribute('data-zoom', 'off');
      var m = document.querySelector('meta[name="viewport"]');
      if (m) m.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no');
    }
  } catch (e) { /* private mode or storage blocked: defaults */ }
})();

// Tab order: which sections sit in the bottom bar (first four) and the header (first four, or six on a wide
// screen); the rest are under "More". Saved as 'tabs-v1' (a JSON list of keys). The rules go into the empty
// <style id="tabs-css"> through the CSS object model (allowed by the page's CSP; its empty text is hashed).
// Without this script, styles.css falls back to the default order (html:not(.tabs-ok) rules).
(function () {
  var TABS = ['news', 'dev', 'ratings', 'favs', 'health', 'timeline', 'orgs', 'daily', 'weekly', 'glossary'];
  var clean = function (o) {
    var out = [];
    (Array.isArray(o) ? o : []).forEach(function (k) { if (TABS.indexOf(k) >= 0 && out.indexOf(k) < 0) out.push(k); });
    TABS.forEach(function (k) { if (out.indexOf(k) < 0) out.push(k); });
    return out;
  };
  var rules = function (o) {
    var a = [], mid = '', wide = '';
    o.forEach(function (k, i) {
      var q = '[data-k="' + k + '"]';
      a.push(':root .tabbar ' + q + ',:root .more-list ' + q + ',:root .nav ' + q + ',:root .more-menu ' + q + '{order:' + i + '}');
      a.push(':root ' + (i < 4 ? '.more-list ' : '.tabbar ') + q + '{display:none}');
      mid += ':root ' + (i < 4 ? '.more-menu ' : '.nav > ') + q + '{display:none}';
      wide += ':root ' + (i < 6 ? '.more-menu ' : '.nav > ') + q + '{display:none}';
    });
    a.push('@media (min-width:761px) and (max-width:1099px){' + mid + '}');
    a.push('@media (min-width:1100px){' + wide + '}');
    return a;
  };
  var apply = function (o) {
    var el = document.getElementById('tabs-css');
    var sh = el && el.sheet;
    if (!sh) return false;
    try {
      while (sh.cssRules.length) sh.deleteRule(0);
      rules(o).forEach(function (r) { sh.insertRule(r, sh.cssRules.length); });
      document.documentElement.classList.add('tabs-ok');
      return true;
    } catch (e) { return false; }
  };
  var saved = null;
  try { saved = JSON.parse(window.localStorage.getItem('tabs-v1') || 'null'); } catch (e) { /* none */ }
  var order = clean(saved);
  window.aiTabs = { TABS: TABS, order: order, clean: clean, apply: function (o) { window.aiTabs.order = clean(o); return apply(window.aiTabs.order); } };
  apply(order);
})();
