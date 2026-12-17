// Read-aloud with the browser's built-in Web Speech API. Nothing is sent to a server.
// One player bar (rendered by the server, hidden until used) gives pause/resume, stop and speed.
// Speech is spoken one sentence-sized chunk at a time, so pause, resume and a speed change all work
// the same way in every browser: stop the engine and carry on from the current chunk.
(() => {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  const buttons = document.querySelectorAll('button.tts');
  const bar = document.querySelector('.player');
  const toggle = bar && bar.querySelector('.pl-toggle');
  const stopBtn = bar && bar.querySelector('.pl-stop');
  const speedSel = bar && bar.querySelector('.pl-speed select');
  const status = bar && bar.querySelector('.player-status');
  const titleEl = bar && bar.querySelector('.player-title');
  const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
  let rate = Number(localStorage.getItem('tts-rate')) || 1;
  if (!RATES.includes(rate)) rate = 1;
  if (speedSel) speedSel.value = String(rate);

  let active = null, list = [], idx = 0, paused = false, voice = null, lang = 'tr-TR', gen = 0;

  const pickVoice = (l) => {
    const voices = synth.getVoices();
    const base = l.slice(0, 2).toLowerCase();
    return voices.find((v) => v.lang && v.lang.toLowerCase() === l.toLowerCase() && v.localService)
      || voices.find((v) => v.lang && v.lang.toLowerCase().replace('_', '-').startsWith(base))
      || null;
  };

  // Chrome stops long utterances (~15 s), so speak sentence-sized chunks.
  const chunks = (text) => {
    const parts = text.replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*\s*/g) || [text];
    const out = [];
    let cur = '';
    for (const p of parts) {
      if ((cur + p).length > 220 && cur) { out.push(cur.trim()); cur = ''; }
      cur += p;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };

  const setBtn = (btn, on) => {
    if (!btn) return;
    btn.classList.toggle('playing', on);
    const label = on ? btn.dataset.stop : btn.dataset.label;
    btn.querySelector('span').textContent = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-pressed', String(on));
  };

  const showBar = (on) => {
    if (!bar) return;
    bar.hidden = !on;
    document.body.classList.toggle('has-player', on);
  };
  const setToggle = () => {
    if (!toggle) return;
    toggle.classList.toggle('paused', paused);
    toggle.setAttribute('aria-label', paused ? toggle.dataset.resume : toggle.dataset.pause);
    toggle.title = toggle.getAttribute('aria-label');
    if (status) status.textContent = `${paused ? toggle.dataset.pausedText : toggle.dataset.readingText} · ${Math.min(idx + 1, list.length)}/${list.length}`;
  };

  // iOS Safari keeps a paused engine paused across cancel(), and sometimes never fires onend.
  const hardCancel = () => {
    try { if (synth.paused) synth.resume(); } catch (_) { /* ignore */ }
    try { synth.cancel(); } catch (_) { /* ignore */ }
  };
  let startedAt = 0, watch = null;
  const stopWatch = () => { clearInterval(watch); watch = null; };
  // If the engine went quiet without telling us, move on (or end) instead of leaving the bar stuck.
  const startWatch = () => {
    stopWatch();
    watch = setInterval(() => {
      if (!active) { stopWatch(); return; }
      if (paused || synth.speaking || synth.pending || Date.now() - startedAt < 1500) return;
      speakFrom(idx + 1);
    }, 1000);
  };

  const speakFrom = (i) => {
    const my = ++gen;
    hardCancel();
    idx = i;
    if (idx >= list.length) { finish(); return; }
    const u = new SpeechSynthesisUtterance(list[idx]);
    u.lang = lang;
    if (voice) u.voice = voice;
    u.rate = rate;
    u.onend = () => { if (my === gen && !paused) speakFrom(idx + 1); };
    u.onerror = (e) => { if (my === gen && e.error !== 'interrupted' && e.error !== 'canceled') finish(); };
    setToggle();
    startedAt = Date.now();
    synth.speak(u);
    startWatch();
  };

  // Close the player: hide the bar first, so it always goes away even if the engine misbehaves.
  const finish = () => {
    gen++;
    stopWatch();
    showBar(false);
    const b = active;
    active = null; list = []; idx = 0; paused = false;
    try { setBtn(b, false); } catch (_) { /* ignore */ }
    hardCancel();
  };

  const play = (btn) => {
    finish();
    lang = btn.dataset.lang;
    voice = pickVoice(lang);
    list = chunks(btn.dataset.tts || '');
    if (titleEl) titleEl.textContent = (list[0] || '').replace(/[.!?…]+$/, '');
    active = btn;
    paused = false;
    setBtn(btn, true);
    showBar(true);
    speakFrom(0);
  };

  const pause = () => { if (!active || paused) return; paused = true; gen++; hardCancel(); setToggle(); };
  const resume = () => { if (!active || !paused) return; paused = false; speakFrom(idx); };

  buttons.forEach((btn) => {
    btn.hidden = false;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (active === btn) finish(); else play(btn);
    });
  });
  toggle && toggle.addEventListener('click', () => (paused ? resume() : pause()));
  stopBtn && stopBtn.addEventListener('click', () => { const b = active; finish(); b && b.focus(); });
  speedSel && speedSel.addEventListener('change', () => {
    rate = Number(speedSel.value) || 1;
    try { localStorage.setItem('tts-rate', String(rate)); } catch (_) { /* private mode */ }
    if (active && !paused) speakFrom(idx);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && active) finish(); });
  window.ttsActive = () => !!active && !paused;
  synth.getVoices();
  if ('onvoiceschanged' in synth) synth.onvoiceschanged = () => { synth.getVoices(); if (active && !voice) voice = pickVoice(lang); };
  window.addEventListener('pagehide', () => finish());
})();

