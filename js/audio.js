/* Efectos de sonido sintetizados con WebAudio (sin archivos). */
(function (root) {
  'use strict';
  let ctx = null, master = null, enabled = true;
  function init() {
    if (ctx) return;
    try {
      ctx = new (root.AudioContext || root.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  function tone(freq, dur, type, vol, slide, delay) {
    if (!enabled || !ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
    g.gain.setValueAtTime(vol || 0.3, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function noise(dur, vol, hp) {
    if (!enabled || !ctx) return;
    const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = hp || 1200;
    s.buffer = buf; g.gain.value = vol || 0.3; s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  const SFX = {
    jump_f: () => tone(260, 0.16, 'triangle', 0.18, 1.8),
    jump_w: () => tone(340, 0.16, 'sine', 0.2, 1.6),
    gem_f: () => { tone(880, 0.1, 'triangle', 0.2); tone(1320, 0.18, 'triangle', 0.18, 1, 0.07); },
    gem_w: () => { tone(990, 0.1, 'sine', 0.22); tone(1480, 0.18, 'sine', 0.18, 1, 0.07); },
    click: () => tone(520, 0.06, 'square', 0.08),
    unclick: () => tone(380, 0.06, 'square', 0.06),
    lever: () => { tone(300, 0.05, 'square', 0.08); tone(600, 0.07, 'square', 0.06, 1, 0.04); },
    portal: () => tone(300, 0.35, 'sine', 0.2, 4),
    die: () => { noise(0.5, 0.35, 900); tone(220, 0.5, 'sawtooth', 0.12, 0.3); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'triangle', 0.2, 1, i * 0.11)),
    menu: () => tone(660, 0.05, 'triangle', 0.1)
  };
  root.Sfx = {
    init, play(name) { const f = SFX[name]; if (f) { init(); if (ctx && ctx.state === 'suspended') ctx.resume(); f(); } },
    set enabled(v) { enabled = v; }, get enabled() { return enabled; }
  };
})(window);
