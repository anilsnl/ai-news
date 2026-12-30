// Read-aloud with the browser's built-in Web Speech API. Nothing is sent to a server.
// One player bar (rendered by the server, hidden until used) gives pause/resume, 10 s back/forward,
// previous/next section, speed and close. Speech is spoken one sentence-sized chunk at a time, so pause,
// resume, seeking and a speed change all work the same way in every browser: stop the engine and start
// again from a word position. Web Speech cannot seek by time, so "10 seconds" is turned into a number of
// words (about 2.6 words a second at 1×, times the speed) and the position inside a chunk comes from the
// engine's word events where it sends them, otherwise from the time since the chunk started.
// Screen lock (docs/HANDOFF.md, "Read aloud"): iOS stops Web Speech when the screen locks or the app goes to the
// background, and nothing in a web page can keep it speaking. So while reading we hold a screen wake lock (the
// screen does not dim by itself; iOS 18.4+ also in the installed app), and when the engine is stopped from outside
// anyway, the player pauses at the start of the sentence it was saying instead of skipping ahead. Resume starts
// there. The place is also kept in localStorage 'tts-spot-v1' (one entry, 12 h), so pressing Listen again after
// iOS reloaded the page continues from it. Nothing is sent to the server.
(() => {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  const buttons = document.querySelectorAll('button.tts');
  const bar = document.querySelector('.player');
  const q = (s) => bar && bar.querySelector(s);
  const toggle = q('.pl-toggle');
  const stopBtn = q('.pl-stop');
  const speedSel = q('.pl-speed select');
  const status = q('.player-status');
  const titleEl = q('.player-title');
  const prevBtn = q('.pl-prev'), nextBtn = q('.pl-next'), backBtn = q('.pl-back'), fwdBtn = q('.pl-fwd');
  const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];
  const WPS = 2.6; // spoken words per second at 1×
  let rate = 1;
  try { rate = Number(localStorage.getItem('tts-rate')) || 1; } catch (_) { /* private mode */ }
  if (!RATES.includes(rate)) rate = 1;
  if (speedSel) speedSel.value = String(rate);

  // list: chunk texts; words[i]: char offsets where each word of chunk i starts; cum[i]: words before chunk i;
  // secs: index of the first chunk of each section. idx/off: chunk and char offset the current utterance started at.
  let active = null, list = [], words = [], cum = [0], secs = [0], idx = 0, off = 0, paused = false, voice = null, lang = 'tr-TR', gen = 0;
  let startedAt = 0, boundary = -1, watch = null;
  // hid: the page was hidden while the current utterance was meant to be speaking. wake: the screen wake lock.
  let hid = false, wake = null, spotKey = '';
  const SPOT = 'tts-spot-v1', SPOT_MS = 12 * 3600 * 1000;

  // Voices: the reader's own pick (Settings > Read aloud, saved as tts-voice-<language>) wins; otherwise the
  // best-sounding voice the device offers for the language. Premium/Enhanced (iOS, macOS), Natural/Neural (Edge)
  // and Google network voices sound far better than the compact defaults.
  const langOf = (v) => String(v.lang || '').toLowerCase().replace('_', '-');
  const score = (v, l) => {
    const n = `${v.name} ${v.voiceURI || ''}`.toLowerCase();
    let s = 0;
    if (/premium/.test(n)) s += 60;
    else if (/enhanced|gelişmiş|erweitert|verbessert|améliorée|mejorada/.test(n)) s += 50;
    if (/natural|neural|online/.test(n)) s += 45;
    if (/google/.test(n)) s += 30;
    if (/compact|eloquence|espeak/.test(n)) s -= 30;
    if (langOf(v) === l.toLowerCase()) s += 8;
    if (v.localService) s += 2;
    if (v.default) s += 1;
    return s;
  };
  const voicesFor = (l) => {
    const base = l.slice(0, 2).toLowerCase();
    return synth.getVoices().filter((v) => langOf(v).startsWith(base)).sort((a, b) => score(b, l) - score(a, l) || a.name.localeCompare(b.name));
  };
  const savedVoice = (l) => { try { return localStorage.getItem(`tts-voice-${l.slice(0, 2).toLowerCase()}`) || ''; } catch (_) { return ''; } };
  const pickVoice = (l) => {
    const list = voicesFor(l);
    const want = savedVoice(l);
    return (want && list.find((v) => (v.voiceURI || v.name) === want)) || list[0] || null;
  };
  window.aiVoice = {
    list: voicesFor,
    pick: pickVoice,
    saved: savedVoice,
    save: (l, id) => { try { if (id) localStorage.setItem(`tts-voice-${l.slice(0, 2).toLowerCase()}`, id); else localStorage.removeItem(`tts-voice-${l.slice(0, 2).toLowerCase()}`); } catch (_) { /* private mode */ } },
    id: (v) => (v ? v.voiceURI || v.name : ''),
    speak: (text, l) => {
      finish();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = l; const v = pickVoice(l); if (v) u.voice = v; u.rate = rate;
      synth.speak(u);
    },
    ready: (fn) => { if (synth.getVoices().length) fn(); else synth.addEventListener && synth.addEventListener('voiceschanged', fn, { once: true }); },
  };

  // Chrome stops long utterances (~15 s), so speak sentence-sized chunks.
  const chunks = (text) => {
    const parts = text.replace(/\s+/g, ' ').trim().match(/.+?(?:[.!?…]+(?:\s+|$)|$)/g) || [text];
    const out = [];
    let cur = '';
    for (const p of parts) {
      if ((cur + p).length > 220 && cur) { out.push(cur.trim()); cur = ''; }
      cur += p;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const wordStarts = (s) => { const r = []; const re = /\S+/g; let m; while ((m = re.exec(s))) r.push(m.index); return r.length ? r : [0]; };

  const build = (text) => {
    list = []; secs = [];
    String(text || '').split(/\n\s*\n/).forEach((sec) => {
      const c = chunks(sec).filter((x) => x.replace(/[.\s]/g, ''));
      if (!c.length) return;
      secs.push(list.length);
      list.push(...c);
    });
    if (!secs.length) secs = [0];
    words = list.map(wordStarts);
    cum = [0];
    words.forEach((w) => cum.push(cum[cum.length - 1] + w.length));
  };

  // Index of the word that starts at or before char offset c in chunk i.
  const wordAt = (i, c) => { const w = words[i] || [0]; let k = 0; while (k + 1 < w.length && w[k + 1] <= c) k++; return k; };
  // Where the voice is now, as a global word number.
  const position = () => {
    if (!list.length) return 0;
    const i = Math.min(idx, list.length - 1);
    let c = off;
    if (boundary >= 0) c = off + boundary;
    else if (!paused && startedAt) {
      const spoken = Math.floor(((Date.now() - startedAt) / 1000) * WPS * rate);
      const w = words[i] || [0];
      c = w[Math.min(w.length - 1, wordAt(i, off) + spoken)];
    }
    return cum[i] + wordAt(i, c);
  };
  const locate = (g) => {
    let i = 0;
    while (i + 1 < list.length && cum[i + 1] <= g) i++;
    const w = words[i] || [0];
    return [i, w[Math.max(0, Math.min(w.length - 1, g - cum[i]))]];
  };
  const sectionOf = (i) => { let k = 0; while (k + 1 < secs.length && secs[k + 1] <= i) k++; return k; };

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
  const firstSentence = (s) => (String(s || '').match(/^.+?(?=[.!?…]+(?:\s|$)|$)/) || [''])[0].trim();
  let shownSec = -1;
  const setToggle = () => {
    if (!toggle) return;
    toggle.classList.toggle('paused', paused);
    toggle.setAttribute('aria-label', paused ? toggle.dataset.resume : toggle.dataset.pause);
    toggle.title = toggle.getAttribute('aria-label');
    const k = sectionOf(Math.min(idx, list.length - 1));
    const many = secs.length > 1;
    if (prevBtn) prevBtn.hidden = !many;
    if (nextBtn) { nextBtn.hidden = !many; nextBtn.disabled = k >= secs.length - 1; }
    if (k !== shownSec && titleEl && list.length) { shownSec = k; titleEl.textContent = firstSentence(list[secs[k]]); }
    const where = many ? toggle.dataset.section.replace('{n}', k + 1).replace('{m}', secs.length) : `${Math.min(idx + 1, list.length)}/${list.length}`;
    if (status) status.textContent = `${paused ? toggle.dataset.pausedText : toggle.dataset.readingText} · ${where}`;
  };

  // Keep the screen on while the voice is reading; let it go when paused or closed.
  const holdScreen = async () => {
    if (wake || document.hidden || !navigator.wakeLock) return;
    try {
      const w = await navigator.wakeLock.request('screen');
      if (!active || paused || wake) { w.release().catch(() => {}); return; }
      wake = w;
      w.addEventListener('release', () => { if (wake === w) wake = null; });
    } catch (_) { /* not allowed or not supported: the screen may lock and the pause below takes over */ }
  };
  const freeScreen = () => { const w = wake; wake = null; if (w) w.release().catch(() => {}); };
  // A chunk can hold several short sentences (up to 220 characters). Where the engine reported words, the cut
  // point is the start of the sentence it was saying; otherwise where the current utterance started.
  const cutOff = () => {
    if (boundary < 0) return off;
    const s = list[idx] || '', c = off + boundary, re = /[.!?…]+\s+/g;
    let best = 0, m;
    while ((m = re.exec(s)) && m.index + m[0].length <= c) best = m.index + m[0].length;
    return Math.max(off, best);
  };
  const saveSpot = () => {
    if (!active || !spotKey || !list.length) return;
    const g = cum[idx] + wordAt(idx, paused ? off : cutOff());
    try { localStorage.setItem(SPOT, JSON.stringify({ k: spotKey, g, t: Date.now() })); } catch (_) { /* private mode */ }
  };
  const forgetSpot = () => { try { localStorage.removeItem(SPOT); } catch (_) { /* private mode */ } };
  const takeSpot = (k) => {
    try {
      const s = JSON.parse(localStorage.getItem(SPOT) || 'null');
      localStorage.removeItem(SPOT);
      if (s && s.k === k && Date.now() - s.t < SPOT_MS && s.g > 0) return s.g;
    } catch (_) { /* private mode or bad value */ }
    return 0;
  };

  // iOS Safari keeps a paused engine paused across cancel(), and sometimes never fires onend.
  const hardCancel = () => {
    try { if (synth.paused) synth.resume(); } catch (_) { /* ignore */ }
    try { synth.cancel(); } catch (_) { /* ignore */ }
  };
  const stopWatch = () => { clearInterval(watch); watch = null; };
  // If the engine went quiet without telling us, move on (or end) instead of leaving the bar stuck.
  const startWatch = () => {
    stopWatch();
    watch = setInterval(() => {
      if (!active) { stopWatch(); return; }
      if (paused || document.hidden || synth.speaking || synth.pending || Date.now() - startedAt < 1500) return;
      if (hid) { interrupted(); return; }
      speakFrom(idx + 1);
    }, 1000);
  };

  const speakFrom = (i, o = 0) => {
    const my = ++gen;
    hardCancel();
    idx = i; off = o; boundary = -1; hid = document.hidden;
    if (idx >= list.length) { forgetSpot(); finish(); return; }
    const u = new SpeechSynthesisUtterance(list[idx].slice(off));
    u.lang = lang;
    if (voice) u.voice = voice;
    u.rate = rate;
    u.onboundary = (e) => { if (my === gen && e.name !== 'sentence' && typeof e.charIndex === 'number') boundary = e.charIndex; };
    u.onend = () => {
      if (my !== gen || paused) return;
      // Ended far too early after the page was hidden: the system cut it off (screen lock). Stay on this sentence.
      const n = (words[idx] || [0]).length - wordAt(idx, off);
      if (hid && Date.now() - startedAt < (n / (WPS * rate)) * 600) { interrupted(); return; }
      speakFrom(idx + 1);
    };
    // Our own cancels always bump gen first, so an 'interrupted'/'canceled' for the current utterance came from
    // outside (iOS screen lock, a call, another app's audio): pause here instead of losing the place.
    u.onerror = (e) => {
      if (my !== gen) return;
      if (e.error === 'interrupted' || e.error === 'canceled') { if (!paused) interrupted(); return; }
      finish();
    };
    setToggle();
    startedAt = Date.now();
    synth.speak(u);
    startWatch();
    holdScreen();
  };

  // Close the player: hide the bar first, so it always goes away even if the engine misbehaves.
  const finish = () => {
    gen++;
    stopWatch();
    showBar(false);
    const b = active;
    active = null; list = []; idx = 0; off = 0; paused = false; shownSec = -1; hid = false; spotKey = '';
    try { setBtn(b, false); } catch (_) { /* ignore */ }
    hardCancel();
    freeScreen();
  };

  const play = (btn) => {
    finish();
    lang = btn.dataset.lang;
    voice = pickVoice(lang);
    build(btn.dataset.tts || '');
    active = btn;
    paused = false;
    spotKey = `${location.pathname}|${lang}|${(btn.dataset.tts || '').length}`;
    setBtn(btn, true);
    showBar(true);
    const g = takeSpot(spotKey);
    if (g > 0 && g < cum[cum.length - 1]) { const [i, c] = locate(g); speakFrom(i, c); } else speakFrom(0);
  };

  // Move to a global word number. While paused the place is kept and speech starts there on resume.
  const goWord = (g) => {
    if (!active) return;
    const total = cum[cum.length - 1];
    if (g >= total) { if (paused) { [idx, off] = locate(total - 1); setToggle(); return; } finish(); return; }
    const [i, c] = locate(Math.max(0, g));
    if (paused) { gen++; idx = i; off = c; boundary = -1; startedAt = 0; setToggle(); } else speakFrom(i, c);
  };
  const seek = (sec) => goWord(position() + Math.round(sec * WPS * rate));
  const jumpSection = (dir) => {
    if (!active || secs.length < 2) return;
    const g = position();
    const [i] = locate(g);
    let k = sectionOf(i);
    if (dir < 0) {
      // Like a music player: a few seconds into a section, "previous" goes back to its start.
      if (g - cum[secs[k]] <= Math.round(3 * WPS * rate)) k = Math.max(0, k - 1);
    } else {
      if (k >= secs.length - 1) return;
      k += 1;
    }
    goWord(cum[secs[k]]);
  };

  const pause = () => {
    if (!active || paused) return;
    const g = position();
    paused = true; gen++; hardCancel();
    [idx, off] = locate(g); boundary = -1; startedAt = 0;
    setToggle();
    freeScreen();
    saveSpot();
  };
  // The engine was stopped from outside. Resume repeats the cut sentence from its start rather than guessing a
  // word inside it.
  function interrupted() {
    if (!active || paused) return;
    off = cutOff();
    paused = true; gen++; hardCancel();
    boundary = -1; startedAt = 0; hid = false;
    setToggle();
    freeScreen();
    saveSpot();
  }
  const resume = () => { if (!active || !paused) return; paused = false; speakFrom(idx, off); };

  buttons.forEach((btn) => {
    btn.hidden = false;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (active === btn) { forgetSpot(); finish(); } else play(btn);
    });
  });
  toggle && toggle.addEventListener('click', () => (paused ? resume() : pause()));
  backBtn && backBtn.addEventListener('click', () => seek(-10));
  fwdBtn && fwdBtn.addEventListener('click', () => seek(10));
  prevBtn && prevBtn.addEventListener('click', () => jumpSection(-1));
  nextBtn && nextBtn.addEventListener('click', () => jumpSection(1));
  stopBtn && stopBtn.addEventListener('click', () => { const b = active; forgetSpot(); finish(); b && b.focus(); });
  speedSel && speedSel.addEventListener('change', () => {
    const g = active ? position() : 0;
    rate = Number(speedSel.value) || 1;
    try { localStorage.setItem('tts-rate', String(rate)); } catch (_) { /* private mode */ }
    if (active && !paused) { const [i, c] = locate(g); speakFrom(i, c); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && active && !document.querySelector('dialog[open]')) finish(); });
  window.ttsActive = () => !!active && !paused;
  synth.getVoices();
  if ('onvoiceschanged' in synth) synth.onvoiceschanged = () => { synth.getVoices(); if (active && !voice) voice = pickVoice(lang); };
  document.addEventListener('visibilitychange', () => {
    if (!active || paused) return;
    if (document.hidden) { hid = true; saveSpot(); return; }
    // Back on screen: the wake lock was dropped while hidden, take it again. If the engine went quiet meanwhile,
    // show the player as paused at the cut sentence.
    holdScreen();
    if (hid && (synth.paused || (!synth.speaking && !synth.pending))) interrupted();
  });
  window.addEventListener('pagehide', () => { if (active) saveSpot(); finish(); });
})();

