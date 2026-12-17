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