// Featured stories slider: arrows, dots, keyboard, pausable autoplay. Without JS it is a swipeable strip.
(() => {
  const root = document.querySelector('.slider');
  if (!root) return;
  const track = root.querySelector('.slides');
  const slides = [...root.querySelectorAll('.slide')];
  const ctl = root.querySelector('.slider-ctl');
  if (!track || slides.length < 2 || !ctl) return;
  ctl.hidden = false;
  const dots = [...ctl.querySelectorAll('.dot-btn')];
  const pauseBtn = ctl.querySelector('.sl-pause');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const DELAY = 7000;
  let index = 0, timer = null, userPaused = reduce.matches, hover = false;

  const current = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  const mark = (i) => {
    index = i;
    dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    slides.forEach((s, k) => {
      s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
      s.querySelectorAll('a, button').forEach((el) => { el.tabIndex = k === i ? 0 : -1; });
    });
  };
  const go = (i, smooth = true) => {
    const n = (i + slides.length) % slides.length;
    track.scrollTo({ left: n * track.clientWidth, behavior: smooth && !reduce.matches ? 'smooth' : 'auto' });
    mark(n);
  };
  const speaking = () => (window.ttsActive ? window.ttsActive() : false);
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    stop();
    if (userPaused || hover || document.hidden) return;
    timer = setInterval(() => { if (!speaking()) go(index + 1); }, DELAY);
  };
  const setPaused = (p) => {
    userPaused = p;
    pauseBtn.setAttribute('aria-pressed', String(p));
    pauseBtn.setAttribute('aria-label', p ? pauseBtn.dataset.play : pauseBtn.dataset.pause);
    pauseBtn.classList.toggle('paused', p);
    p ? stop() : start();
  };

  ctl.querySelector('.sl-prev').addEventListener('click', () => { go(index - 1); setPaused(true); });
  ctl.querySelector('.sl-next').addEventListener('click', () => { go(index + 1); setPaused(true); });
  dots.forEach((d) => d.addEventListener('click', () => { go(Number(d.dataset.i)); setPaused(true); }));
  pauseBtn.addEventListener('click', () => setPaused(!userPaused));
  track.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); setPaused(true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); setPaused(true); }
  });
  let raf = 0;
  track.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const i = current(); if (i !== index) mark(i); }); }, { passive: true });
  root.addEventListener('pointerenter', () => { hover = true; stop(); });
  root.addEventListener('pointerleave', () => { hover = false; start(); });
  root.addEventListener('focusin', () => { hover = true; stop(); });
  root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) { hover = false; start(); } });
  track.addEventListener('touchstart', () => setPaused(true), { passive: true });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  window.addEventListener('resize', () => go(index, false));
  reduce.addEventListener?.('change', (e) => { if (e.matches) setPaused(true); });
  mark(0);
  setPaused(userPaused);
})();