// Interest profiles (docs/PROFILES.md). The choice is a JSON list in localStorage 'profile-v1' ([] = General),
// kept only on this device. Every reader gets the same cached page; the server marks each featured story with
// data-aud (who it is for) and data-top (the day's two biggest, first for everyone), and this code reorders the
// rest here, on the device. It makes no request, and changing the choice makes none either.
window.aiProfile = (() => {
  const KEYS = ['dev', 'ai', 'health', 'biz'];
  const read = () => {
    let v = null;
    try { v = JSON.parse(localStorage.getItem('profile-v1') || 'null'); } catch (_) { /* none */ }
    return Array.isArray(v) ? v.filter((k, i) => KEYS.includes(k) && v.indexOf(k) === i) : null;
  };
  // How many of the chosen interests a story fits. A story that fits two chosen interests counts twice,
  // so it rises above one that fits only one. Each story is one element, so it can never show twice.
  const score = (el, sel) => { const aud = (el.dataset.aud || '').split(' '); return sel.reduce((n, k) => n + (aud.includes(k) ? 1 : 0), 0); };
  const orderSlides = (sel) => {
    const track = document.querySelector('.slider .slides');
    if (!track) return false;
    const all = [...track.querySelectorAll('.slide')];
    all.forEach((el, i) => { if (!el.dataset.o) el.dataset.o = String(i); });
    const o = (el) => Number(el.dataset.o);
    const tops = all.filter((el) => el.dataset.top).sort((a, b) => o(a) - o(b));
    const rest = all.filter((el) => !el.dataset.top).sort((a, b) => (sel.length ? score(b, sel) - score(a, sel) : 0) || o(a) - o(b));
    const next = tops.concat(rest);
    if (next.every((el, i) => el === all[i])) return false;
    const n = next.length;
    next.forEach((el, i) => { el.id = `slide-${i + 1}`; el.setAttribute('aria-label', `${i + 1} / ${n}`); track.append(el); });
    const img = (el, eager) => { const im = el.querySelector('.slide-cover img'); if (im) im.loading = eager ? 'eager' : 'lazy'; };
    next.forEach((el, i) => img(el, i === 0));
    return true;
  };
  const apply = (sel) => {
    if (orderSlides(sel || [])) document.dispatchEvent(new Event('slides-reordered'));
  };
  const save = (sel) => {
    const v = (sel || []).filter((k, i, a) => KEYS.includes(k) && a.indexOf(k) === i);
    try { localStorage.setItem('profile-v1', JSON.stringify(v)); } catch (_) { /* private mode */ }
    apply(v);
    // Tabs follow the interests unless the reader arranged them by hand (public/prefs.js).
    const t = window.aiTabs;
    if (t && t.baseFor) {
      t.base = t.baseFor(v);
      let custom = null;
      try { custom = localStorage.getItem('tabs-v1'); } catch (_) { /* none */ }
      if (!custom) { t.apply(t.base); document.dispatchEvent(new Event('tabs-changed')); }
    }
    document.dispatchEvent(new CustomEvent('profile-changed', { detail: v }));
    return v;
  };
  const cur = read();
  if (cur && cur.length) orderSlides(cur);
  return { KEYS, read, save, score };
})();

