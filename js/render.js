/* Chispa y Marea — dibujado en canvas (v3: escenarios por templo, iluminación dinámica, más detalle).
   Todo es procedural (sin imágenes). Lo estático se pinta una vez por nivel; la luz se calcula
   a media resolución para que vaya fluido incluso en celulares. */
(function (root) {
  'use strict';
  const E = root.Engine;
  const T = E.T, COLS = E.COLS, ROWS = E.ROWS, W = E.W, H = E.H;

  const THEMES = {
    forest: { sky: ['#0b140c', '#18301c', '#22402a'], far: '#10201a', mid: '#17301f', stone: '#5c5a38', hi: '#86825a', lo: '#34331d', mortar: '#2a2916',
      trim: '#5f9a2c', trim2: '#a6d65a', dark: 0.46, amb: 'firefly', rune: '#b7d36a', fog: 'rgba(120,170,110,.07)' },
    light: { sky: ['#1c1206', '#3c2810', '#5a3d16'], far: '#2e1f0c', mid: '#3a2810', stone: '#a07a3a', hi: '#d4a860', lo: '#5e4418', mortar: '#4a3410',
      trim: '#e8b84a', trim2: '#fff0b0', dark: 0.34, amb: 'dust', rune: '#ffe08a', fog: 'rgba(255,210,120,.06)' },
    ice: { sky: ['#040a17', '#0d2142', '#173a66'], far: '#0b1c38', mid: '#12294d', stone: '#46699b', hi: '#7ea3d6', lo: '#263d62', mortar: '#1b2d4a',
      trim: '#e6f6ff', trim2: '#ffffff', dark: 0.42, amb: 'snow', rune: '#bfe8ff', fog: 'rgba(170,220,255,.07)' },
    wind: { sky: ['#081716', '#16302f', '#24504b'], far: '#0f2624', mid: '#173634', stone: '#567a74', hi: '#86b0a8', lo: '#2f4a46', mortar: '#22383a',
      trim: '#7fd6b8', trim2: '#d4fff0', dark: 0.38, amb: 'wind', rune: '#a8f0d8', fog: 'rgba(170,240,220,.06)' }
  };
  const LINK = ['#ffd23f', '#b07cff', '#3fe0c0', '#ff7fd0', '#9be15d', '#ff9f43', '#5fb6ff', '#ff5f5f'];
  const LIQ = { L: ['#c8300c', '#ff7a1f', '#ffd27a'], W: ['#0f4fc4', '#2f8cff', '#bfe6ff'], G: ['#2a8f1a', '#5fd334', '#d8ff9a'] };

  const mk = (w, h) => (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  function rngOf(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ------------------------------------------------------------ sprites precalculados
  function radial(r, stops) {
    const cv = mk(r * 2, r * 2), c = cv.getContext('2d'), gr = c.createRadialGradient(r, r, 0, r, r, r);
    for (const [o, col] of stops) gr.addColorStop(o, col);
    c.fillStyle = gr; c.fillRect(0, 0, r * 2, r * 2); return cv;
  }
  const SPR = {
    hole: radial(64, [[0, 'rgba(0,0,0,1)'], [0.45, 'rgba(0,0,0,.75)'], [1, 'rgba(0,0,0,0)']]),
    warm: radial(64, [[0, 'rgba(255,150,60,.55)'], [0.5, 'rgba(255,100,20,.18)'], [1, 'rgba(255,80,0,0)']]),
    cool: radial(64, [[0, 'rgba(90,180,255,.45)'], [0.5, 'rgba(60,140,255,.15)'], [1, 'rgba(40,120,255,0)']]),
    lava: radial(32, [[0, 'rgba(255,120,30,.5)'], [1, 'rgba(255,60,0,0)']]),
    acid: radial(32, [[0, 'rgba(120,255,60,.35)'], [1, 'rgba(80,255,0,0)']]),
    water: radial(32, [[0, 'rgba(80,170,255,.28)'], [1, 'rgba(40,120,255,0)']]),
    red: radial(18, [[0, 'rgba(255,70,70,.7)'], [1, 'rgba(255,40,40,0)']]),
    blue: radial(18, [[0, 'rgba(70,150,255,.7)'], [1, 'rgba(40,120,255,0)']]),
    beam: radial(24, [[0, 'rgba(255,250,210,.8)'], [1, 'rgba(255,240,170,0)']]),
    violet: radial(40, [[0, 'rgba(200,140,255,.5)'], [1, 'rgba(160,90,255,0)']]),
    white: radial(16, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']])
  };

  function linkColors(g) {
    const map = {}; let i = 0;
    const reg = id => { if (!(id in map)) map[id] = LINK[i++ % LINK.length]; return map[id]; };
    for (const b of g.buttons) b.col = b.color || reg(b.id);
    for (const l of g.levers) l.col = l.color || reg(l.id);
    for (const s of g.sensors) s.col = s.color || reg(s.id);
    for (const arr of [g.plats, g.mirrors, g.fans, g.emitters, g.freezes]) for (const a of arr) a.col = a.color || (a.on ? reg(a.on[0]) : '#9aa4ad');
  }

  // ------------------------------------------------------------ escenario de fondo por templo
  function paintScenery(c, theme, th, rnd) {
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, th.sky[0]); sky.addColorStop(0.55, th.sky[1]); sky.addColorStop(1, th.sky[2]);
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    if (theme === 'forest') {
      // rayos de luz entre los árboles
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const x = 80 + rnd() * W, w = 30 + rnd() * 60;
        const gr = c.createLinearGradient(x, 0, x - 220, H); gr.addColorStop(0, 'rgba(190,230,140,.10)'); gr.addColorStop(1, 'rgba(190,230,140,0)');
        c.fillStyle = gr; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w, 0); c.lineTo(x + w - 260, H); c.lineTo(x - 260, H); c.fill();
      }
      c.restore();
      // troncos lejanos y copas
      for (let layer = 0; layer < 2; layer++) {
        c.fillStyle = layer ? th.mid : th.far;
        for (let i = 0; i < 9; i++) {
          const x = rnd() * W, w = 18 + rnd() * 26 + layer * 10;
          c.fillRect(x, 0, w, H);
          c.beginPath(); c.ellipse(x + w / 2, 40 + rnd() * 80, 70 + rnd() * 60, 50 + rnd() * 30, 0, 0, Math.PI * 2); c.fill();
        }
      }
      // lianas
      c.strokeStyle = 'rgba(80,130,50,.35)'; c.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const x = rnd() * W, len = 80 + rnd() * 220;
        c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 20, len * 0.3, x - 20, len * 0.6, x + 6, len); c.stroke();
        c.fillStyle = 'rgba(110,170,60,.4)'; for (let k = 20; k < len; k += 26) { c.beginPath(); c.ellipse(x + Math.sin(k) * 8, k, 6, 3, 0.6, 0, Math.PI * 2); c.fill(); }
      }
    } else if (theme === 'light') {
      // sol y rayos dorados
      const sun = c.createRadialGradient(W * 0.72, 40, 10, W * 0.72, 40, 380);
      sun.addColorStop(0, 'rgba(255,230,150,.35)'); sun.addColorStop(1, 'rgba(255,200,100,0)');
      c.fillStyle = sun; c.fillRect(0, 0, W, H);
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const a = -0.3 + i * 0.16, gr = c.createLinearGradient(W * 0.72, 40, W * 0.72 + Math.sin(a) * 800, 40 + Math.cos(a) * 800);
        gr.addColorStop(0, 'rgba(255,220,140,.12)'); gr.addColorStop(1, 'rgba(255,220,140,0)');
        c.fillStyle = gr; c.beginPath(); c.moveTo(W * 0.72, 40);
        c.lineTo(W * 0.72 + Math.sin(a - 0.04) * 900, 40 + Math.cos(a - 0.04) * 900); c.lineTo(W * 0.72 + Math.sin(a + 0.04) * 900, 40 + Math.cos(a + 0.04) * 900); c.fill();
      }
      c.restore();
      // columnas lejanas
      for (let i = 0; i < 8; i++) {
        const x = 40 + i * 125 + rnd() * 20, w = 46;
        c.fillStyle = th.far; c.fillRect(x, 60, w, H);
        c.fillStyle = th.mid; c.fillRect(x - 8, 50, w + 16, 16); c.fillRect(x - 6, H - 40, w + 12, 40);
        c.fillStyle = 'rgba(255,220,150,.07)'; for (let k = 8; k < w; k += 12) c.fillRect(x + k, 66, 3, H);
      }
    } else if (theme === 'ice') {
      // aurora
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 3; b++) {
        c.beginPath();
        const y0 = 50 + b * 40;
        c.moveTo(0, y0);
        for (let x = 0; x <= W; x += 40) c.lineTo(x, y0 + Math.sin(x * 0.006 + b * 2) * 30 + Math.sin(x * 0.017 + b) * 12);
        c.lineTo(W, y0 + 90); c.lineTo(0, y0 + 90); c.closePath();
        const gr = c.createLinearGradient(0, y0, 0, y0 + 90);
        gr.addColorStop(0, ['rgba(80,255,190,.16)', 'rgba(120,160,255,.14)', 'rgba(200,120,255,.10)'][b]); gr.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = gr; c.fill();
      }
      c.restore();
      // agujas de cristal lejanas
      for (let layer = 0; layer < 2; layer++) {
        c.fillStyle = layer ? th.mid : th.far;
        for (let i = 0; i < 12; i++) {
          const x = rnd() * W, w = 30 + rnd() * 50, h = 150 + rnd() * 300;
          c.beginPath(); c.moveTo(x, H); c.lineTo(x + w * 0.5, H - h); c.lineTo(x + w, H); c.fill();
          c.fillStyle = 'rgba(190,230,255,.06)'; c.beginPath(); c.moveTo(x + w * 0.5, H - h); c.lineTo(x + w * 0.62, H); c.lineTo(x + w * 0.5, H); c.fill();
          c.fillStyle = layer ? th.mid : th.far;
        }
      }
    } else {
      // nubes y rocas flotantes
      for (let i = 0; i < 16; i++) {
        const x = rnd() * W, y = rnd() * H * 0.8, r = 30 + rnd() * 60;
        c.fillStyle = `rgba(200,255,240,${0.03 + rnd() * 0.04})`;
        for (let k = 0; k < 4; k++) { c.beginPath(); c.ellipse(x + k * r * 0.6, y + Math.sin(k) * 8, r, r * 0.45, 0, 0, Math.PI * 2); c.fill(); }
      }
      for (let i = 0; i < 6; i++) {
        const x = rnd() * W, y = 60 + rnd() * 380, w = 50 + rnd() * 70;
        c.fillStyle = th.far; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w * 0.6, y + w * 0.7); c.lineTo(x + w * 0.3, y + w * 0.5); c.fill();
        c.fillStyle = th.mid; c.fillRect(x, y - 4, w, 6);
      }
    }
    // muro del templo (ladrillo tenue) y niebla baja
    c.globalAlpha = 0.13;
    c.strokeStyle = th.lo; c.lineWidth = 1;
    for (let r = 0; r < ROWS * 2; r++) for (let k = -1; k < COLS + 1; k++) c.strokeRect(k * 60 + (r % 2 ? 30 : 0) + 0.5, r * 15 + 0.5, 60, 15);
    c.globalAlpha = 1;
    const fog = c.createLinearGradient(0, H * 0.55, 0, H);
    fog.addColorStop(0, 'rgba(0,0,0,0)'); fog.addColorStop(1, th.fog);
    c.fillStyle = fog; c.fillRect(0, 0, W, H);
    // runas grabadas
    c.globalAlpha = 0.08; c.strokeStyle = th.rune; c.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const x = 80 + rnd() * (W - 160), y = 60 + rnd() * (H - 160), s = 18 + rnd() * 22;
      c.beginPath(); c.arc(x, y, s, 0, Math.PI * 2); c.moveTo(x, y - s); c.lineTo(x, y + s); c.moveTo(x - s * 0.7, y - s * 0.3); c.lineTo(x + s * 0.7, y + s * 0.3); c.stroke();
      c.beginPath(); c.arc(x, y, s * 0.45, 0, Math.PI * 2); c.stroke();
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------ capas estáticas: fondo, piedra y viñeta
  function buildStatic(g, theme) {
    const th = THEMES[theme];
    const bg = mk(W, H), tv = mk(W, H), vg = mk(W, H);
    const rnd = rngOf(g.def.name.length * 7919 + (g.def.temple + 1) * 104729);
    let c = bg.getContext('2d');
    paintScenery(c, theme, th, rnd);
    const isSolid = (cc, rr) => { const ch = E.tileAt(g, cc, rr); return ch === '#' || ch === 'I' || E.isPool(ch); };
    // sombra de contacto (oclusión ambiental) sobre el fondo
    for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) {
      if (isSolid(cc, r)) continue;
      const x = cc * T, y = r * T;
      if (isSolid(cc, r - 1)) { const gr = c.createLinearGradient(0, y, 0, y + 22); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x, y, T, 22); }
      if (isSolid(cc - 1, r)) { const gr = c.createLinearGradient(x, 0, x + 14, 0); gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x, y, 14, T); }
      if (isSolid(cc + 1, r)) { const gr = c.createLinearGradient(x + T, 0, x + T - 14, 0); gr.addColorStop(0, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(x + T - 14, y, 14, T); }
      if (isSolid(cc, r + 1)) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, y + T - 6, T, 6); }
    }
    // bloques de piedra
    c = tv.getContext('2d');
    for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) {
      const ch = E.tileAt(g, cc, r);
      if (!(ch === '#' || ch === 'I' || E.isPool(ch))) continue;
      const x = cc * T, y = r * T;
      if (ch === 'I') { drawIceBlock(c, x, y, rnd, !isSolid(cc, r - 1)); continue; }
      const top = E.isPool(ch) ? y + 16 : y;
      c.fillStyle = th.stone; c.fillRect(x, top, T, y + T - top);
      // textura
      for (let k = 0; k < 7; k++) {
        c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.10)';
        c.fillRect(x + rnd() * 27, top + rnd() * Math.max(1, (y + T - top) - 3), 2 + rnd() * 3, 2 + rnd() * 2);
      }
      // juntas de ladrillo
      c.fillStyle = th.mortar;
      const off = (r % 2) * 15;
      c.fillRect(x, y + 14, T, 2);
      if (!E.isPool(ch)) c.fillRect(x + (off ? 0 : 15), y, 2, 14);
      c.fillRect(x + (off ? 15 : 0), y + 16, 2, 14);
      // biselado
      c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x, top, T, 2);
      c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x, y + T - 2, T, 2);
      const openUp = !isSolid(cc, r - 1) && !E.isPool(ch), openDown = !isSolid(cc, r + 1);
      const openL = !isSolid(cc - 1, r), openR = !isSolid(cc + 1, r);
      if (openUp) { c.fillStyle = th.hi; c.fillRect(x, y, T, 4); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(x, y, T, 1); }
      if (openDown) { c.fillStyle = th.lo; c.fillRect(x, y + T - 5, T, 5); }
      if (openL) { c.fillStyle = 'rgba(255,255,255,.07)'; c.fillRect(x, top, 3, y + T - top); }
      if (openR) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + T - 3, top, 3, y + T - top); }
      // adornos por templo
      if (openUp) decorTop(c, theme, th, x, y, rnd);
      if (openDown) decorBottom(c, theme, th, x, y, rnd);
    }
    // capa base = fondo + piedra (un solo dibujo por cuadro)
    const base = bg.getContext('2d'); base.drawImage(tv, 0, 0);
    // máscara de celdas vacías: las compuertas se dibujan solo ahí (se esconden dentro de los muros)
    const empty = new Path2D();
    for (let r = 0; r < ROWS; r++) {
      let run = -1;
      for (let cc = 0; cc <= COLS; cc++) {
        const solid = cc === COLS || isSolid(cc, r);
        if (!solid && run < 0) run = cc;
        if (solid && run >= 0) { empty.rect(run * T, r * T, (cc - run) * T, T); run = -1; }
      }
    }
    // viñeta
    c = vg.getContext('2d');
    const vgr = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    vgr.addColorStop(0, 'rgba(0,0,0,0)'); vgr.addColorStop(1, 'rgba(0,0,0,.55)');
    c.fillStyle = vgr; c.fillRect(0, 0, W, H);
    return { base: bg, vignette: vg, empty };
  }
  function drawIceBlock(c, x, y, rnd, openUp) {
    const gr = c.createLinearGradient(x, y, x + T, y + T); gr.addColorStop(0, '#d6f2ff'); gr.addColorStop(1, '#8cc8ec');
    c.fillStyle = gr; c.fillRect(x, y, T, T);
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x + 4 + rnd() * 6, y + 26); c.lineTo(x + 12 + rnd() * 6, y + 8); c.moveTo(x + 18, y + 27); c.lineTo(x + 26, y + 15); c.stroke();
    c.fillStyle = 'rgba(80,150,200,.25)'; c.fillRect(x, y + T - 3, T, 3);
    if (openUp) { c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(x, y, T, 3); }
  }
  function decorTop(c, theme, th, x, y, rnd) {
    if (theme === 'forest') {
      c.fillStyle = th.trim; c.fillRect(x, y - 1, T, 4);
      for (let k = 0; k < 4; k++) {   // matas de hierba
        const bx = x + rnd() * T;
        c.strokeStyle = rnd() < 0.5 ? th.trim : th.trim2; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(bx, y + 1); c.lineTo(bx - 2, y - 4 - rnd() * 4); c.moveTo(bx + 1, y + 1); c.lineTo(bx + 3, y - 3 - rnd() * 5); c.stroke();
      }
      if (rnd() < 0.18) { c.fillStyle = ['#ff8fd0', '#ffe27a', '#a8d8ff'][Math.floor(rnd() * 3)]; c.beginPath(); c.arc(x + rnd() * T, y - 4, 2, 0, Math.PI * 2); c.fill(); }
    } else if (theme === 'light') {
      c.fillStyle = th.trim; c.fillRect(x, y, T, 3);
      c.fillStyle = th.trim2; c.globalAlpha = 0.5; c.fillRect(x, y, T, 1); c.globalAlpha = 1;
      c.fillStyle = 'rgba(120,80,10,.5)'; c.fillRect(x + 13, y + 5, 4, 4);
    } else if (theme === 'ice') {
      c.fillStyle = '#f2fbff';
      c.beginPath(); c.moveTo(x, y + 3);
      for (let k = 0; k <= T; k += 6) c.lineTo(x + k, y - 2 - rnd() * 3);
      c.lineTo(x + T, y + 3); c.fill();
    } else {
      c.fillStyle = th.trim; c.fillRect(x, y, T, 3);
      if (rnd() < 0.4) { c.strokeStyle = th.trim2; c.lineWidth = 1.2; c.beginPath(); const bx = x + rnd() * T; c.moveTo(bx, y); c.quadraticCurveTo(bx + 6, y - 8, bx + 10, y - 3); c.stroke(); }
    }
  }
  function decorBottom(c, theme, th, x, y, rnd) {
    if (theme === 'ice') {
      c.fillStyle = 'rgba(220,245,255,.85)';
      for (let k = 0; k < 3; k++) { if (rnd() < 0.45) continue; const ix = x + 4 + k * 9 + rnd() * 3, len = 5 + rnd() * 10; c.beginPath(); c.moveTo(ix - 3, y + T); c.lineTo(ix + 3, y + T); c.lineTo(ix, y + T + len); c.fill(); }
    } else if (theme === 'forest' && rnd() < 0.35) {
      c.strokeStyle = 'rgba(95,154,44,.8)'; c.lineWidth = 2; const ix = x + 5 + rnd() * 20, len = 8 + rnd() * 22;
      c.beginPath(); c.moveTo(ix, y + T); c.quadraticCurveTo(ix + 4, y + T + len / 2, ix - 1, y + T + len); c.stroke();
    }
  }

  // ------------------------------------------------------------ personajes (diseños originales)
  let bodyF = null, bodyW = null, poolGrad = {}, platGrad = {}, doorGrad = {};
  function shadow(c, p) {
    c.fillStyle = 'rgba(0,0,0,.28)';
    c.beginPath(); c.ellipse(p.x + p.w / 2, p.y + p.h - 1, 12, 3.2, 0, 0, Math.PI * 2); c.fill();
  }
  function blinkOf(t, seed) { const k = (t + seed) % 200; return k < 6 ? 0.15 : 1; }
  function drawChispa(c, p, t) {
    const x = p.x + p.w / 2, y = p.y + p.h;
    const run = p.onGround ? Math.min(1, Math.abs(p.vx) / 3) : 0;
    const sq = p.onGround ? 1 + Math.sin(p.anim * 2) * 0.05 * run : (p.vy < 0 ? 0.9 : 1.07);
    const lean = Math.max(-0.12, Math.min(0.12, p.vx * 0.03));
    if (p.onGround) shadow(c, p);
    c.save(); c.translate(x, y); c.rotate(lean); c.scale(1 / sq, sq);
    // pies
    c.fillStyle = '#1e0c07';
    const st = Math.sin(p.anim * 2) * 3 * run;
    c.beginPath(); c.ellipse(-6 + st, -1, 5, 2.6, 0, 0, Math.PI * 2); c.ellipse(6 - st, -1, 5, 2.6, 0, 0, Math.PI * 2); c.fill();
    // cuerpo de brasa facetado
    c.beginPath();
    c.moveTo(-8, -35); c.lineTo(8, -35); c.lineTo(13.5, -28); c.lineTo(13.5, -7); c.lineTo(8, -1.5); c.lineTo(-8, -1.5); c.lineTo(-13.5, -7); c.lineTo(-13.5, -28); c.closePath();
    if (!bodyF) { bodyF = c.createLinearGradient(-10, -35, 10, 0); bodyF.addColorStop(0, '#6a3220'); bodyF.addColorStop(0.5, '#43190f'); bodyF.addColorStop(1, '#250d08'); }
    c.fillStyle = bodyF; c.fill();
    c.lineWidth = 2; c.strokeStyle = '#140604'; c.stroke();
    // facetas
    c.fillStyle = 'rgba(255,190,140,.10)'; c.beginPath(); c.moveTo(-8, -35); c.lineTo(8, -35); c.lineTo(3, -29); c.lineTo(-10, -29); c.fill();
    c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.moveTo(13.5, -28); c.lineTo(13.5, -7); c.lineTo(9, -10); c.lineTo(9, -26); c.fill();
    // grietas de magma que laten
    const fl = 0.7 + Math.sin(t * 0.21 + p.x * 0.05) * 0.2 + Math.sin(t * 0.53) * 0.1;
    c.lineCap = 'round';
    c.strokeStyle = `rgba(255,120,20,${0.5 * fl})`; c.lineWidth = 4.5;
    const cracks = () => { c.beginPath(); c.moveTo(-11, -5); c.lineTo(-6, -11); c.lineTo(-8, -17); c.moveTo(10, -6); c.lineTo(6, -12); c.lineTo(10, -19); c.lineTo(7, -26); c.moveTo(-3, -2); c.lineTo(1, -7); c.lineTo(-1, -10); c.stroke(); };
    cracks();
    c.strokeStyle = `rgba(255,${190 + 50 * fl | 0},90,${fl})`; c.lineWidth = 1.8; cracks();
    // cara
    const fx = p.face * 2.6, bl = blinkOf(t, 0);
    c.fillStyle = '#fff2c8';
    c.beginPath(); c.ellipse(-4.6 + fx, -23, 3.8, 4.6 * bl, 0, 0, Math.PI * 2); c.ellipse(4.6 + fx, -23, 3.8, 4.6 * bl, 0, 0, Math.PI * 2); c.fill();
    if (bl > 0.5) {
      c.fillStyle = '#2a0d05';
      c.beginPath(); c.arc(-4.4 + fx * 1.45, -22.4, 2, 0, Math.PI * 2); c.arc(4.8 + fx * 1.45, -22.4, 2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.fillRect(-4 + fx * 1.45, -24, 1.2, 1.2); c.fillRect(5.2 + fx * 1.45, -24, 1.2, 1.2);
    }
    c.strokeStyle = '#ff9a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-8 + fx, -29.5); c.lineTo(-2 + fx, -28.5); c.moveTo(8 + fx, -29.5); c.lineTo(2 + fx, -28.5); c.stroke();
    c.strokeStyle = '#ffb347'; c.lineWidth = 1.7; c.beginPath(); c.arc(fx, -16, 3.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
  }
  function drawMarea(c, p, t) {
    const x = p.x + p.w / 2, y = p.y + p.h;
    const mv = Math.min(1, Math.abs(p.vx) / 3);
    const wob = Math.sin(t * 0.18 + p.x * 0.03) * (1.2 + mv * 1.5);
    const sq = p.onGround ? 1 + Math.sin(t * 0.12) * 0.02 : (p.vy < 0 ? 0.88 : 1.08);
    const lean = Math.max(-0.14, Math.min(0.14, p.vx * 0.035));
    if (p.onGround) shadow(c, p);
    c.save(); c.translate(x, y); c.rotate(lean); c.scale(1 / sq, sq);
    // cuerpo de gelatina con cresta de ola
    c.beginPath();
    c.moveTo(-12.5, 0);
    c.bezierCurveTo(-15.5, -12, -13.5 - wob, -27, -6, -32);
    c.bezierCurveTo(-2, -35, 1, -31, 4, -34.5);
    c.bezierCurveTo(7.5, -38 - wob * 0.6, 13, -33, 10.5, -29);
    c.bezierCurveTo(14.5 + wob, -22, 15.5, -10, 12.5, 0);
    c.closePath();
    if (!bodyW) { bodyW = c.createLinearGradient(-12, -34, 12, 0); bodyW.addColorStop(0, 'rgba(160,230,255,.96)'); bodyW.addColorStop(0.55, 'rgba(60,150,245,.95)'); bodyW.addColorStop(1, 'rgba(20,90,210,.96)'); }
    c.fillStyle = bodyW; c.fill();
    c.lineWidth = 2; c.strokeStyle = '#0a347a'; c.stroke();
    // reflejos y espuma
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-7.5, -23, 2.2, 5.5, 0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(-6, -29, 1.4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(220,245,255,.7)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(2, -33.5); c.quadraticCurveTo(6, -37 - wob * 0.6, 9.5, -31); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 4; i++) { const by = -3 - ((t * 0.45 + i * 8) % 26); c.beginPath(); c.arc(-4 + i * 3.3 + Math.sin(t * 0.1 + i) * 1.2, by, 1 + (i % 2) * 0.5, 0, Math.PI * 2); c.fill(); }
    // cara
    const fx = p.face * 2.6, bl = blinkOf(t, 97);
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(-4 + fx, -19.5, 3.8, 4.4 * bl, 0, 0, Math.PI * 2); c.ellipse(5 + fx, -19.5, 3.8, 4.4 * bl, 0, 0, Math.PI * 2); c.fill();
    if (bl > 0.5) {
      c.fillStyle = '#062a5e';
      c.beginPath(); c.arc(-3.8 + fx * 1.45, -19, 2, 0, Math.PI * 2); c.arc(5.2 + fx * 1.45, -19, 2, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.fillRect(-3.4 + fx * 1.45, -20.6, 1.2, 1.2); c.fillRect(5.6 + fx * 1.45, -20.6, 1.2, 1.2);
    }
    c.fillStyle = 'rgba(255,140,170,.35)'; c.beginPath(); c.ellipse(-8 + fx, -14.5, 2.4, 1.4, 0, 0, Math.PI * 2); c.ellipse(9 + fx, -14.5, 2.4, 1.4, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#062a5e'; c.lineWidth = 1.5; c.beginPath(); c.arc(fx + 0.5, -12.5, 2.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
  }

  // ------------------------------------------------------------ líquidos
  function drawPool(c, g, cc, r, ch, t) {
    const x = cc * T, y = r * T;
    if (E.frozenAt(g, cc, r)) {
      c.fillStyle = '#c4ecff'; c.fillRect(x, y + 6, T, 10);
      c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(x, y + 6, T, 2);
      c.strokeStyle = 'rgba(90,160,220,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 6, y + 15); c.lineTo(x + 12, y + 8); c.moveTo(x + 20, y + 15); c.lineTo(x + 25, y + 9); c.stroke();
      return;
    }
    const [a, b, hi] = LIQ[ch];
    const key = ch + r;
    let grd = poolGrad[key];
    if (!grd) { grd = poolGrad[key] = c.createLinearGradient(0, y + 4, 0, y + 17); grd.addColorStop(0, b); grd.addColorStop(1, a); }
    const sp = ch === 'L' ? 0.07 : 0.12;
    c.fillStyle = grd;
    c.beginPath(); c.moveTo(x, y + 17);
    for (let k = 0; k <= T; k += 5) c.lineTo(x + k, y + 6 + Math.sin((x + k) * 0.18 + t * sp) * 1.8 + Math.sin((x + k) * 0.07 - t * sp * 0.6) * 0.8);
    c.lineTo(x + T, y + 17); c.closePath(); c.fill();
    // línea de brillo
    c.strokeStyle = hi; c.globalAlpha = 0.55; c.lineWidth = 1.2;
    c.beginPath();
    for (let k = 0; k <= T; k += 5) { const yy = y + 6 + Math.sin((x + k) * 0.18 + t * sp) * 1.8 + Math.sin((x + k) * 0.07 - t * sp * 0.6) * 0.8; k ? c.lineTo(x + k, yy) : c.moveTo(x + k, yy); }
    c.stroke(); c.globalAlpha = 1;
    // burbujas / destellos
    const ph = (t + cc * 37) % 90;
    if (ch === 'L' || ch === 'G') {
      if (ph < 40) { c.fillStyle = hi; c.globalAlpha = 0.7 * (1 - ph / 40); c.beginPath(); c.arc(x + 8 + (cc * 13 % 14), y + 14 - ph * 0.2, 1.5 + ph * 0.06, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
      if (ch === 'L' && Math.random() < 0.025) spark(x + Math.random() * T, y + 6, '#ffb347');
      if (ch === 'G' && Math.random() < 0.015) spark(x + Math.random() * T, y + 6, '#b6ff6a');
    } else if (ph < 8) { c.fillStyle = '#fff'; c.globalAlpha = 0.9 - ph / 9; c.fillRect(x + 6 + (cc * 11 % 18), y + 7, 3, 1); c.globalAlpha = 1; }
  }

  function drawPoolRun(c, c1, c2, r, ch, t) {
    const x0 = c1 * T, x1 = (c2 + 1) * T, y = r * T;
    const [a, b, hi] = LIQ[ch];
    const key = ch + r;
    let grd = poolGrad[key];
    if (!grd) { grd = poolGrad[key] = c.createLinearGradient(0, y + 4, 0, y + 17); grd.addColorStop(0, b); grd.addColorStop(1, a); }
    const sp = ch === 'L' ? 0.07 : 0.12;
    const wy = xx => y + 6 + Math.sin(xx * 0.18 + t * sp) * 1.8 + Math.sin(xx * 0.07 - t * sp * 0.6) * 0.8;
    c.fillStyle = grd;
    c.beginPath(); c.moveTo(x0, y + 17);
    for (let xx = x0; xx <= x1; xx += 6) c.lineTo(xx, wy(xx));
    c.lineTo(x1, wy(x1)); c.lineTo(x1, y + 17); c.closePath(); c.fill();
    c.strokeStyle = hi; c.globalAlpha = 0.55; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x0, wy(x0));
    for (let xx = x0 + 6; xx <= x1; xx += 6) c.lineTo(xx, wy(xx));
    c.stroke(); c.globalAlpha = 1;
    for (let cc = c1; cc <= c2; cc++) {
      const x = cc * T, ph = (t + cc * 37) % 90;
      if (ch === 'L' || ch === 'G') {
        if (ph < 40) { c.fillStyle = hi; c.globalAlpha = 0.7 * (1 - ph / 40); c.beginPath(); c.arc(x + 8 + (cc * 13 % 14), y + 14 - ph * 0.2, 1.5 + ph * 0.06, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
        if (ch === 'L' && Math.random() < 0.025) spark(x + Math.random() * T, y + 6, '#ffb347');
        if (ch === 'G' && Math.random() < 0.015) spark(x + Math.random() * T, y + 6, '#b6ff6a');
      } else if (ph < 8) { c.fillStyle = '#fff'; c.globalAlpha = 0.9 - ph / 9; c.fillRect(x + 6 + (cc * 11 % 18), y + 7, 3, 1); c.globalAlpha = 1; }
    }
  }

  // ------------------------------------------------------------ objetos
  function drawGem(c, gm, t) {
    if (gm.got) return;
    const bob = Math.sin(t * 0.08 + gm.x) * 2.2;
    const spin = Math.cos(t * 0.05 + gm.x * 0.1);
    const col = gm.kind === 'f' ? ['#ff3048', '#ffb0a8', '#8a0a1c', '#ff7a7a'] : ['#2a86ff', '#c4ecff', '#0a3a8a', '#7ab8ff'];
    c.save(); c.translate(gm.x, gm.y + bob);
    c.drawImage(gm.kind === 'f' ? SPR.red : SPR.blue, -18, -18, 36, 36);
    c.scale(0.55 + Math.abs(spin) * 0.45, 1);
    c.beginPath(); c.moveTo(0, -10); c.lineTo(8, -3); c.lineTo(0, 10); c.lineTo(-8, -3); c.closePath();
    c.fillStyle = col[0]; c.fill();
    c.fillStyle = col[3]; c.beginPath(); c.moveTo(-8, -3); c.lineTo(0, -10); c.lineTo(0, -3); c.fill();
    c.fillStyle = col[1]; c.globalAlpha = 0.75; c.beginPath(); c.moveTo(0, -10); c.lineTo(spin > 0 ? 4 : -4, -3); c.lineTo(0, 10); c.lineTo(spin > 0 ? 1 : -1, -3); c.closePath(); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = col[2]; c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, -10); c.lineTo(8, -3); c.lineTo(0, 10); c.lineTo(-8, -3); c.closePath(); c.moveTo(-8, -3); c.lineTo(8, -3); c.stroke();
    c.restore();
    if ((t + gm.x) % 110 < 14) {
      const k = ((t + gm.x) % 110) / 14, s = Math.sin(k * Math.PI) * 6;
      c.fillStyle = '#fff'; c.fillRect(gm.x + 5 - 0.6, gm.y + bob - 9 - s, 1.2, s * 2); c.fillRect(gm.x + 5 - s, gm.y + bob - 9 - 0.6, s * 2, 1.2);
    }
  }

  function drawDoor(c, d, id, th, t, near) {
    const x = d.x, y = d.y;
    const col = id === 'f' ? '#ff6a2a' : '#3aa0ff', light = id === 'f' ? 'rgba(255,140,60,' : 'rgba(90,170,255,';
    // marco con arco
    c.fillStyle = th.lo; c.beginPath(); c.moveTo(x - 2, y + 2 * T); c.lineTo(x - 2, y + 4); c.quadraticCurveTo(x + T / 2, y - 12, x + T + 2, y + 4); c.lineTo(x + T + 2, y + 2 * T); c.fill();
    c.fillStyle = th.hi; c.beginPath(); c.moveTo(x - 2, y + 4); c.quadraticCurveTo(x + T / 2, y - 12, x + T + 2, y + 4); c.lineTo(x + T - 1, y + 6); c.quadraticCurveTo(x + T / 2, y - 7, x + 1, y + 6); c.fill();
    // interior y luz
    const open = d.open;
    c.fillStyle = '#060504'; c.fillRect(x + 4, y + 6, T - 8, 2 * T - 6);
    const ok = id + (Math.round(open * 10)) + ',' + y;
    let glow = doorGrad[ok];
    if (!glow) { const o = Math.round(open * 10) / 10; glow = doorGrad[ok] = c.createLinearGradient(0, y + 6, 0, y + 2 * T); glow.addColorStop(0, light + (0.15 + o * 0.6) + ')'); glow.addColorStop(1, light + (0.05 + o * 0.3) + ')'); }
    c.fillStyle = glow; c.fillRect(x + 4, y + 6, T - 8, 2 * T - 6);
    // hojas de piedra que suben
    const lh = (2 * T - 6) * (1 - open * 0.9);
    c.fillStyle = id === 'f' ? '#5e2410' : '#10336a'; c.fillRect(x + 4, y + 6, T - 8, lh);
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let k = y + 12; k < y + 6 + lh; k += 9) c.fillRect(x + 5, k, T - 10, 1);
    // runa del elemento
    c.save(); c.translate(x + T / 2, y + 22);
    const pulse = 0.6 + Math.sin(t * 0.08) * 0.2 + (near ? 0.4 : 0);
    c.globalAlpha = Math.min(1, pulse);
    c.drawImage(id === 'f' ? SPR.warm : SPR.cool, -22, -22, 44, 44);
    c.globalAlpha = 1; c.fillStyle = col;
    if (id === 'f') { c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(8, 0, 4, 8); c.lineTo(-4, 8); c.quadraticCurveTo(-8, 0, 0, -9); c.fill(); c.fillStyle = '#ffd27a'; c.beginPath(); c.moveTo(0, -2); c.quadraticCurveTo(3, 3, 1.5, 7); c.lineTo(-1.5, 7); c.quadraticCurveTo(-3, 3, 0, -2); c.fill(); }
    else { c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(8, 2, 0, 8); c.quadraticCurveTo(-8, 2, 0, -9); c.fill(); c.fillStyle = '#c4ecff'; c.beginPath(); c.ellipse(-2, 1, 1.5, 3, 0.3, 0, Math.PI * 2); c.fill(); }
    c.restore();
  }

  function drawPlat(c, p, th, t) {
    const col = p.col;
    let gr = platGrad[p.h];
    if (!gr) { gr = platGrad[p.h] = c.createLinearGradient(0, 0, 0, p.h); gr.addColorStop(0, '#5a616b'); gr.addColorStop(1, '#2c3138'); }
    c.save(); c.translate(p.x, p.y); c.fillStyle = gr; c.fillRect(0, 0, p.w, p.h); c.restore();
    const pulse = p.act ? 0.75 + Math.sin(t * 0.2) * 0.25 : 0.55;
    c.globalAlpha = pulse; c.fillStyle = col;
    if (p.h > p.w) c.fillRect(p.x + p.w / 2 - 3, p.y + 4, 6, p.h - 8);
    else c.fillRect(p.x + 4, p.y + 3, p.w - 8, 4);
    c.globalAlpha = 1;
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(p.x, p.y, p.w, 2);
    c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 2; c.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
    c.fillStyle = '#c7ccd3';   // remaches
    const rv = (xx, yy) => { c.beginPath(); c.arc(xx, yy, 1.6, 0, Math.PI * 2); c.fill(); };
    if (p.h > p.w) for (let yy = p.y + 8; yy < p.y + p.h - 4; yy += 22) { rv(p.x + 5, yy); rv(p.x + p.w - 5, yy); }
    else for (let xx = p.x + 8; xx < p.x + p.w - 4; xx += 22) rv(xx, p.y + p.h - 7);
  }

  function drawBox(c, b) {
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(b.x + 2, b.y + b.h - 2, b.w, 3);
    c.fillStyle = '#9a7442'; c.fillRect(b.x, b.y, b.w, b.h);
    c.fillStyle = '#b48a52'; for (let k = 0; k < 3; k++) c.fillRect(b.x + 3, b.y + 3 + k * 8, b.w - 6, 6);
    c.strokeStyle = '#4e3a1e'; c.lineWidth = 2; c.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    c.strokeStyle = '#6e5230'; c.lineWidth = 3; c.beginPath(); c.moveTo(b.x + 4, b.y + b.h - 4); c.lineTo(b.x + b.w - 4, b.y + 4); c.stroke();
    c.fillStyle = '#3a2a14'; for (const [dx, dy] of [[4, 4], [b.w - 4, 4], [4, b.h - 4], [b.w - 4, b.h - 4]]) { c.beginPath(); c.arc(b.x + dx, b.y + dy, 1.4, 0, Math.PI * 2); c.fill(); }
  }
  function drawButton(c, b) {
    const d = b.depth, by = b.r * T + T;
    c.fillStyle = '#2a2d33'; c.beginPath(); c.ellipse(b.x + b.w / 2, by - 2, b.w / 2 + 2, 4, 0, Math.PI, 0); c.fill(); c.fillRect(b.x - 2, by - 3, b.w + 4, 3);
    const hgt = 7 * (1 - d * 0.75);
    c.fillStyle = b.col; c.beginPath(); c.ellipse(b.x + b.w / 2, by - 3, b.w / 2 - 3, hgt, 0, Math.PI, 0); c.fill();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(b.x + b.w / 2 - 3, by - 3 - hgt * 0.6, 4, 1.6, 0, 0, Math.PI * 2); c.fill();
  }
  function drawLever(c, l) {
    const bx = l.c * T + 15, by = l.r * T + T;
    c.save(); c.translate(bx, by - 5); c.rotate(l.ang * 0.65);
    c.strokeStyle = '#3a3d44'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -21); c.stroke();
    c.strokeStyle = '#c9c3b2'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -21); c.stroke();
    c.fillStyle = l.col; c.beginPath(); c.arc(0, -23, 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(-1.6, -24.6, 1.6, 0, Math.PI * 2); c.fill();
    c.restore();
    c.fillStyle = '#34373e'; c.beginPath(); c.ellipse(bx, by - 2, 12, 6, 0, Math.PI, 0); c.fill();
    c.fillStyle = l.col; c.fillRect(bx - 12, by - 3, 24, 3);
  }
  function drawSensor(c, s, t) {
    const x = s.c * T + 15, y = s.r * T + 15;
    c.save(); c.translate(x, y);
    c.fillStyle = '#23262e'; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill();
    c.strokeStyle = s.col; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 11, 0, Math.PI * 2); c.stroke();
    if (s.hit) { c.drawImage(SPR.beam, -24, -24, 48, 48); c.rotate(t * 0.05); }
    c.fillStyle = s.hit ? '#fffbe0' : '#59606c';
    c.beginPath(); c.moveTo(0, -7); c.lineTo(5.5, 0); c.lineTo(0, 7); c.lineTo(-5.5, 0); c.closePath(); c.fill();
    c.restore();
  }
  function drawEmitter(c, e, t) {
    const x = e.c * T + 15, y = e.r * T + 15;
    const ang = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2 }[e.dir];
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = '#3b3f48'; c.fillRect(-15, -12, 22, 24);
    c.fillStyle = '#b08a3a'; c.fillRect(-15, -12, 22, 3); c.fillRect(-15, 9, 22, 3);
    c.fillStyle = e.col; c.fillRect(-15, -9, 4, 18);
    c.fillStyle = '#c9ccd3'; c.beginPath(); c.moveTo(7, -10); c.lineTo(15, -6); c.lineTo(15, 6); c.lineTo(7, 10); c.closePath(); c.fill();
    if (e.act) c.drawImage(SPR.beam, -2, -14, 28, 28);
    c.fillStyle = e.act ? '#fff8d0' : '#666'; c.beginPath(); c.arc(11, 0, 4, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawMirror(c, m) {
    const x = m.c * T + 15, y = m.r * T + 15;
    const target = m.orient === '/' ? -Math.PI / 4 : Math.PI / 4;
    m.rot = (m.rot === undefined ? target : m.rot) + (target - (m.rot || 0)) * 0.25;
    c.save(); c.translate(x, y);
    c.fillStyle = '#23262e'; c.beginPath(); c.arc(0, 0, 14, 0, Math.PI * 2); c.fill();
    c.strokeStyle = m.col; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 13.5, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#b08a3a'; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.arc(Math.cos(a) * 13.5, Math.sin(a) * 13.5, 1.8, 0, Math.PI * 2); c.fill(); }
    c.rotate(m.rot);
    const gr = c.createLinearGradient(-14, -3, 14, 3); gr.addColorStop(0, '#9fb8c8'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#a9c4d6');
    c.fillStyle = gr; c.fillRect(-14, -2.5, 28, 5);
    c.fillStyle = '#56636f'; c.fillRect(-14, 2.5, 28, 2);
    c.restore();
  }
  function drawFan(c, f, t) {
    const x = f.c * T, y = f.r * T + T - 9, w = f.wt * T;
    c.fillStyle = '#2b3036'; c.fillRect(x, y, w, 9);
    c.fillStyle = f.col; c.fillRect(x, y + 7, w, 2);
    c.fillStyle = '#4a525c'; for (let k = x + 3; k < x + w - 2; k += 6) c.fillRect(k, y + 1, 3, 5);
    const sp = f.act ? t * 0.6 : 0;
    c.strokeStyle = f.act ? '#d8e2ea' : '#8a949e'; c.lineWidth = 2;
    for (let k = 0; k < f.wt; k++) {
      const cx = x + k * T + 15;
      c.beginPath();
      for (let i = 0; i < 4; i++) { const a = sp + i * Math.PI / 2; c.moveTo(cx, y + 3); c.lineTo(cx + Math.cos(a) * 12, y + 3 + Math.sin(a) * 2.5); }
      c.stroke();
    }
    if (f.act) {
      c.lineCap = 'round';
      for (let i = 0; i < f.wt * 5; i++) {
        const lx = f.area.x + ((i * 37) % f.area.w) + 4;
        const prog = ((t * 5 + i * 53) % f.area.h);
        const ly = f.area.y + f.area.h - prog;
        c.strokeStyle = `rgba(220,255,245,${0.28 * (1 - prog / f.area.h) + 0.05})`; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(lx + Math.sin(ly * 0.05) * 3, ly); c.lineTo(lx + Math.sin((ly - 18) * 0.05) * 3, ly - 18); c.stroke();
      }
    }
  }
  function drawPortal(c, p, t) {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    c.save(); c.translate(cx, cy);
    c.globalAlpha = 0.5; c.fillStyle = p.color; c.beginPath(); c.ellipse(0, 0, 11, 27, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#0a0612'; c.globalAlpha = 0.55; c.beginPath(); c.ellipse(0, 0, 7, 21, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = p.color; c.lineWidth = 4; c.beginPath(); c.ellipse(0, 0, 12.5, 29, 0, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { const a = t * 0.07 + i * 2.1; c.beginPath(); c.ellipse(0, 0, 8, 22, 0, a, a + 1.1); c.stroke(); }
    c.fillStyle = '#fff';
    for (let i = 0; i < 6; i++) { const a = t * 0.05 + i * 1.05; c.globalAlpha = 0.6; c.fillRect(Math.cos(a) * 14 - 1, Math.sin(a) * 31 - 1, 2, 2); }
    c.globalAlpha = 1;
    c.restore();
  }
  function drawBeams(c, g, t) {
    for (const bm of g.beams) {
      const path = () => { c.beginPath(); bm.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); };
      c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
      c.globalCompositeOperation = 'lighter';
      c.strokeStyle = 'rgba(255,230,150,.18)'; c.lineWidth = 14 + Math.sin(t * 0.25) * 3; path(); c.stroke();
      c.strokeStyle = 'rgba(255,245,200,.45)'; c.lineWidth = 6; path(); c.stroke();
      c.globalCompositeOperation = 'source-over';
      c.strokeStyle = '#fffdf0'; c.lineWidth = 2.2; path(); c.stroke();
      const [ex, ey] = bm.pts[bm.pts.length - 1];
      c.drawImage(SPR.beam, ex - 14, ey - 14, 28, 28);
      c.restore();
    }
  }

  // ------------------------------------------------------------ iluminación dinámica (media resolución)
  const LW = W / 2, LH = H / 2;
  const lightCv = mk(LW, LH), lc = lightCv.getContext('2d');
  function hole(x, y, r, a) { lc.globalAlpha = a; lc.drawImage(SPR.hole, x / 2 - r / 2, y / 2 - r / 2, r, r); }
  function drawLighting(c, g, th, t) {
    lc.globalCompositeOperation = 'source-over'; lc.globalAlpha = 1;
    lc.clearRect(0, 0, LW, LH);
    lc.fillStyle = `rgba(4,3,10,${th.dark})`; lc.fillRect(0, 0, LW, LH);
    lc.drawImage(cache.layers.vignette, 0, 0, LW, LH);
    lc.globalCompositeOperation = 'destination-out';
    const flick = 1 + Math.sin(t * 0.3) * 0.04;
    for (const p of g.players) if (p.alive) hole(p.x + p.w / 2, p.y + p.h / 2, (p.id === 'f' ? 230 : 190) * flick, 1);
    for (const [cc, r, ch] of cache.pools) if (!E.frozenAt(g, cc, r)) hole(cc * T + 15, r * T + 8, ch === 'L' ? 110 : 70, ch === 'L' ? 0.9 : 0.45);
    for (const gm of g.gems) if (!gm.got) hole(gm.x, gm.y, 60, 0.5);
    for (const pt of g.portals) hole(pt.x + pt.w / 2, pt.y + pt.h / 2, 130, 0.8);
    for (const id of ['f', 'w']) { const d = g.doors[id]; if (d) hole(d.x + 15, d.y + 30, 90 + d.open * 80, 0.6); }
    for (const e of g.emitters) if (e.act) hole(e.c * T + 15, e.r * T + 15, 90, 0.8);
    lc.globalAlpha = 0.9; lc.lineCap = 'round'; lc.lineJoin = 'round'; lc.lineWidth = 22;
    for (const bm of g.beams) { lc.beginPath(); bm.pts.forEach(([x, y], i) => i ? lc.lineTo(x / 2, y / 2) : lc.moveTo(x / 2, y / 2)); lc.stroke(); }
    lc.globalCompositeOperation = 'source-over'; lc.globalAlpha = 1;
    c.drawImage(lightCv, 0, 0, W, H);
    // brillos de color (suma de luz)
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const p of g.players) if (p.alive) { const s = p.id === 'f' ? 150 : 120; c.globalAlpha = p.id === 'f' ? 0.55 * flick : 0.45; c.drawImage(p.id === 'f' ? SPR.warm : SPR.cool, p.x + p.w / 2 - s / 2, p.y + p.h / 2 - s / 2, s, s); }
    c.globalAlpha = 1;
    for (const [cc, r, ch] of cache.pools) {
      if (E.frozenAt(g, cc, r)) continue;
      c.globalAlpha = ch === 'L' ? 0.8 + Math.sin(t * 0.1 + cc) * 0.15 : 0.6;
      c.drawImage(ch === 'L' ? SPR.lava : ch === 'G' ? SPR.acid : SPR.water, cc * T - 17, r * T - 24, 64, 56);
    }
    c.globalAlpha = 1;
    for (const pt of g.portals) c.drawImage(SPR.violet, pt.x + pt.w / 2 - 40, pt.y + pt.h / 2 - 40, 80, 80);
    c.restore();
  }

  // ------------------------------------------------------------ partículas
  const parts = [];
  function spark(x, y, col, n) {
    if (parts.length > 420) return;
    for (let i = 0; i < (n || 1); i++) parts.push({ x, y, vx: (Math.random() - .5) * 1.2, vy: -Math.random() * 1.5 - 0.3, life: 30 + Math.random() * 30, max: 60, col, r: 1.5 + Math.random() * 1.5 });
  }
  function burst(x, y, col, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 4; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 40 + Math.random() * 30, max: 70, col, r: 2 + Math.random() * 3, g: 0.12 }); }
  }
  function drawParts(c) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g || 0; p.life--;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      c.globalAlpha = Math.min(1, p.life / 20); c.fillStyle = p.col;
      c.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
    }
    c.restore();
  }
  // ambiente: luciérnagas, polvo dorado, nieve, viento
  let amb = [], ambTheme = '';
  function initAmbient(theme) {
    ambTheme = theme; amb = [];
    const n = theme === 'snow' ? 70 : 34;
    for (let i = 0; i < n; i++) amb.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random(), p: Math.random() * 6.28 });
  }
  function drawAmbient(c, th, t) {
    if (ambTheme !== th.amb) initAmbient(th.amb);
    c.save();
    if (th.amb === 'firefly') {
      c.globalCompositeOperation = 'lighter';
      for (const a of amb) {
        a.x += Math.sin(t * 0.01 + a.p) * 0.35; a.y += Math.cos(t * 0.013 + a.p * 2) * 0.25;
        const on = 0.5 + Math.sin(t * 0.05 + a.p * 3) * 0.5;
        c.globalAlpha = on * 0.8; c.drawImage(SPR.white, a.x - 6, a.y - 6, 12, 12);
        c.fillStyle = '#e8ff9a'; c.fillRect(a.x - 1, a.y - 1, 2, 2);
      }
    } else if (th.amb === 'dust') {
      c.fillStyle = '#ffe9a6';
      for (const a of amb) { a.y -= 0.12 + a.s * 0.15; a.x += Math.sin(t * 0.01 + a.p) * 0.2; if (a.y < -4) a.y = H + 4; c.globalAlpha = 0.25 + a.s * 0.35; c.fillRect(a.x, a.y, 1.5, 1.5); }
    } else if (th.amb === 'snow') {
      c.fillStyle = '#ffffff';
      for (const a of amb) { a.y += 0.35 + a.s * 0.6; a.x += Math.sin(t * 0.02 + a.p) * 0.4; if (a.y > H + 4) { a.y = -4; a.x = Math.random() * W; } c.globalAlpha = 0.35 + a.s * 0.45; c.beginPath(); c.arc(a.x, a.y, 0.8 + a.s * 1.4, 0, 6.283); c.fill(); }
    } else {
      c.strokeStyle = '#d4fff0'; c.lineWidth = 1.2; c.lineCap = 'round';
      for (const a of amb) { a.x += 1.2 + a.s * 2.2; if (a.x > W + 40) { a.x = -40; a.y = Math.random() * H; } c.globalAlpha = 0.08 + a.s * 0.14; c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(a.x - 15, a.y - 4 * Math.sin(t * 0.05 + a.p), a.x - 32, a.y); c.stroke(); }
    }
    c.restore();
  }

  // ------------------------------------------------------------ cuadro completo
  let cache = { def: null, g: null, layers: null, pools: null };
  let quality = 'high';
  function draw(c, g, theme) {
    const t = g.frame;
    const th = THEMES[theme];
    if (cache.def !== g.def || cache.theme !== theme) {
      cache = { def: g.def, theme, g: null, layers: buildStatic(g, theme), pools: [] };
      for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) { const ch = E.tileAt(g, cc, r); if (E.isPool(ch)) cache.pools.push([cc, r, ch]); }
      cache.runs = [];
      for (const [cc, r, ch] of cache.pools) { const lr = cache.runs[cache.runs.length - 1]; if (lr && lr[2] === r && lr[3] === ch && lr[1] === cc - 1) lr[1] = cc; else cache.runs.push([cc, cc, r, ch]); }
      parts.length = 0; poolGrad = {}; doorGrad = {};
    }
    if (cache.g !== g) { linkColors(g); cache.g = g; }
    c.save();
    if (g.state === 'dead' && g.deadTimer < 18) { const k = (18 - g.deadTimer) * 0.35; c.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
    c.drawImage(cache.layers.base, 0, 0);
    if (g.plats.length) { c.save(); c.clip(cache.layers.empty); for (const p of g.plats) drawPlat(c, p, th, t); c.restore(); }
    for (const f of g.fans) drawFan(c, f, t);
    for (const pt of g.portals) drawPortal(c, pt, t);
    for (const id of ['f', 'w']) { const d = g.doors[id]; if (d) drawDoor(c, d, id, th, t, g.players.find(p => p.id === id).atDoor); }
    for (const l of g.levers) drawLever(c, l);
    for (const b of g.buttons) drawButton(c, b);
    for (const run of cache.runs) {
      let frozen = false; for (let cc = run[0]; cc <= run[1]; cc++) if (E.frozenAt(g, cc, run[2])) { frozen = true; break; }
      if (frozen) { for (let cc = run[0]; cc <= run[1]; cc++) drawPool(c, g, cc, run[2], run[3], t); }
      else drawPoolRun(c, run[0], run[1], run[2], run[3], t);
    }
    for (const b of g.boxes) drawBox(c, b);
    for (const gm of g.gems) drawGem(c, gm, t);
    for (const e of g.emitters) drawEmitter(c, e, t);
    for (const m of g.mirrors) drawMirror(c, m);
    for (const s of g.sensors) drawSensor(c, s, t);
    for (const p of g.players) {
      if (!p.alive) continue;
      if (p.id === 'f') {
        drawChispa(c, p, t);
        if (Math.random() < 0.3) spark(p.x + 4 + Math.random() * 14, p.y + 4, Math.random() < 0.5 ? '#ffb347' : '#ff6a2a');
        if (p.onGround && Math.abs(p.vx) > 2 && Math.random() < 0.4) spark(p.x + p.w / 2, p.y + p.h - 2, '#ff8a3a');
      } else {
        drawMarea(c, p, t);
        if (Math.random() < 0.06) spark(p.x + 4 + Math.random() * 14, p.y + p.h - 4, '#8fd6ff');
        if (p.onGround && Math.abs(p.vx) > 2 && Math.random() < 0.3) parts.push({ x: p.x + p.w / 2, y: p.y + p.h - 3, vx: -p.vx * 0.2, vy: -1, g: 0.15, life: 22, max: 22, col: '#6fc3ff', r: 2 });
      }
    }
    if (quality === 'high') drawLighting(c, g, th, t);
    drawBeams(c, g, t);
    drawParts(c);
    if (quality === 'high') drawAmbient(c, th, t);
    else c.drawImage(cache.layers.vignette, 0, 0);
    c.restore();
  }

  root.Render = { draw, spark, burst, THEMES, setQuality(q) { quality = q; }, get quality() { return quality; }, reset() { cache = { def: null, g: null, layers: null, pools: null }; } };
})(typeof window !== 'undefined' ? window : globalThis);