// Installable app (PWA): register the service worker.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {}); });
}

// "Install as an app". Chromium browsers (Android, desktop) give a one-tap install through beforeinstallprompt.
// iOS cannot be triggered from code, so there we show the Share → Add to Home Screen steps.
// Nothing shows when the site already runs as an installed app. Closing the banner is remembered for 30 days.
(() => {
  const mm = (q) => window.matchMedia && window.matchMedia(q).matches;
  const standalone = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || mm('(display-mode: minimal-ui)') || navigator.standalone === true;
  if (standalone) { document.documentElement.classList.add('is-app'); return; }
  const ua = navigator.userAgent || '';
  // ?ios-guide=phone or ?ios-guide=pad previews the iOS steps in any browser (for checking the layout).
  const preview = new URLSearchParams(location.search).get('ios-guide');
  const ios = !!preview || /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const btn = document.querySelector('.install-btn');
  const foot = document.querySelector('.install-foot');
  const banner = document.querySelector('.install-banner');
  const sheet = document.getElementById('install-sheet');
  const KEY = 'install-dismissed';
  let deferred = null;
  // Count visits once per browser session; the install banner waits for a second visit.
  let visits = 1;
  try {
    visits = Number(localStorage.getItem('visits') || 0);
    if (!sessionStorage.getItem('visit-counted')) { visits += 1; localStorage.setItem('visits', String(visits)); sessionStorage.setItem('visit-counted', '1'); }
  } catch (_) { /* private mode */ }
  const dismissedRecently = () => { try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < 30 * 864e5; } catch (_) { return false; } };
  const showEntry = () => {
    if (btn) btn.hidden = false;
    if (foot) foot.hidden = false;
    if (!banner || dismissedRecently() || !window.matchMedia('(max-width: 760px)').matches) return;
    const show = () => { if (!banner.hidden || document.body.classList.contains('has-player')) return; banner.hidden = false; document.body.classList.add('has-banner'); };
    if (visits >= 2) { show(); return; }
    const onScroll = () => { if (window.scrollY > 900) { window.removeEventListener('scroll', onScroll); show(); } };
    window.addEventListener('scroll', onScroll, { passive: true });
  };
  const hideAll = () => {
    [btn, foot, banner].forEach((el) => { if (el) el.hidden = true; });
    document.body.classList.remove('has-banner');
  };
  // iPad Safari keeps Share next to the address bar at the top; iPhone Safari has it in the bottom bar.
  // (A web page cannot open Safari's own Share menu: navigator.share opens a different sheet with no "Add to Home Screen".)
  const pad = preview ? preview === 'pad' : ios && (/iPad/.test(ua) || navigator.platform === 'MacIntel');
  const openGuide = (opener) => {
    if (!sheet) return;
    const h = sheet.querySelector('h2');
    sheet.querySelector('.steps-ios').hidden = !ios;
    const s1 = sheet.querySelector('.ios-step1');
    if (pad && s1 && s1.dataset.pad) s1.textContent = s1.dataset.pad;
    const ptr = sheet.querySelector('.ios-pointer');
    if (ptr) ptr.hidden = !ios;
    sheet.classList.toggle('ios-phone', ios && !pad);
    sheet.classList.toggle('ios-pad', pad);
    sheet.querySelector('.steps-other').hidden = ios;
    h.textContent = ios ? h.dataset.ios : h.dataset.other;
    if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
    sheet.addEventListener('close', () => { if (opener && opener.isConnected && !opener.hidden) opener.focus(); }, { once: true });
  };
  const install = async (opener) => {
    if (deferred) {
      const d = deferred; deferred = null;
      try {
        await d.prompt();
        const r = await d.userChoice;
        if (r && r.outcome === 'accepted') hideAll();
        return;
      } catch (_) { /* the browser would not show its own prompt: fall back to the written steps */ }
    }
    openGuide(opener);
  };
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; showEntry(); });
  window.addEventListener('appinstalled', () => { deferred = null; hideAll(); });
  // iOS never fires beforeinstallprompt, so offer the guide straight away there. Android browsers that install
  // from their menu (Firefox, Samsung Internet) get the menu steps. On desktop the entry shows only when the
  // browser itself says the site can be installed.
  if (ios || /Android/.test(ua)) showEntry();
  if (preview) openGuide(null);
  btn && btn.addEventListener('click', () => install(btn));
  const openFoot = foot && foot.querySelector('.install-open');
  openFoot && openFoot.addEventListener('click', () => install(openFoot));
  banner && banner.querySelector('.install-go').addEventListener('click', (e) => install(e.currentTarget));
  banner && banner.querySelector('.install-x').addEventListener('click', () => {
    try { localStorage.setItem(KEY, String(Date.now())); } catch (_) { /* private mode */ }
    banner.hidden = true; document.body.classList.remove('has-banner');
    const main = document.getElementById('main'); main && main.focus({ preventScroll: true });
  });
  sheet && sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
})();