// Featured stories slider: arrows, dots, keyboard, pausable autoplay. Without JS it is a swipeable strip.
(() => {
  const root = document.querySelector('.slider');
  if (!root) return;
  const track = root.querySelector('.slides');
  let slides = [...root.querySelectorAll('.slide')];
  const ctl = root.querySelector('.slider-ctl');
  if (!track || slides.length < 2 || !ctl) return;
  ctl.hidden = false;
  const dots = [...ctl.querySelectorAll('.dot-btn')];
  const pauseBtn = ctl.querySelector('.sl-pause');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const DELAY = 7000;
  let index = 0, timer = null, userPaused = reduce.matches, hover = false;

  // Slide step: on phones slides are 88% wide with a gap so the next one peeks, so measure it.
  const step = () => (slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth) || track.clientWidth || 1;
  const phone = window.matchMedia('(max-width:520px)');
  const current = () => Math.min(slides.length - 1, Math.round(track.scrollLeft / step()));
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
    track.scrollTo({ left: n * step(), behavior: smooth && !reduce.matches ? 'smooth' : 'auto' });
    mark(n);
  };
  const speaking = () => (window.ttsActive ? window.ttsActive() : false);
  const stop = () => { clearInterval(timer); timer = null; };
  const start = () => {
    stop();
    // No autoplay on phones: the next slide peeks, people swipe themselves (WCAG 2.2.2).
    if (userPaused || hover || document.hidden || phone.matches) return;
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
  // The reader changed their interests: the profile code moved the slides, so read them again and start over.
  document.addEventListener('slides-reordered', () => { slides = [...root.querySelectorAll('.slide')]; go(0, false); });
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

// Quick share in the story's action row: system share sheet where it exists, otherwise copy the link
// and announce it in a polite status line. Hidden when neither is possible.
(() => {
  const b = document.querySelector('.sh-quick');
  if (!b) return;
  const canCopy = !!(navigator.clipboard && navigator.clipboard.writeText);
  if (!navigator.share && !canCopy) return;
  const st = document.createElement('p');
  st.className = 'quick-status';
  st.setAttribute('role', 'status');
  b.after(st);
  b.hidden = false;
  let t;
  b.addEventListener('click', () => {
    if (navigator.share) { navigator.share({ title: b.dataset.title, url: b.dataset.url }).catch(() => {}); return; }
    navigator.clipboard.writeText(b.dataset.url).then(() => {
      b.classList.add('done');
      st.textContent = b.dataset.done || '';
      clearTimeout(t);
      t = setTimeout(() => { b.classList.remove('done'); st.textContent = ''; }, 3000);
    }).catch(() => {});
  });
})();

// Daily page: the device-voice tip only shows until a voice has been chosen for this language.
(() => {
  const tip = document.querySelector('.day-voice-tip');
  if (!tip) return;
  const l = (document.documentElement.lang || 'tr').slice(0, 2).toLowerCase();
  try { if (localStorage.getItem(`tts-voice-${l}`)) tip.hidden = true; } catch (_) { /* private mode */ }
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

// Ratings: "open models only" switch (remembered on this device) and the category picker under a board.
(() => {
  const btn = document.querySelector('.open-only');
  if (btn) {
    const root = btn.closest('.story') || document.body;
    const set = (on) => {
      root.classList.toggle('open-only-on', on);
      btn.setAttribute('aria-pressed', String(on));
      try { localStorage.setItem('ratings-open', on ? '1' : '0'); } catch (_) { /* private mode */ }
    };
    let on = false;
    try { on = localStorage.getItem('ratings-open') === '1'; } catch (_) { /* private mode */ }
    btn.hidden = false;
    set(on);
    btn.addEventListener('click', () => set(btn.getAttribute('aria-pressed') !== 'true'));
  }
  document.querySelectorAll('.cats').forEach((box) => {
    const pick = box.querySelector('.cat-pick');
    const sel = pick && pick.querySelector('select');
    if (!sel) return;
    const show = (v) => box.querySelectorAll('.cat').forEach((c) => { c.toggleAttribute('data-hide', c.dataset.cat !== v); });
    box.classList.add('js');
    pick.hidden = false;
    show(sel.value);
    sel.addEventListener('change', () => show(sel.value));
  });
})();

// Terms: a tap on a dotted term in a story opens a short explanation in place, with a link to the full glossary.
// Read marks: stories you opened are remembered only in this browser and look dimmed in lists.
// Timeline: chips filter the model timeline by kind.
(() => {
  const lang = (document.documentElement.lang || 'tr').slice(0, 2);
  const S = {
    tr: { all: 'Tüm terimler', close: 'Kapat', read: 'Okundu' },
    en: { all: 'All terms', close: 'Close', read: 'Read' },
    de: { all: 'Alle Begriffe', close: 'Schließen', read: 'Gelesen' },
  }[lang] || { all: 'All terms', close: 'Close', read: 'Read' };

  // Term bubble
  let tip = null; let owner = null;
  const closeTip = (focusBack) => {
    if (!tip) return;
    tip.remove(); tip = null;
    if (owner) { owner.setAttribute('aria-expanded', 'false'); if (focusBack) owner.focus(); }
    owner = null;
  };
  const openTip = (a) => {
    closeTip(false);
    owner = a;
    tip = document.createElement('div');
    tip.className = 'term-tip glass';
    tip.setAttribute('role', 'dialog');
    tip.setAttribute('aria-label', a.dataset.termName || a.textContent);
    const h = document.createElement('strong'); h.textContent = a.dataset.termName || a.textContent;
    const p = document.createElement('p'); p.textContent = a.dataset.termDef || '';
    const more = document.createElement('a'); more.href = a.getAttribute('href'); more.textContent = S.all;
    const x = document.createElement('button'); x.type = 'button'; x.className = 'term-x'; x.setAttribute('aria-label', S.close); x.textContent = '×';
    x.addEventListener('click', () => closeTip(true));
    tip.append(x, h, p, more);
    document.body.append(tip);
    const r = a.getBoundingClientRect();
    const w = Math.min(320, window.innerWidth - 24);
    tip.style.width = `${w}px`;
    const left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2));
    tip.style.left = `${left + window.scrollX}px`;
    const below = r.bottom + 8 + tip.offsetHeight < window.innerHeight || r.top < tip.offsetHeight + 16;
    tip.style.top = `${(below ? r.bottom + 8 : r.top - tip.offsetHeight - 8) + window.scrollY}px`;
    a.setAttribute('aria-expanded', 'true');
    more.focus({ preventScroll: true });
  };
  document.querySelectorAll('a.term').forEach((a) => { a.setAttribute('aria-haspopup', 'dialog'); a.setAttribute('aria-expanded', 'false'); });
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a.term');
    if (a && !(e.metaKey || e.ctrlKey || e.shiftKey)) {
      e.preventDefault();
      if (owner === a) closeTip(false); else openTip(a);
      return;
    }
    if (tip && !tip.contains(e.target)) closeTip(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tip) closeTip(true); });
  window.addEventListener('resize', () => closeTip(false));

  // Read marks
  const KEY = 'read-v1';
  const get = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((s) => typeof s === 'string') : []; } catch (_) { return []; } };
  const art = document.querySelector('[data-read-slug]');
  if (art) {
    const slug = art.getAttribute('data-read-slug');
    const list = get().filter((s) => s !== slug);
    list.unshift(slug);
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 400))); } catch (_) { /* private mode */ }
  }
  const mark = () => {
    const seen = new Set(get());
    if (!seen.size) return;
    document.querySelectorAll('.card, .slide').forEach((el) => {
      if (el.classList.contains('is-read')) return;
      const a = el.querySelector('a[href*="/a/"]');
      const m = a && a.getAttribute('href').match(/\/a\/([^/?#]+)/);
      if (!m || !seen.has(decodeURIComponent(m[1]))) return;
      el.classList.add('is-read');
      const meta = el.querySelector('.meta');
      if (meta && !meta.querySelector('.read-tag')) {
        const t = document.createElement('span'); t.className = 'read-tag'; t.textContent = S.read;
        meta.append(t);
      }
    });
  };
  mark();
  window.addEventListener('pageshow', (e) => { if (e.persisted) mark(); });

  // Timeline filter
  const bar = document.querySelector('.rel-filter');
  if (bar) {
    bar.hidden = false;
    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-kind]');
      if (!b) return;
      const k = b.dataset.kind;
      bar.querySelectorAll('button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      document.querySelectorAll('li.rel').forEach((li) => { li.hidden = !!k && li.dataset.kind !== k; });
      document.querySelectorAll('.rel-month').forEach((s) => { s.hidden = !s.querySelector('li.rel:not([hidden])'); });
    });
  }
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
// Day and week strips on the summary pages: start with the open day or week in the middle.
(() => {
  document.querySelectorAll('.dsw-list').forEach((el) => {
    const on = el.querySelector('.on');
    if (!on) return;
    const a = el.getBoundingClientRect(), b = on.getBoundingClientRect();
    el.scrollLeft += b.left - a.left - (el.clientWidth - b.width) / 2;
  });
})();

(() => {
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  if (!fine.matches) return;
  const L = { tr: ['Sola kaydır', 'Sağa kaydır'], en: ['Scroll left', 'Scroll right'], de: ['Nach links blättern', 'Nach rechts blättern'] };
  const labels = L[(document.documentElement.lang || 'en').slice(0, 2)] || L.en;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const icon = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  document.querySelectorAll('.stories, .tagbar, .dsw-list').forEach((el) => {
    const wrap = document.createElement('div');
    wrap.className = `hs-wrap ${el.classList.contains('stories') ? 'hs-stories' : el.classList.contains('dsw-list') ? 'hs-dsw' : 'hs-tags'}`;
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

// Small message at the bottom ("Added to favorites"). One at a time; a long one stays until closed.
const toast = (() => {
  const el = document.querySelector('.toast');
  if (!el) return () => {};
  const txt = el.querySelector('.toast-t');
  const x = el.querySelector('.toast-x');
  let timer = null;
  const hide = () => { clearTimeout(timer); el.hidden = true; el.classList.remove('long'); };
  x.addEventListener('click', hide);
  return (msg, long = false) => {
    clearTimeout(timer);
    txt.textContent = msg;
    el.classList.toggle('long', long);
    el.hidden = false;
    timer = setTimeout(hide, long ? 9000 : 2600);
  };
})();

// Settings sheet (gear in the header), laid out like iOS Settings: a main list of grouped rows, and sub-pages
// (language, text size, tab order) that slide in with a back button. Saved only in this browser.
// public/prefs.js applies the saved values before the page is drawn; this keeps them in step when changed.
(() => {
  const d = document.documentElement;
  const btn = document.querySelector('.set-btn');
  const sheet = document.getElementById('settings-sheet');
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* private mode */ } };
  const meta = document.querySelector('meta[name="viewport"]');
  const BASE = 'width=device-width, initial-scale=1, viewport-fit=cover';
  const zoomOff = () => d.getAttribute('data-zoom') === 'off';
  const setZoom = (on) => {
    if (on) d.removeAttribute('data-zoom'); else d.setAttribute('data-zoom', 'off');
    if (meta) meta.setAttribute('content', on ? BASE : `${BASE}, maximum-scale=1, user-scalable=no`);
  };
  // iOS Safari ignores user-scalable=no in a browser tab, so also stop its pinch gesture directly.
  ['gesturestart', 'gesturechange'].forEach((ev) => document.addEventListener(ev, (e) => { if (zoomOff()) e.preventDefault(); }, { passive: false }));
  if (!btn || !sheet) return;
  const radios = [...sheet.querySelectorAll('input[name="ts"]')];
  const sw = sheet.querySelector('#set-zoom-in');
  const zoomRow = sheet.querySelector('.set-zoom');
  const tsV = sheet.querySelector('.set-ts-v');
  let tsNames = {};
  try { tsNames = JSON.parse(tsV.dataset.names); } catch (_) { /* labels stay */ }
  const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (zoomRow && touch) zoomRow.hidden = false;
  const sync = () => {
    const ts = d.getAttribute('data-ts') || 'm';
    radios.forEach((r) => { r.checked = r.value === ts; });
    if (tsV && tsNames[ts]) tsV.textContent = tsNames[ts];
    if (sw) sw.checked = !zoomOff();
  };
  radios.forEach((r) => r.addEventListener('change', () => {
    if (!r.checked) return;
    if (r.value === 'm') d.removeAttribute('data-ts'); else d.setAttribute('data-ts', r.value);
    put('pref-ts', r.value);
    sync();
  }));
  sw && sw.addEventListener('change', () => { setZoom(sw.checked); put('pref-zoom', sw.checked ? 'on' : 'off'); });

  // Read aloud: the voice list comes from the device (window.aiVoice, set up by the player above).
  const vp = sheet.querySelector('.set-voice');
  const vSel = vp && vp.querySelector('#set-voice-in');
  const vVal = sheet.querySelector('.set-voice-v');
  const vLang = vp ? vp.dataset.lang : 'tr-TR';
  const voiceLabel = () => {
    const av = window.aiVoice;
    if (!vVal) return;
    if (!av) { vVal.closest('li').hidden = true; return; }
    const id = av.saved(vLang);
    const v = id && av.list(vLang).find((x) => av.id(x) === id);
    vVal.textContent = v ? v.name.replace(/\s*\(.*\)\s*$/, '') : vp.dataset.auto;
  };
  const voicePane = () => {
    const av = window.aiVoice;
    if (!vSel || !av) return;
    const fillList = () => {
      const list = av.list(vLang);
      const cur = av.saved(vLang);
      vSel.length = 1;
      for (const v of list) {
        const o = document.createElement('option');
        o.value = av.id(v);
        o.textContent = `${v.name}${v.localService === false ? ' ☁' : ''}`;
        if (o.value === cur) o.selected = true;
        vSel.appendChild(o);
      }
      vp.querySelector('.set-voice-none').hidden = list.length > 0;
      voiceLabel();
    };
    fillList();
    av.ready(fillList);
  };
  if (vSel) {
    vSel.addEventListener('change', () => { window.aiVoice && window.aiVoice.save(vLang, vSel.value); voiceLabel(); });
    vp.querySelector('.set-voice-try').addEventListener('click', () => window.aiVoice && window.aiVoice.speak(vp.dataset.sample, vLang));
    if (window.aiVoice) window.aiVoice.ready(voiceLabel); else voiceLabel();
  }
  document.querySelectorAll('.voice-open').forEach((b) => b.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-settings', { detail: 'voice' }))));

  // Panes
  const head = sheet.querySelector('#set-h');
  const back = sheet.querySelector('.set-back');
  const panes = [...sheet.querySelectorAll('.set-pane')];
  let from = null;
  const show = (name, focusEl) => {
    panes.forEach((p) => { p.hidden = p.dataset.pane !== name; });
    const opener = sheet.querySelector(`.set-nav[data-go="${name}"]`);
    head.textContent = name === 'main' ? head.dataset.main : (opener ? opener.dataset.title : head.dataset.main);
    back.hidden = name === 'main';
    sheet.dataset.pane = name;
    const card = sheet.querySelector('.set-card');
    if (card) card.scrollTop = 0;
    if (name === 'tabs') tabs.render();
    if (name === 'voice') voicePane();
    (focusEl || head).focus({ preventScroll: true });
  };
  sheet.querySelectorAll('.set-nav[data-go]').forEach((b) => b.addEventListener('click', () => { from = b; show(b.dataset.go); }));
  back.addEventListener('click', () => { show('main', from); from = null; });

  const open = (pane) => {
    sync();
    if (!sheet.open) { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); }
    from = pane ? sheet.querySelector(`.set-nav[data-go="${pane}"]`) : null;
    show(pane || 'main', pane ? null : sheet.querySelector('.set-x'));
  };
  const close = () => { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); };
  btn.addEventListener('click', () => open());
  document.addEventListener('open-settings', (e) => open(e.detail));
  sheet.querySelector('.set-x').addEventListener('click', close);
  // A tap on the dimmed area outside the card closes it.
  sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
  window.addEventListener('storage', (e) => {
    if (e.key === 'pref-ts') { const v = e.newValue; if (v === 's' || v === 'l' || v === 'xl') d.setAttribute('data-ts', v); else d.removeAttribute('data-ts'); }
    if (e.key === 'pref-zoom' && (e.newValue === 'on' || e.newValue === 'off')) setZoom(e.newValue === 'on');
    if (e.key === 'tabs-v1' && window.aiTabs) { let o = null; try { o = JSON.parse(e.newValue || 'null'); } catch (_) { /* default */ } window.aiTabs.apply(o); document.dispatchEvent(new Event('tabs-changed')); }
  });

  // Tab order editor: two lists ("in the tab bar", "under More"); arrows move a tab one place.
  const ed = sheet.querySelector('.tabs-ed');
  const tabs = {
    render() {
      if (!ed || !window.aiTabs) return;
      const bar = ed.querySelector('.tabs-bar');
      const more = ed.querySelector('.tabs-more');
      const rows = {};
      ed.querySelectorAll('li[data-k]').forEach((li) => { rows[li.dataset.k] = li; });
      const o = window.aiTabs.order;
      o.forEach((k, i) => {
        const li = rows[k];
        if (!li) return;
        (i < 4 ? bar : more).append(li);
        li.querySelector('.tab-up').disabled = i === 0;
        li.querySelector('.tab-down').disabled = i === o.length - 1;
      });
    },
  };
  if (ed && window.aiTabs) {
    const live = ed.querySelector('.tabs-live');
    const save = (o) => {
      // Same as the default for the reader's interests: keep no hand-made order, so a later change of
      // interests can still move the tabs (public/prefs.js).
      const same = o.join() === (window.aiTabs.base || window.aiTabs.TABS).join();
      put('tabs-v1', same ? null : JSON.stringify(o));
      window.aiTabs.apply(o);
      tabs.render();
      document.dispatchEvent(new Event('tabs-changed'));
    };
    ed.addEventListener('click', (e) => {
      const b = e.target.closest('.tab-up, .tab-down');
      if (!b || b.disabled) return;
      const li = b.closest('li[data-k]');
      const o = window.aiTabs.order.slice();
      const i = o.indexOf(li.dataset.k);
      const j = b.classList.contains('tab-up') ? i - 1 : i + 1;
      if (j < 0 || j >= o.length) return;
      [o[i], o[j]] = [o[j], o[i]];
      save(o);
      // Keep focus on the arrow the reader is using; at the end of the list use the other one.
      const again = li.querySelector(b.classList.contains('tab-up') ? '.tab-up' : '.tab-down');
      (again.disabled ? li.querySelector(b.classList.contains('tab-up') ? '.tab-down' : '.tab-up') : again).focus({ preventScroll: true });
      if (live) live.textContent = ed.dataset.moved.replace('{x}', li.querySelector('.set-t').textContent).replace('{n}', String(j + 1));
    });
    const reset = ed.querySelector('.set-reset');
    reset && reset.addEventListener('click', () => { save((window.aiTabs.base || window.aiTabs.TABS).slice()); });
  }
})();

// Interests: the checklist in Settings, the sheet on the app's first launch and the strip on the home page.
// All of it reads and writes only localStorage (window.aiProfile above); nothing is sent to the server.
(() => {
  const P = window.aiProfile;
  if (!P) return;
  const sheet = document.getElementById('prof-sheet');
  const pane = document.querySelector('.prof-pane');
  const label = document.querySelector('.set-prof-v');
  const strip = document.querySelector('.prof-strip');
  const names = (() => { try { return JSON.parse(label ? label.dataset.names : '{}'); } catch (_) { return {}; } })();
  const lists = [...document.querySelectorAll('.prof-list')];
  const picked = (list) => [...list.querySelectorAll('input[name="prof"]:checked')].map((i) => i.value).filter((k) => k !== 'general');
  const show = (list, sel) => {
    list.querySelectorAll('input[name="prof"]').forEach((i) => { i.checked = i.value === 'general' ? !sel.length : sel.includes(i.value); });
  };
  const setLabel = (sel) => {
    if (!label) return;
    label.textContent = !sel.length ? (names.general || '') : sel.length === 1 ? (names[sel[0]] || '') : `${names[sel[0]] || ''} +${sel.length - 1}`;
  };
  // General and the four interests are exclusive: General clears the others, any interest clears General,
  // and clearing the last interest goes back to General.
  lists.forEach((list) => list.addEventListener('change', (e) => {
    const i = e.target;
    if (!i || i.name !== 'prof') return;
    const all = [...list.querySelectorAll('input[name="prof"]')];
    const g = all.find((x) => x.value === 'general');
    if (i.value === 'general' && i.checked) all.forEach((x) => { if (x !== g) x.checked = false; });
    else if (i.value !== 'general' && i.checked && g) g.checked = false;
    if (g && !all.some((x) => x.checked)) g.checked = true;
  }));
  const cur = P.read();
  const now = cur || [];
  lists.forEach((l) => show(l, now));
  setLabel(now);

  // Settings: a change applies at once, like iOS Settings.
  if (pane) {
    const list = pane.querySelector('.prof-list');
    list.addEventListener('change', () => {
      const v = P.save(picked(list));
      setLabel(v);
      if (strip) strip.hidden = true;
      toast(v.length ? pane.dataset.saved : pane.dataset.general);
    });
  }
  document.addEventListener('profile-changed', (e) => { lists.forEach((l) => show(l, e.detail)); setLabel(e.detail); });
  window.addEventListener('storage', (e) => { if (e.key === 'profile-v1') { const v = P.read() || []; P.save(v); } });

  // First launch of the installed app, and the home page strip on the website: the same sheet.
  if (!sheet) return;
  const list = sheet.querySelector('.prof-list');
  let opener = null;
  const open = (from) => {
    opener = from || null;
    show(list, P.read() || []);
    if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
    const first = list.querySelector('input[name="prof"]');
    first && first.focus({ preventScroll: true });
  };
  const finish = (v) => {
    const sel = P.save(v);
    if (strip) strip.hidden = true;
    toast(sel.length && pane ? pane.dataset.saved : pane ? pane.dataset.general : '');
    if (opener && opener.isConnected && !opener.closest('[hidden]')) opener.focus({ preventScroll: true });
    document.dispatchEvent(new Event('prof-done'));
  };
  sheet.addEventListener('close', () => { finish(sheet.returnValue === 'save' ? picked(list) : []); });
  // Escape closes it like "Skip".
  sheet.addEventListener('cancel', () => { sheet.returnValue = 'skip'; });

  const mm = (q) => window.matchMedia && window.matchMedia(q).matches;
  const app = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || navigator.standalone === true;
  if (cur === null && app) {
    const later = () => setTimeout(() => { if (P.read() === null && !document.querySelector('dialog[open]')) open(); }, 600);
    if (window.__consentDone) later(); else document.addEventListener('consent-done', later, { once: true });
  }
  if (strip) {
    let hid = null;
    try { hid = localStorage.getItem('prof-strip-x'); } catch (_) { /* none */ }
    if (cur === null && !app && !hid) strip.hidden = false;
    strip.querySelector('.prof-strip-go').addEventListener('click', (e) => open(e.currentTarget));
    strip.querySelector('.prof-strip-x').addEventListener('click', () => {
      strip.hidden = true;
      try { localStorage.setItem('prof-strip-x', '1'); } catch (_) { /* private mode */ }
      const h = document.querySelector('h1');
      h && h.focus && h.focus({ preventScroll: true });
    });
  }
})();

// Week in review: "Summary for" buttons. Each shows that interest's summary and only the stories that fit it,
// hides themes left empty and fixes the counts; General shows the digest's intro and every story. It starts on
// the reader's first interest. Everything is already in the page, so switching makes no request.
(() => {
  const wk = document.querySelector('article.wk');
  const bar = wk && wk.querySelector('.wk-pbs');
  if (!bar) return;
  const btns = [...bar.querySelectorAll('.wk-pb')];
  const views = [...wk.querySelectorAll('.wk-pv')];
  const rows = [...wk.querySelectorAll('.wk-row')];
  const themes = [...wk.querySelectorAll('.wk-theme')];
  const chips = [...wk.querySelectorAll('.wk-jump .chip')];
  const note = wk.querySelector('.wk-pv-n');
  const all = wk.querySelector('.wk-pv-all');
  const fill = (s, n) => String(s || '').replace('{n}', String(n));
  const pick = (k, focus) => {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.p === k)));
    views.forEach((v) => { v.hidden = v.dataset.p !== k; });
    let shown = 0;
    rows.forEach((r) => {
      const ok = k === 'general' || (r.dataset.aud || '').split(' ').includes(k);
      r.hidden = !ok;
      if (ok) shown += 1;
    });
    themes.forEach((sec) => {
      const n = [...sec.querySelectorAll('.wk-row')].filter((r) => !r.hidden).length;
      sec.hidden = n === 0;
      const c = sec.querySelector('.wk-cnt');
      if (c) c.textContent = fill(wk.dataset.count, n);
      const chip = chips.find((x) => x.dataset.t === sec.id.slice(2));
      if (chip) { chip.hidden = n === 0; const cn = chip.querySelector('.wk-n'); if (cn) cn.textContent = String(n); }
    });
    if (note) { note.hidden = k === 'general'; note.textContent = k === 'general' ? '' : fill(wk.dataset.shown, shown); }
    if (all) all.hidden = k === 'general';
    const b = btns.find((x) => x.dataset.p === k);
    // Keep the pressed button visible in the sideways-scrolling row (only the row scrolls, never the page).
    if (b) { const l = b.getBoundingClientRect().left - bar.getBoundingClientRect().left + bar.scrollLeft; if (l < bar.scrollLeft || l + b.offsetWidth > bar.scrollLeft + bar.clientWidth) bar.scrollLeft = Math.max(0, l - 16); }
    if (focus && b) b.focus({ preventScroll: true });
  };
  bar.addEventListener('click', (e) => { const b = e.target.closest('.wk-pb'); if (b) pick(b.dataset.p); });
  const back = all && all.querySelector('button');
  back && back.addEventListener('click', () => pick('general', true));
  const first = () => { const mine = (window.aiProfile && window.aiProfile.read()) || []; return mine.find((k) => btns.some((b) => b.dataset.p === k)) || 'general'; };
  const start = first();
  if (start !== 'general') pick(start);
  document.addEventListener('profile-changed', () => pick(first()));
})();

