// Read-aloud with the browser's built-in Web Speech API. Nothing is sent to a server.
(() => {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
  const buttons = document.querySelectorAll('button.tts');
  let active = null;

  const pickVoice = (lang) => {
    const voices = synth.getVoices();
    const base = lang.slice(0, 2).toLowerCase();
    return voices.find((v) => v.lang && v.lang.toLowerCase() === lang.toLowerCase() && v.localService)
      || voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(base))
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

  const reset = (btn) => {
    if (!btn) return;
    btn.classList.remove('playing');
    btn.querySelector('span').textContent = btn.dataset.label;
    btn.setAttribute('aria-label', btn.dataset.label);
    btn.setAttribute('aria-pressed', 'false');
  };

  const stop = () => { synth.cancel(); reset(active); active = null; };

  const play = (btn) => {
    stop();
    const lang = btn.dataset.lang;
    const voice = pickVoice(lang);
    const list = chunks(btn.dataset.tts || '');
    active = btn;
    btn.classList.add('playing');
    btn.querySelector('span').textContent = btn.dataset.stop;
    btn.setAttribute('aria-label', btn.dataset.stop);
    btn.setAttribute('aria-pressed', 'true');
    list.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      if (voice) u.voice = voice;
      u.rate = 1;
      if (i === list.length - 1) u.onend = () => { if (active === btn) { reset(btn); active = null; } };
      u.onerror = () => { if (active === btn) { reset(btn); active = null; } };
      synth.speak(u);
    });
  };

  buttons.forEach((btn) => {
    btn.hidden = false;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (active === btn) stop(); else play(btn);
    });
  });
  synth.getVoices();
  if ('onvoiceschanged' in synth) synth.onvoiceschanged = () => synth.getVoices();
  window.addEventListener('pagehide', () => synth.cancel());
})();