// Back button for the installed app, which has no browser back button. Shown on pages below a main tab.
(() => {
  const btn = document.querySelector('.back-btn');
  if (!btn || !document.documentElement.classList.contains('is-app') || document.body.dataset.root === '1') return;
  btn.hidden = false;
  btn.addEventListener('click', () => {
    let same = false;
    try { same = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (_) { /* ignore */ }
    if (same && history.length > 1) history.back(); else location.href = document.body.dataset.home || '/';
  });
})();

// Language switcher: close on Escape (focus back to the button) and on a click outside.
(() => {
  const sw = document.querySelector('.langsw');
  if (!sw) return;
  const q = new URLSearchParams(location.search).get('q');
  if (q) sw.querySelectorAll('ul a').forEach((a) => { const u = new URL(a.href); u.searchParams.set('q', q); a.href = u.pathname + u.search; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sw.open) { sw.open = false; sw.querySelector('summary').focus(); } });
  document.addEventListener('click', (e) => { if (sw.open && !sw.contains(e.target)) sw.open = false; });
})();

// Share: the system share sheet and copy-link only appear where the browser supports them.
// Copy shows a check mark for 2 s and a visible status line for 3 s; if the clipboard refuses,
// the link appears selected in a read-only field so it can be copied by hand.
(() => {
  const box = document.querySelector('.share');
  if (!box) return;
  const status = box.querySelector('.share-status');
  let clear;
  const say = (msg) => {
    if (!status) return;
    clearTimeout(clear);
    status.textContent = '';
    setTimeout(() => { status.textContent = msg; }, 50);
    clear = setTimeout(() => { status.textContent = ''; }, 3000);
  };
  const nat = box.querySelector('.sh-native');
  if (nat && navigator.share) {
    nat.hidden = false;
    nat.addEventListener('click', () => { navigator.share({ title: nat.dataset.title, url: nat.dataset.url }).catch(() => {}); });
  }
  const copy = box.querySelector('.sh-copy');
  const field = box.querySelector('.share-url');
  if (copy && navigator.clipboard && window.isSecureContext) {
    copy.hidden = false;
    let undo;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(copy.dataset.url);
        copy.classList.add('done');
        clearTimeout(undo);
        undo = setTimeout(() => copy.classList.remove('done'), 2000);
        say(copy.dataset.done);
      } catch (_) {
        say(copy.dataset.fail);
        if (field) { field.hidden = false; field.focus(); field.select(); }
      }
    });
  }
})();