// "More": on a phone a sheet with the sections that are not in the bottom bar; on a wider screen a menu under
// the header's "More" button. Both offer "Edit tabs". The More button is highlighted when the page you are on
// is one of the sections inside it.
(() => {
  const sheet = document.getElementById('more-sheet');
  const tabMore = document.querySelector('.tab-more');
  const navMore = document.querySelector('.nav-more');
  const menu = document.getElementById('more-menu');
  const editTabs = () => document.dispatchEvent(new CustomEvent('open-settings', { detail: 'tabs' }));
  const mark = () => {
    const hidden = (sel) => { const el = document.querySelector(sel); return !!el && getComputedStyle(el).display === 'none'; };
    if (tabMore) tabMore.classList.toggle('on', hidden('.tabbar a.on'));
    if (navMore) navMore.classList.toggle('on', hidden('.nav > a.on'));
  };
  mark();
  document.addEventListener('tabs-changed', mark);
  if (window.matchMedia) ['(max-width:760px)', '(min-width:1100px)'].forEach((q) => { const m = window.matchMedia(q); (m.addEventListener ? m.addEventListener('change', mark) : m.addListener(mark)); });
  if (sheet && tabMore) {
    const close = () => { if (sheet.close) sheet.close(); else sheet.removeAttribute('open'); };
    tabMore.addEventListener('click', () => { if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', ''); });
    sheet.querySelector('.more-x').addEventListener('click', close);
    sheet.addEventListener('click', (e) => { if (e.target === sheet) close(); });
    sheet.querySelector('.more-edit-btn').addEventListener('click', () => { close(); editTabs(); });
  }
  if (navMore && menu) {
    const wrap = navMore.parentElement;
    const set = (open) => { menu.hidden = !open; navMore.setAttribute('aria-expanded', String(open)); };
    navMore.addEventListener('click', () => set(menu.hidden));
    document.addEventListener('click', (e) => { if (!menu.hidden && !wrap.contains(e.target)) set(false); });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { set(false); navMore.focus(); } });
    wrap.addEventListener('focusout', (e) => { if (!menu.hidden && e.relatedTarget && !wrap.contains(e.relatedTarget)) set(false); });
    menu.querySelector('.more-edit').addEventListener('click', () => { set(false); editTabs(); });
  }
})();

