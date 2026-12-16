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

  const speakFrom = (i) => {
    const my = ++gen;
    synth.cancel();
    idx = i;
    if (idx >= list.length) { finish(); return; }
    const u = new SpeechSynthesisUtterance(list[idx]);
    u.lang = lang;
    if (voice) u.voice = voice;
    u.rate = rate;
    u.onend = () => { if (my === gen && !paused) speakFrom(idx + 1); };
    u.onerror = (e) => { if (my === gen && e.error !== 'interrupted' && e.error !== 'canceled') finish(); };
    setToggle();
    synth.speak(u);
  };

  const finish = () => {
    gen++;
    synth.cancel();
    setBtn(active, false);
    active = null; list = []; idx = 0; paused = false;
    showBar(false);
  };

  const play = (btn) => {
    finish();
    lang = btn.dataset.lang;
    voice = pickVoice(lang);
    list = chunks(btn.dataset.tts || '');
    active = btn;
    paused = false;
    setBtn(btn, true);
    showBar(true);
    speakFrom(0);
  };

  const pause = () => { if (!active || paused) return; paused = true; gen++; synth.cancel(); setToggle(); };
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
  window.addEventListener('pagehide', () => synth.cancel());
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
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}); });
}

// Language switcher: close on Escape (focus back to the button) and on a click outside.
(() => {
  const sw = document.querySelector('.langsw');
  if (!sw) return;
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sw.open) { sw.open = false; sw.querySelector('summary').focus(); } });
  document.addEventListener('click', (e) => { if (sw.open && !sw.contains(e.target)) sw.open = false; });
})();

// Share: the system share sheet and copy-link only appear where the browser supports them.
(() => {
  const box = document.querySelector('.share');
  if (!box) return;
  const status = box.querySelector('.share-status');
  const say = (msg) => { if (!status) return; status.textContent = ''; setTimeout(() => { status.textContent = msg; }, 50); };
  const nat = box.querySelector('.share-native');
  if (nat && navigator.share) {
    nat.hidden = false;
    nat.addEventListener('click', () => { navigator.share({ title: nat.dataset.title, url: nat.dataset.url }).catch(() => {}); });
  }
  const copy = box.querySelector('.share-copy');
  if (copy && navigator.clipboard && window.isSecureContext) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(copy.dataset.url); say(copy.dataset.done); } catch (_) { /* clipboard refused */ }
    });
  }
})();