// Ratings: show the top 10 of each board first; one button shows the rest. Without JS all rows show.
(() => {
  document.querySelectorAll('.board-more').forEach((btn) => {
    const board = btn.closest('.board');
    if (!board) return;
    const set = (open) => {
      board.classList.toggle('collapsed', !open);
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? btn.dataset.less : btn.dataset.all;
    };
    btn.hidden = false;
    set(false);
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      set(open);
      if (!open) board.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  });
})();

// Page transitions: the screen blurs and a spinner shows while the next page loads, so a tap never feels frozen.
// iOS Safari (and the installed app) keeps the old page on screen without painting anything new once a
// navigation starts, so for plain links we show the veil first, wait two frames for it to paint, then navigate.
// Covers links (the tab bar too), the search form and the app's back button.
(() => {
  const veil = document.querySelector('.nav-veil');
  const status = document.querySelector('.nav-status');
  if (!veil) return;
  let safety = 0;
  const show = () => {
    clearTimeout(safety);
    veil.hidden = false;
    // Force a style flush so the fade-in runs, then turn it on.
    void veil.offsetWidth;
    veil.classList.add('on');
    document.documentElement.classList.add('is-leaving');
    const main = document.getElementById('main'); main && main.setAttribute('aria-busy', 'true');
    if (status) status.textContent = status.dataset.text || '';
    // A navigation that never finishes (offline, a stalled request): give the page back after 15 s.
    safety = setTimeout(hide, 15000);
  };
  const hide = () => {
    clearTimeout(safety);
    veil.classList.remove('on');
    veil.hidden = true;
    document.documentElement.classList.remove('is-leaving');
    const main = document.getElementById('main'); main && main.removeAttribute('aria-busy');
    if (status) status.textContent = '';
  };
  const afterPaint = (fn) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(fn, 0)));
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href]');
    if (a) {
      if (a.target && a.target !== '_self') return;
      if (a.hasAttribute('download') || a.hasAttribute('data-no-veil')) return;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // same page or a #anchor
      e.preventDefault();
      show();
      afterPaint(() => location.assign(u.href));
      return;
    }
    if (e.target.closest && e.target.closest('.back-btn')) show();
  });
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (e.defaultPrevented || !f || (f.method || '').toLowerCase() === 'dialog') return;
    if ((f.method || 'get').toLowerCase() === 'get' && f.action) {
      e.preventDefault();
      show();
      const u = new URL(f.action, location.href);
      u.search = new URLSearchParams(new FormData(f)).toString();
      afterPaint(() => location.assign(u.href));
      return;
    }
    show();
  });
  // Coming back from the back/forward cache (also the iOS swipe back): the old page must not stay blurred.
  window.addEventListener('pageshow', hide);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !veil.hidden) setTimeout(() => { if (!veil.hidden) hide(); }, 8000); });
})();

// Weekly notice on the home page: shown unless the reader closed this week's notice.
(() => {
  const el = document.querySelector('.wk-note');
  if (!el) return;
  const id = el.dataset.wk;
  let closed = false;
  try { closed = localStorage.getItem('wk-note-closed') === id; } catch (_) { /* private mode */ }
  if (!closed) el.hidden = false;
  el.querySelector('.wk-note-x').addEventListener('click', () => {
    try { localStorage.setItem('wk-note-closed', id); } catch (_) { /* private mode */ }
    el.hidden = true;
    const chip = document.querySelector('.chip-weekly');
    if (chip) chip.focus();
  });
})();

// Visitor count (src/stats.js): one small beacon per page view, no cookie, nothing read back.
// Opening any page with ?sayma once on a device stops it being counted there (?say turns it back on).
(() => {
  if (document.body.dataset.noStat !== undefined || !/^\/(tr|en|de)(\/|$)/.test(location.pathname)) return;
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('sayma')) localStorage.setItem('no-stat', '1');
    if (q.has('say')) localStorage.removeItem('no-stat');
    if (localStorage.getItem('no-stat') === '1') return;
  } catch (_) { /* private mode: still count */ }
  let ref = '';
  try { ref = document.referrer ? new URL(document.referrer).host : ''; } catch (_) { /* bad referrer */ }
  const body = JSON.stringify({
    p: location.pathname,
    r: ref === location.host ? '' : ref,
    a: (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone ? 1 : 0,
    w: navigator.webdriver ? 1 : 0,
  });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon('/api/hit', new Blob([body], { type: 'text/plain' }))) return;
    fetch('/api/hit', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'text/plain' } }).catch(() => {});
  } catch (_) { /* never break the page */ }
})();