// Favorites: kept only in this browser (localStorage), never sent anywhere. Star buttons on story pages and
// cards add or remove a story; the Favorites page (tab bar) lists them. The first star explains where they are.
(() => {
  const KEY = 'favs-v1';
  const SLUG = /^[a-z0-9-]{1,160}$/;
  const clip = (v, n) => String(v == null ? '' : v).slice(0, n);
  const clean = (x) => (x && SLUG.test(x.id || '') && SLUG.test(x.slug || '') && ['tr', 'en', 'de'].includes(x.lang)
    ? { id: x.id, slug: x.slug, lang: x.lang, title: clip(x.title, 300), summary: clip(x.summary, 600), org: clip(x.org, 120), date: clip(x.date, 40), at: Number(x.at) || Date.now() }
    : null);
  const read = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.map(clean).filter(Boolean) : []; } catch (_) { return []; } };
  const write = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); return true; } catch (_) { return false; } };
  const has = (id) => read().some((x) => x.id === id);
  const L = (document.querySelector('.toast') || { dataset: {} }).dataset; // labels in the page's language

  const paint = (b, on) => {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    const label = on ? L.remove : L.add;
    b.setAttribute('aria-label', label);
    b.title = label;
    const span = b.querySelector('span');
    if (span) span.textContent = label;
  };
  const allButtons = () => [...document.querySelectorAll('button.fav-btn[data-fav]')];
  const refresh = () => { const ids = new Set(read().map((x) => x.id)); allButtons().forEach((b) => { try { paint(b, ids.has(JSON.parse(b.dataset.fav).id)); } catch (_) { /* ignore */ } }); };

  allButtons().forEach((b) => {
    let data = null;
    try { data = clean(JSON.parse(b.dataset.fav)); } catch (_) { /* ignore */ }
    if (!data) return;
    b.hidden = false;
    paint(b, has(data.id));
    b.addEventListener('click', (e) => {
      e.preventDefault();
      const list = read();
      const i = list.findIndex((x) => x.id === data.id);
      let seen = false;
      try { seen = !!localStorage.getItem('favs-hint'); } catch (_) { /* ignore */ }
      const first = list.length === 0 && !seen;
      if (i >= 0) list.splice(i, 1); else list.unshift({ ...data, at: Date.now() });
      if (!write(list)) return;
      refresh();
      if (i >= 0) toast(L.removed);
      else if (first) { toast(L.first, true); try { localStorage.setItem('favs-hint', '1'); } catch (_) { /* ignore */ } }
      else toast(L.added);
    });
  });

  // The Favorites page: draw the saved stories as cards, built with DOM calls (no HTML from storage).
  const root = document.querySelector('.favs');
  const draw = () => {
    if (!root) return;
    const grid = root.querySelector('.favs-grid');
    const empty = root.querySelector('.favs-empty');
    const count = root.querySelector('.favs-count');
    const lang = root.dataset.lang;
    const list = read();
    grid.textContent = '';
    empty.hidden = list.length > 0;
    count.hidden = list.length === 0;
    count.textContent = root.dataset.count.replace('{n}', list.length);
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    for (const x of list) {
      const href = `/${lang}/a/${x.slug}`;
      const art = el('article', 'card');
      const cover = el('a', 'cover'); cover.href = href; cover.tabIndex = -1; cover.setAttribute('aria-hidden', 'true');
      const img = el('img'); img.src = `/cover/${x.id}.svg`; img.alt = ''; img.width = 1200; img.height = 630; img.loading = 'lazy';
      cover.append(img);
      const body = el('div', 'card-body');
      const meta = el('div', 'meta');
      if (x.org) meta.append(el('span', 'org', x.org));
      const dt = new Date(x.date);
      if (!Number.isNaN(dt.getTime())) {
        if (x.org) meta.append(el('span', 'dot', '·'));
        const tm = el('time', null, dt.toLocaleDateString(document.documentElement.lang || lang, { day: 'numeric', month: 'long', year: 'numeric' }));
        tm.dateTime = x.date;
        meta.append(tm);
      }
      const h = el('h2', 'card-title'); const a = el('a', null, x.title); a.href = href; a.lang = x.lang; h.append(a);
      const p = el('p', 'summary', x.summary); p.lang = x.lang;
      const foot = el('div', 'card-foot');
      const rm = el('button', 'fav-btn small on'); rm.type = 'button';
      rm.setAttribute('aria-pressed', 'true'); rm.setAttribute('aria-label', `${root.dataset.remove}: ${x.title}`); rm.title = root.dataset.remove;
      rm.innerHTML = document.querySelector('.favs-empty-ic').innerHTML; // our own star drawing from the page
      rm.addEventListener('click', () => {
        write(read().filter((y) => y.id !== x.id));
        toast(root.dataset.removed);
        draw();
        const next = grid.querySelector('.fav-btn') || root.querySelector('.favs-empty a');
        next && next.focus();
      });
      foot.append(el('div', 'chips'), rm);
      body.append(meta, h, p, foot);
      art.append(cover, body);
      grid.append(art);
    }
  };
  draw();
  // Another tab changed the list.
  window.addEventListener('storage', (e) => { if (e.key === KEY) { refresh(); draw(); } });
  // Coming back with the Back button can show a cached copy of the page; bring the stars up to date.
  window.addEventListener('pageshow', (e) => { if (e.persisted) { refresh(); draw(); } });
})();