// Tag bar: when the selected chip (a topic, or "Companies" at the very end) is off screen, scroll the bar
// so it shows. No animation, and only the bar moves, never the page.
(() => {
  const bar = document.querySelector('.tagbar');
  const on = bar && bar.querySelector('.chip.on');
  if (!on) return;
  const left = on.offsetLeft - bar.offsetLeft;
  if (left + on.offsetWidth > bar.clientWidth) bar.scrollLeft = left - (bar.clientWidth - on.offsetWidth) / 2;
})();

// Horizontal strips (company stories, tag bar) on a computer with a mouse: arrow buttons at each end
// (hidden when that end is reached), the mouse wheel scrolls sideways while over the strip, and the
// strip can be dragged. Touch screens keep their own swipe and get none of this.
(() => {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;
  const L = { tr: ['Sola kaydır', 'Sağa kaydır'], en: ['Scroll left', 'Scroll right'], de: ['Nach links blättern', 'Nach rechts blättern'] };
  const labels = L[(document.documentElement.lang || 'en').slice(0, 2)] || L.en;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const icon = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  document.querySelectorAll('.stories, .tagbar').forEach((el) => {
    const wrap = document.createElement('div');
    wrap.className = `hs-wrap ${el.classList.contains('stories') ? 'hs-stories' : 'hs-tags'}`;
    el.parentNode.insertBefore(wrap, el);
    wrap.appendChild(el);
    const mk = (cls, label, d) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `hs-btn ${cls}`; b.setAttribute('aria-label', label); b.innerHTML = icon(d); b.hidden = true;
      wrap.appendChild(b); return b;
    };
    const prev = mk('hs-prev', labels[0], 'M15 5l-7 7 7 7');
    const next = mk('hs-next', labels[1], 'M9 5l7 7-7 7');
    const max = () => el.scrollWidth - el.clientWidth;
    const update = () => { prev.hidden = el.scrollLeft <= 2; next.hidden = el.scrollLeft >= max() - 2; };
    const step = (dir) => el.scrollBy({ left: dir * Math.max(160, el.clientWidth * 0.8), behavior: reduce.matches ? 'auto' : 'smooth' });
    prev.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    let raf = 0;
    el.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
    // Wheel: a vertical wheel turn moves the strip sideways until its end, then the page scrolls again.
    el.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || max() <= 0) return;
      const d = e.deltaY;
      if ((d < 0 && el.scrollLeft <= 0) || (d > 0 && el.scrollLeft >= max() - 1)) return;
      e.preventDefault();
      el.scrollLeft += d;
    }, { passive: false });
    // Drag with the mouse; a drag longer than a few pixels does not open the link under the pointer.
    let down = false, startX = 0, startLeft = 0, moved = false;
    el.classList.add('hs-drag');
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || max() <= 0) return;
      down = true; moved = false; startX = e.clientX; startLeft = el.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) { moved = true; el.classList.add('hs-dragging'); }
      if (moved) el.scrollLeft = startLeft - dx;
    });
    window.addEventListener('pointerup', () => { if (!down) return; down = false; setTimeout(() => el.classList.remove('hs-dragging'), 0); });
    el.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    el.addEventListener('dragstart', (e) => e.preventDefault());
  });
})();

// Company site icons (src/logo.js): shown over the lettered badge only once they have really loaded,
// so a site that refuses us simply leaves the lettering.
(function () {
  function watch(img) {
    var box = img.parentNode;
    var ok = function () { if (img.naturalWidth >= 16) box.classList.add('ok'); };
    // A lazy image that has not started yet can already report complete, so always listen as well.
    img.addEventListener('load', ok, { once: true });
    if (img.complete) ok();
  }
  document.querySelectorAll('.org-icon img').forEach(watch);
})();