// Notification inbox: public/sw.js saves every notification that arrives (opened or not) in IndexedDB
// 'ai-inbox' on this device; nothing is sent anywhere. Here: the bell in the header with the unread count,
// the inbox page, "read" marks (opening the page a notification points to marks it read) and the app badge.
(() => {
  if (!('indexedDB' in window)) return;
  const bell = document.querySelector('.nav-inbox');
  const root = document.querySelector('.inbox');
  const idb = () => new Promise((res, rej) => {
    const r = indexedDB.open('ai-inbox', 1);
    r.onupgradeneeded = () => { const st = r.result.createObjectStore('items', { keyPath: 'tag' }); st.createIndex('ts', 'ts'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const run = async (mode, fn) => {
    const db = await idb();
    try { return await new Promise((res, rej) => { const tx = db.transaction('items', mode); const out = fn(tx.objectStore('items')); tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); }); } finally { db.close(); }
  };
  const all = () => run('readonly', (st) => { const box = []; st.index('ts').openCursor(null, 'prev').onsuccess = (e) => { const c = e.target.result; if (c) { box.push(c.value); c.continue(); } }; return box; });
  const markRead = (tags) => run('readwrite', (st) => { for (const t of tags) st.get(t).onsuccess = (e) => { const x = e.target.result; if (x && !x.read) { x.read = true; st.put(x); } }; });
  const local = (u) => { try { const x = new URL(u, location.origin); return x.origin === location.origin ? x : null; } catch (_) { return null; } };
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };

  const paintBell = (items) => {
    const n = items.filter((x) => !x.read).length;
    try { if (navigator.setAppBadge) { if (n) navigator.setAppBadge(n); else navigator.clearAppBadge(); } } catch (_) { /* not supported */ }
    if (!bell) return;
    bell.hidden = !(items.length || get('push-on') === '1');
    const badge = bell.querySelector('.inbox-n');
    badge.hidden = !n;
    badge.textContent = n > 9 ? '9+' : String(n);
    const label = n ? bell.dataset.unread.replace('{n}', n) : bell.dataset.label;
    bell.setAttribute('aria-label', label); bell.title = label;
  };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const draw = (items) => {
    if (!root) return;
    const lang = root.dataset.lang;
    const list = root.querySelector('.inbox-list');
    const n = items.filter((x) => !x.read).length;
    list.textContent = '';
    root.querySelector('.inbox-empty').hidden = items.length > 0;
    root.querySelector('.inbox-bar').hidden = items.length === 0;
    root.querySelector('.inbox-foot').hidden = items.length === 0;
    root.querySelector('.inbox-count').textContent = n ? root.dataset.count.replace('{n}', n) : root.dataset.allread;
    root.querySelector('.inbox-all').hidden = !n;
    const when = new Intl.DateTimeFormat(document.documentElement.lang || lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    for (const x of items) {
      const u = local(x.url);
      const li = el('li');
      const a = el('a', `inbox-item glass${x.read ? '' : ' unread'}`);
      a.href = u ? u.pathname + u.search : '/';
      const meta = el('span', 'inbox-meta');
      if (!x.read) { const dot = el('span', 'inbox-dot'); meta.append(dot, el('span', 'sr-only', `${root.dataset.new}: `)); }
      meta.append(el('span', 'inbox-kind', root.dataset[`k${(x.kind || 'news').replace(/^./, (c) => c.toUpperCase())}`] || root.dataset.kNews));
      const tm = el('time', null, when.format(new Date(x.ts))); tm.dateTime = new Date(x.ts).toISOString();
      meta.append(el('span', 'dot', '·'), tm);
      a.append(meta, el('strong', 'inbox-title', x.title));
      if (x.body) a.append(el('span', 'inbox-body', x.body));
      a.addEventListener('click', () => { if (!x.read) markRead([x.tag]).catch(() => {}); });
      li.append(a);
      list.append(li);
    }
  };

  const refresh = async () => {
    let items = [];
    try { items = await all(); } catch (_) { /* private mode or blocked */ }
    // The page a notification points to counts as read once it is open.
    const here = items.filter((x) => !x.read && (local(x.url) || {}).pathname === location.pathname);
    if (here.length) { try { await markRead(here.map((x) => x.tag)); here.forEach((x) => { x.read = true; }); } catch (_) { /* ignore */ } }
    paintBell(items);
    draw(items);
  };
  if (root) {
    root.querySelector('.inbox-all').addEventListener('click', async () => {
      try { await markRead((await all()).map((x) => x.tag)); } catch (_) { /* ignore */ }
      await refresh();
      const first = root.querySelector('.inbox-item'); if (first) first.focus();
    });
    root.querySelector('.inbox-clear').addEventListener('click', async () => {
      try { await run('readwrite', (st) => { st.clear(); }); } catch (_) { /* ignore */ }
      await refresh();
      toast(root.dataset.removed);
    });
  }
  refresh();
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'inbox') refresh(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
})();

// Google Analytics, only after the reader accepts in the cookie banner (or turns it on in Settings).
// Until then gtag.js is never requested and no cookie is written. Ads storage stays denied always.
// Only in countries that need consent (src/worker.js CONSENT_CC via /api/geo); elsewhere it is on by default.
// The cookieless counter above keeps running either way. Choice: localStorage 'consent-ga' = 'yes' | 'no' | 'auto'.
(() => {
  const GA_ID = 'G-RJM7HB46X4';
  const KEY = 'consent-ga';
  const get = () => { try { return localStorage.getItem(KEY); } catch (_) { return null; } };
  const put = (v) => { try { if (v == null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (_) { /* private mode */ } };
  let loaded = false;
  const load = () => {
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
    document.head.append(s);
  };
  const dropCookies = () => {
    const host = location.hostname; const parts = host.split('.');
    const domains = ['', host, `.${host}`, parts.length > 2 ? `.${parts.slice(-2).join('.')}` : ''];
    document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((n) => /^_ga|^_gid|^_gat/.test(n)).forEach((n) => {
      domains.forEach((d) => { document.cookie = `${n}=; Max-Age=0; path=/${d ? `; domain=${d}` : ''}`; });
    });
  };
  const banner = document.querySelector('.consent');
  const sw = document.getElementById('set-ga-in');
  // Other parts (the notification question) wait until the cookie banner is answered or not needed.
  const done = () => { window.__consentDone = true; document.dispatchEvent(new Event('consent-done')); };
  const set = (v) => {
    put(v);
    if (banner) banner.hidden = true;
    if (sw) sw.checked = v === 'yes' || v === 'auto';
    if (v === 'yes' || v === 'auto') load();
    else { if (window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' }); window[`ga-disable-${GA_ID}`] = true; dropCookies(); }
    done();
  };
  const c = get();
  if (sw) { sw.checked = c === 'yes' || c === 'auto'; sw.addEventListener('change', () => set(sw.checked ? 'yes' : 'no')); }
  const ask = () => {
    if (!banner) { done(); return; }
    banner.hidden = false;
    banner.querySelector('.consent-yes').addEventListener('click', () => set('yes'));
    banner.querySelector('.consent-no').addEventListener('click', () => set('no'));
  };
  if (c === 'yes') { load(); done(); }
  else if (c === 'no') done();
  else {
    // No choice yet (or on by default before): ask the server whether this country needs consent first.
    // 'auto' = on by default where no banner is needed; the reader can still turn it off in Settings.
    fetch('/api/geo', { cache: 'no-store' }).then((r) => r.json()).then((g) => {
      if (g && g.consent === false) { put('auto'); if (sw) sw.checked = true; load(); done(); }
      else { if (c === 'auto') put(null); ask(); }
    }).catch(() => { if (c === 'auto') { load(); done(); } else ask(); });
  }
})();

// Notifications (Firebase Cloud Messaging), only in the app added to the home screen and only after the
// reader turns them on in Settings (iOS lets a web app ask only then, and only from a tap).
// public/push.js (Firebase, ~16 KB gzip) is loaded only at that moment. The token and the page language
// go to /api/push; when the reader changes language the subscription follows it.
(() => {
  const VAPID = 'BGbwAxhf1ai7PIEjddJqa_aBRy1guOIYdK5_UkZM8VwWXhB-vES1QIJBBBK18PmLsQhxZBxNalddrLSa7_hSD28';
  const row = document.querySelector('.set-push');
  const sw = document.getElementById('set-push-in');
  const msg = document.querySelector('.set-push-msg');
  if (!row || !sw) return;
  const lang = (document.documentElement.lang || 'tr').slice(0, 2);
  const mm = (q) => window.matchMedia && window.matchMedia(q).matches;
  const app = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || navigator.standalone === true;
  const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!able) return;
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const put = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* private mode */ } };
  const say = (key) => { if (!msg) return; const t = msg.dataset[key]; msg.textContent = t || ''; msg.hidden = !t; };
  row.hidden = false;
  const hint = document.querySelector('.set-push-hint');
  if (hint) hint.hidden = false;
  const on = get('push-on') === '1' && Notification.permission === 'granted';
  sw.checked = on;
  if (!app) { sw.disabled = true; say('install'); }
  let lib = null;
  const loadLib = () => lib || (lib = new Promise((res, rej) => {
    if (window.aiPush) { res(window.aiPush); return; }
    const s = document.createElement('script'); s.src = '/push.js?v=1'; s.async = true;
    s.onload = () => (window.aiPush ? res(window.aiPush) : rej(new Error('push.js')));
    s.onerror = () => rej(new Error('push.js'));
    document.head.append(s);
  }));
  const post = (body) => fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => { if (!r.ok) throw new Error(`api ${r.status}`); return r.json(); });
  const enable = async () => {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { sw.checked = false; say('denied'); return; }
    sw.disabled = true;
    try {
      const p = await loadLib();
      const token = await p.token(VAPID);
      await post({ token, lang });
      put('push-on', '1'); put('push-token', token); put('push-lang', lang);
      say('on');
    } catch (e) { sw.checked = false; put('push-on', null); say('error'); }
    sw.disabled = false;
  };
  const disable = async () => {
    sw.disabled = true;
    const token = get('push-token');
    try { if (token) await post({ token, off: true }); const p = await loadLib(); await p.remove(); } catch (_) { /* best effort */ }
    put('push-on', null); put('push-token', null); put('push-lang', null);
    say('off'); sw.disabled = false;
  };
  sw.addEventListener('change', () => { (sw.checked ? enable : disable)(); });
  // One-time question when the installed app is first opened (after the cookie banner, never on top of it).
  // "Yes" is a tap, so iOS lets the page ask for permission; "Not now" never asks again.
  const pop = document.querySelector('.push-ask');
  if (pop && app && Notification.permission === 'default' && !get('push-asked')) {
    const show = () => {
      if (!pop.hidden || get('push-asked')) return;
      // The interests sheet comes first on the first launch; ask about notifications once it is closed.
      const ps = document.getElementById('prof-sheet');
      if (ps && ps.open) { document.addEventListener('prof-done', () => setTimeout(show, 900), { once: true }); return; }
      pop.hidden = false;
      pop.querySelector('.push-ask-no').focus({ preventScroll: true });
    };
    const close = () => { pop.hidden = true; put('push-asked', '1'); };
    pop.querySelector('.push-ask-yes').addEventListener('click', () => { close(); sw.checked = true; enable(); });
    pop.querySelector('.push-ask-no').addEventListener('click', close);
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    const later = () => setTimeout(show, 1200);
    if (window.__consentDone) later(); else document.addEventListener('consent-done', later, { once: true });
  }
  // Language changed since subscribing: move the subscription to this language.
  const tok = get('push-token');
  if (on && tok && get('push-lang') !== lang) post({ token: tok, lang }).then(() => put('push-lang', lang)).catch(() => {});
})();

// Follow a story and "new since your last visit" (2026-12-30, docs/FOLLOW.md). Both live only on this device.
// follow-v1: [{ s: story id, slug, t: title, lang, seen: newest write time already seen }], at most 50.
// If at least one story is followed, the shared list /api/developments (the same for everyone, edge-cached) is read at
// most every 30 minutes and compared here; nothing about the reader is sent. The Favorites tab gets a dot when a
// followed story has a newer development, and the Favorites page lists the followed stories.
(() => {
  const KEY = 'follow-v1', CHK = 'follow-chk-v1', MAX = 50, EVERY = 30 * 60e3;
  const SLUG = /^[a-z0-9-]{1,160}$/;
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
  const clean = (x) => (x && SLUG.test(x.s || '') && SLUG.test(x.slug || '') && ['tr', 'en', 'de'].includes(x.lang)
    ? { s: x.s, slug: x.slug, t: String(x.t || '').slice(0, 200), lang: x.lang, seen: String(x.seen || '').slice(0, 30) } : null);
  const read = () => { try { const a = JSON.parse(get(KEY) || '[]'); return Array.isArray(a) ? a.map(clean).filter(Boolean) : []; } catch (_) { return []; } };
  const write = (a) => put(KEY, JSON.stringify(a.slice(0, MAX)));
  const L = (document.querySelector('.toast') || { dataset: {} }).dataset;
  const lang = L.lang || document.documentElement.lang || 'tr';
  const cache = () => { try { const c = JSON.parse(get(CHK) || 'null'); return c && c.lang === lang && Array.isArray(c.items) ? c : null; } catch (_) { return null; } };
  // Newest development per followed story that is newer than what the reader has seen.
  const fresh = (items) => {
    const by = new Map(items.map((x) => [x.s, x]));
    return read().map((f) => ({ f, d: by.get(f.s) })).filter((x) => x.d && x.d.c > (x.f.seen || ''));
  };

  // Opening a story the reader follows marks everything in it as seen.
  const story = document.querySelector('.story[data-story]');
  if (story) {
    const list = read();
    const f = list.find((x) => x.s === story.dataset.story);
    if (f && story.dataset.latest > (f.seen || '')) { f.seen = story.dataset.latest; write(list); }
  }

  const dot = (on) => {
    document.querySelectorAll('a[data-k="favs"]').forEach((a) => {
      let d = a.querySelector('.tab-dot');
      if (on && !d) {
        d = document.createElement('span'); d.className = 'tab-dot';
        const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = `, ${L.followNew || ''}`;
        d.append(sr); a.append(d);
      } else if (!on && d) d.remove();
    });
  };

  // Buttons on story pages.
  document.querySelectorAll('button.follow-btn[data-follow]').forEach((b) => {
    let data = null;
    try { const j = JSON.parse(b.dataset.follow); data = clean({ ...j, seen: j.c }); } catch (_) { /* ignore */ }
    if (!data) return;
    const paint = (on) => {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? b.dataset.onLabel : b.dataset.offLabel);
      b.querySelector('span').textContent = on ? b.dataset.on : b.dataset.off;
    };
    b.hidden = false;
    paint(read().some((x) => x.s === data.s));
    b.addEventListener('click', () => {
      const list = read();
      const i = list.findIndex((x) => x.s === data.s);
      if (i >= 0) { list.splice(i, 1); write(list); paint(false); toast(b.dataset.removed); return; }
      if (list.length >= MAX) { toast(b.dataset.full, true); return; }
      list.unshift(data);
      if (!write(list)) return;
      paint(true);
      toast(b.dataset.added, true);
    });
  });

  // The Favorites page: the followed stories, newest development first.
  const box = document.querySelector('.follows');
  const draw = (items) => {
    if (!box) return;
    const list = read();
    box.hidden = false;
    const ul = box.querySelector('.follows-list');
    ul.textContent = '';
    box.querySelector('.follows-empty').hidden = list.length > 0;
    const news = new Map(fresh(items || []).map((x) => [x.f.s, x.d]));
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    list.sort((a, b) => (news.has(b.s) ? 1 : 0) - (news.has(a.s) ? 1 : 0));
    for (const f of list) {
      const d = news.get(f.s);
      const li = el('li', `follow-row${d ? ' has-new' : ''}`);
      const a = el('a', 'follow-t', d ? d.t : f.t); a.href = `/${box.dataset.lang}/a/${d ? d.slug : f.slug}`; a.lang = d ? box.dataset.lang : f.lang;
      const st = el('span', d ? 'badge dev' : 'muted small', d ? box.dataset.new : box.dataset.none);
      const rm = el('button', 'linkish follow-rm', box.dataset.unfollow); rm.type = 'button';
      rm.setAttribute('aria-label', `${box.dataset.unfollow}: ${f.t}`);
      rm.addEventListener('click', () => {
        write(read().filter((x) => x.s !== f.s));
        toast(box.dataset.removed);
        draw(items);
        const next = ul.querySelector('.follow-rm');
        if (next) next.focus();
      });
      const txt = el('div', 'follow-txt'); txt.append(st, a);
      li.append(txt, rm);
      ul.append(li);
    }
  };

  const apply = (items) => { dot(fresh(items).length > 0); draw(items); };
  const c = cache();
  apply(c ? c.items : []);
  if (!read().length) return; // nothing followed: no request at all
  if (c && Date.now() - c.at < EVERY) return;
  fetch(`/api/developments?lang=${lang}`, { credentials: 'omit' })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j || !Array.isArray(j.items)) return;
      const items = j.items.filter((x) => x && SLUG.test(x.s || '') && SLUG.test(x.slug || '')).map((x) => ({ s: x.s, slug: x.slug, c: String(x.c || ''), t: String(x.t || '').slice(0, 200) }));
      put(CHK, JSON.stringify({ at: Date.now(), lang, items }));
      apply(items);
    })
    .catch(() => {});
})();

// "N new stories since your last visit" on the home page. visit-v1 = { last, prev } (ISO times), only on this device.
// A visit starts when the page opens in a new browser session; reloads in the same session keep the same baseline.
(() => {
  const box = document.querySelector('.since-visit');
  let st = {};
  try { st = JSON.parse(localStorage.getItem('visit-v1') || '{}') || {}; } catch (_) { /* ignore */ }
  let base = st.prev;
  let fresh = false;
  try { fresh = !sessionStorage.getItem('visit-s'); } catch (_) { /* ignore */ }
  if (fresh) {
    base = st.last;
    st = { prev: st.last || null, last: new Date().toISOString() };
    try { localStorage.setItem('visit-v1', JSON.stringify(st)); sessionStorage.setItem('visit-s', '1'); } catch (_) { /* ignore */ }
  }
  if (!box || !base) return;
  const seen = new Set();
  let n = 0, all = 0;
  document.querySelectorAll('.slide[data-c], .card[data-c]').forEach((c) => {
    const link = c.querySelector('a[href*="/a/"]');
    const key = link ? link.getAttribute('href') : c.dataset.c;
    if (seen.has(key)) return;
    seen.add(key); all++;
    if (c.dataset.c > base) {
      n++;
      const meta = c.querySelector('.meta');
      if (meta && !meta.querySelector('.badge.new')) { const b = document.createElement('span'); b.className = 'badge new'; b.textContent = box.dataset.new; meta.prepend(b); }
    }
  });
  if (!n) return;
  const more = n === all && document.querySelector('.pager a[rel="next"], a[rel="next"]');
  box.textContent = (more ? box.dataset.more : box.dataset.one).replace('{n}', n);
  box.hidden = false;
})();
