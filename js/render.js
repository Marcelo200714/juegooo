/* Chispa y Marea — dibujado en canvas. Todo es vectorial/procedural (sin imágenes). */
(function (root) {
  'use strict';
  const E = root.Engine;
  const T = E.T, COLS = E.COLS, ROWS = E.ROWS, W = E.W, H = E.H;

  const THEMES = {
    forest: { bg1: '#1b2414', bg2: '#2a3820', brick: '#5d5a37', hi: '#7f7b4c', lo: '#3b3a22', moss: '#5f8a2e', glow: '#b7d36a' },
    light: { bg1: '#241a0b', bg2: '#3a2a12', brick: '#9a7432', hi: '#c89b4c', lo: '#5e4519', moss: '#e6c36a', glow: '#ffe9a6' },
    ice: { bg1: '#0c1a2e', bg2: '#16304f', brick: '#3f5f8c', hi: '#6c8fc0', lo: '#24385a', moss: '#9fd8ff', glow: '#c9f0ff' },
    wind: { bg1: '#0f2224', bg2: '#1d3a3b', brick: '#4f706c', hi: '#77a09a', lo: '#2c4543', moss: '#9fe0c9', glow: '#d4fff0' }
  };
  const LINK = ['#ffd23f', '#b07cff', '#3fe0c0', '#ff7fd0', '#9be15d', '#ff9f43', '#5fb6ff', '#ff5f5f'];
  const LIQ = { L: ['#ff5a1f', '#ffb347'], W: ['#1f7bff', '#7fd0ff'], G: ['#3fbf2a', '#b6ff6a'] };

  function linkColors(g) {
    const map = {}; let i = 0;
    const reg = id => { if (!(id in map)) map[id] = LINK[i++ % LINK.length]; return map[id]; };
    for (const b of g.buttons) b.col = b.color || reg(b.id);
    for (const l of g.levers) l.col = l.color || reg(l.id);
    for (const s of g.sensors) s.col = s.color || reg(s.id);
    for (const arr of [g.plats, g.mirrors, g.fans, g.emitters, g.freezes]) for (const a of arr) a.col = a.color || (a.on ? reg(a.on[0]) : '#9aa4ad');
  }

  const mkCanvas = () => (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  // fondo y muros en dos capas estáticas (las compuertas se esconden detrás de los muros)
  function buildStatic(g, theme) {
    const th = THEMES[theme];
    const cv = mkCanvas(), tv = mkCanvas();
    let c = cv.getContext('2d');
    const grd = c.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, th.bg2); grd.addColorStop(1, th.bg1);
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    // ladrillos de fondo tenues
    c.globalAlpha = 0.18;
    for (let r = 0; r < ROWS * 2; r++) for (let k = -1; k < COLS + 1; k++) {
      const x = k * 60 + (r % 2 ? 30 : 0), y = r * 15;
      c.strokeStyle = th.lo; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, 60, 15);
    }
    c.globalAlpha = 1;
    // grabados decorativos (glifos originales)
    c.globalAlpha = 0.07; c.strokeStyle = th.glow; c.lineWidth = 3;
    let seed = g.def.name.length * 97;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 7; i++) {
      const x = 80 + rnd() * (W - 160), y = 60 + rnd() * (H - 160), s = 20 + rnd() * 26;
      c.beginPath(); c.arc(x, y, s, 0, Math.PI * 2); c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s * 0.6); c.lineTo(x, y + s * 0.6); c.stroke();
    }
    c.globalAlpha = 1;
    c = tv.getContext('2d');
    const solid = (cc, rr) => { const ch = E.tileAt(g, cc, rr); return ch === '#' || ch === 'I' || E.isPool(ch); };
    for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) {
      const ch = E.tileAt(g, cc, r);
      if (ch !== '#' && ch !== 'I' && !E.isPool(ch)) continue;
      const x = cc * T, y = r * T;
      const top = E.isPool(ch) ? y + 16 : y;
      if (ch === 'I') {
        c.fillStyle = '#a9dcf5'; c.fillRect(x, y, T, T);
        c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x, y, T, 4);
        c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(x + 5, y + 22); c.lineTo(x + 14, y + 9); c.moveTo(x + 18, y + 25); c.lineTo(x + 25, y + 14); c.stroke();
        continue;
      }
      c.fillStyle = th.brick; c.fillRect(x, top, T, y + T - top);
      // patrón de ladrillo
      c.strokeStyle = th.lo; c.lineWidth = 1;
      const off = (r % 2) * 15;
      c.beginPath();
      c.moveTo(x, y + 15.5); c.lineTo(x + T, y + 15.5);
      c.moveTo(x + (off ? 0.5 : 15.5), y + (E.isPool(ch) ? 16 : 0)); c.lineTo(x + (off ? 0.5 : 15.5), y + 15);
      c.moveTo(x + (off ? 15.5 : 0.5), y + 16); c.lineTo(x + (off ? 15.5 : 0.5), y + T);
      c.stroke();
      // bordes expuestos
      if (!solid(cc, r - 1) && !E.isPool(ch)) {
        c.fillStyle = th.hi; c.fillRect(x, y, T, 4);
        if (theme === 'forest' && ((cc * 7 + r * 3) % 4 === 0)) { c.fillStyle = th.moss; c.beginPath(); c.ellipse(x + 15, y + 3, 13, 4, 0, 0, Math.PI * 2); c.fill(); }
      }
      if (!solid(cc, r + 1)) { c.fillStyle = th.lo; c.fillRect(x, y + T - 4, T, 4); }
      if (!solid(cc - 1, r)) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, top, 3, y + T - top); }
      if (!solid(cc + 1, r)) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + T - 3, top, 3, y + T - top); }
    }
    return { bg: cv, tiles: tv };
  }

  // ------------------------------------------------------------ sprites de brillo precalculados
  function glowSprite(rgb, r) {
    const cv = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(r * 2, r * 2) : Object.assign(document.createElement('canvas'), { width: r * 2, height: r * 2 });
    const c = cv.getContext('2d'); const gr = c.createRadialGradient(r, r, 2, r, r, r);
    gr.addColorStop(0, `rgba(${rgb},.55)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = gr; c.fillRect(0, 0, r * 2, r * 2); return cv;
  }
  const GLOW = { f: glowSprite('255,150,50', 34), w: glowSprite('80,180,255', 32), r: glowSprite('255,60,60', 16), b: glowSprite('50,140,255', 16) };
  let bodyF = null, bodyW = null, poolGrad = {};

  // ------------------------------------------------------------ personajes (diseño original)
  function drawChispa(c, p, t) {
    const x = p.x + p.w / 2, y = p.y + p.h;
    const sq = p.onGround ? 1 + Math.sin(p.anim) * 0.04 * Math.min(1, Math.abs(p.vx)) : (p.vy < 0 ? 0.9 : 1.06);
    c.save(); c.translate(x, y); c.scale(1 / sq, sq);
    c.drawImage(GLOW.f, -34, -51);
    // cuerpo de brasa: piedra octogonal
    c.beginPath();
    c.moveTo(-8, -34); c.lineTo(8, -34); c.lineTo(13, -27); c.lineTo(13, -6); c.lineTo(8, 0); c.lineTo(-8, 0); c.lineTo(-13, -6); c.lineTo(-13, -27); c.closePath();
    if (!bodyF) { bodyF = c.createLinearGradient(0, -34, 0, 0); bodyF.addColorStop(0, '#5a2a1a'); bodyF.addColorStop(1, '#2a120c'); }
    c.fillStyle = bodyF; c.fill();
    c.lineWidth = 2; c.strokeStyle = '#1a0806'; c.stroke();
    // grietas incandescentes
    const fl = 0.75 + Math.sin(t * 0.25 + p.x * 0.05) * 0.25;
    c.strokeStyle = `rgba(255,${150 + 60 * fl | 0},40,${fl})`; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-10, -4); c.lineTo(-5, -10); c.lineTo(-7, -16); c.moveTo(9, -5); c.lineTo(5, -12); c.lineTo(9, -18); c.lineTo(6, -24);
    c.moveTo(-3, -1); c.lineTo(1, -6); c.stroke();
    // cara
    const fx = p.face * 2.5;
    c.fillStyle = '#ffe9b0';
    c.beginPath(); c.ellipse(-4.5 + fx, -22, 3.6, 4.4, 0, 0, Math.PI * 2); c.ellipse(4.5 + fx, -22, 3.6, 4.4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2a0d05';
    c.beginPath(); c.arc(-4.5 + fx * 1.4, -21.5, 1.8, 0, Math.PI * 2); c.arc(4.5 + fx * 1.4, -21.5, 1.8, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffb347'; c.lineWidth = 1.6; c.beginPath(); c.arc(fx, -15, 3, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
  }
  function drawMarea(c, p, t) {
    const x = p.x + p.w / 2, y = p.y + p.h;
    const wob = Math.sin(t * 0.18 + p.x * 0.03) * 1.5;
    const sq = p.onGround ? 1 : (p.vy < 0 ? 0.88 : 1.08);
    c.save(); c.translate(x, y); c.scale(1 / sq, sq);
    c.drawImage(GLOW.w, -32, -48);
    // cuerpo de gelatina con cresta de ola
    c.beginPath();
    c.moveTo(-12, 0);
    c.bezierCurveTo(-15, -12, -13 - wob, -27, -6, -32);
    c.bezierCurveTo(-2, -35, 2, -31, 4, -34);
    c.bezierCurveTo(7, -37, 12, -33, 10, -29);
    c.bezierCurveTo(14 + wob, -22, 15, -10, 12, 0);
    c.closePath();
    if (!bodyW) { bodyW = c.createLinearGradient(-12, -34, 12, 0); bodyW.addColorStop(0, 'rgba(140,220,255,.95)'); bodyW.addColorStop(1, 'rgba(30,110,230,.95)'); }
    c.fillStyle = bodyW; c.fill();
    c.lineWidth = 2; c.strokeStyle = '#0b3e8a'; c.stroke();
    // brillo y burbujas
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-7, -24, 2.2, 5, 0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 3; i++) { const by = -4 - ((t * 0.4 + i * 9) % 26); c.beginPath(); c.arc(-3 + i * 4, by, 1.3, 0, Math.PI * 2); c.fill(); }
    const fx = p.face * 2.5;
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(-4 + fx, -19, 3.6, 4.2, 0, 0, Math.PI * 2); c.ellipse(5 + fx, -19, 3.6, 4.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#062a5e';
    c.beginPath(); c.arc(-4 + fx * 1.4, -18.5, 1.8, 0, Math.PI * 2); c.arc(5 + fx * 1.4, -18.5, 1.8, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#062a5e'; c.lineWidth = 1.5; c.beginPath(); c.arc(fx + 0.5, -12, 2.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
  }

  // ------------------------------------------------------------ objetos
  function drawPool(c, g, cc, r, ch, t) {
    const x = cc * T, y = r * T;
    if (E.frozenAt(g, cc, r)) {
      c.fillStyle = '#bfe9ff'; c.fillRect(x, y + 6, T, 10);
      c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(x, y + 6, T, 2);
      c.strokeStyle = 'rgba(90,160,220,.6)'; c.beginPath(); c.moveTo(x + 6, y + 15); c.lineTo(x + 12, y + 8); c.moveTo(x + 20, y + 15); c.lineTo(x + 25, y + 9); c.stroke();
      return;
    }
    const [a, b] = LIQ[ch];
    const key = ch + r;
    let grd = poolGrad[key];
    if (!grd) { grd = poolGrad[key] = c.createLinearGradient(0, y + 4, 0, y + 17); grd.addColorStop(0, b); grd.addColorStop(1, a); }
    c.fillStyle = grd;
    c.beginPath();
    c.moveTo(x, y + 17);
    for (let k = 0; k <= T; k += 5) c.lineTo(x + k, y + 6 + Math.sin((x + k) * 0.18 + t * (ch === 'L' ? 0.09 : 0.12)) * 1.8);
    c.lineTo(x + T, y + 17); c.closePath(); c.fill();
    if (ch === 'L' && Math.random() < 0.02) root.Render.spark(x + Math.random() * T, y + 6, '#ffb347');
    if (ch === 'G' && Math.random() < 0.015) root.Render.spark(x + Math.random() * T, y + 6, '#b6ff6a');
  }

  function drawGem(c, gm, t) {
    if (gm.got) return;
    const bob = Math.sin(t * 0.08 + gm.x) * 2;
    const col = gm.kind === 'f' ? ['#ff3b3b', '#ffb0a0', '#9a0f1a'] : ['#2f8bff', '#b6e4ff', '#0b3a8a'];
    c.save(); c.translate(gm.x, gm.y + bob);
    c.drawImage(gm.kind === 'f' ? GLOW.r : GLOW.b, -16, -16);
    c.beginPath(); c.moveTo(0, -9); c.lineTo(8, -2); c.lineTo(0, 10); c.lineTo(-8, -2); c.closePath();
    c.fillStyle = col[0]; c.fill();
    c.beginPath(); c.moveTo(0, -9); c.lineTo(3, -2); c.lineTo(0, 10); c.lineTo(-3, -2); c.closePath(); c.fillStyle = col[1]; c.globalAlpha = .55; c.fill(); c.globalAlpha = 1;
    c.strokeStyle = col[2]; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -9); c.lineTo(8, -2); c.lineTo(0, 10); c.lineTo(-8, -2); c.closePath(); c.moveTo(-8, -2); c.lineTo(8, -2); c.stroke();
    if ((t + gm.x) % 90 < 10) { c.fillStyle = '#fff'; c.fillRect(-1, -14, 2, 6); c.fillRect(-3, -12, 6, 2); }
    c.restore();
  }

  function drawDoor(c, d, id, th, t, near) {
    const x = d.x, y = d.y;
    const col = id === 'f' ? '#ff6a2a' : '#3aa0ff';
    c.fillStyle = th.lo; c.fillRect(x + 1, y - 4, T - 2, 2 * T + 4);
    c.fillStyle = th.hi; c.fillRect(x + 1, y - 4, T - 2, 4);
    // hueco
    const open = d.open;
    c.fillStyle = '#0a0a0a'; c.fillRect(x + 5, y + 6, T - 10, 2 * T - 6);
    c.fillStyle = col; c.globalAlpha = 0.25 + open * 0.6; c.fillRect(x + 5, y + 6, T - 10, 2 * T - 6); c.globalAlpha = 1;
    // hojas que se abren
    const lh = (2 * T - 6) * (1 - open * 0.85);
    c.fillStyle = id === 'f' ? '#7a2a12' : '#123f7a';
    c.fillRect(x + 5, y + 6, T - 10, lh);
    // símbolo
    c.save(); c.translate(x + T / 2, y + 22);
    c.fillStyle = col; c.shadowColor = col; c.shadowBlur = near ? 14 : 6;
    if (id === 'f') { c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(8, 0, 4, 8); c.lineTo(-4, 8); c.quadraticCurveTo(-8, 0, 0, -9); c.fill(); }
    else { c.beginPath(); c.moveTo(0, -9); c.quadraticCurveTo(8, 2, 0, 8); c.quadraticCurveTo(-8, 2, 0, -9); c.fill(); }
    c.restore();
  }

  function drawPlat(c, p, th) {
    const col = p.col;
    c.fillStyle = '#3a3f46'; c.fillRect(p.x, p.y, p.w, p.h);
    c.fillStyle = col; c.globalAlpha = 0.85;
    if (p.h >= p.w) { c.fillRect(p.x + 3, p.y + 3, p.w - 6, p.h - 6); }
    else { c.fillRect(p.x + 2, p.y + 2, p.w - 4, 8); }
    c.globalAlpha = 1;
    c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2; c.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 3;
    c.beginPath();
    if (p.h >= p.w) for (let yy = p.y + 10; yy < p.y + p.h - 4; yy += 14) { c.moveTo(p.x + 4, yy); c.lineTo(p.x + p.w - 4, yy + 6); }
    else for (let xx = p.x + 8; xx < p.x + p.w - 4; xx += 14) { c.moveTo(xx, p.y + 12); c.lineTo(xx + 6, p.y + p.h - 2); }
    c.stroke();
  }

  function drawBox(c, b) {
    c.fillStyle = '#8a6a3c'; c.fillRect(b.x, b.y, b.w, b.h);
    c.strokeStyle = '#4e3a1e'; c.lineWidth = 2; c.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    c.beginPath(); c.moveTo(b.x + 3, b.y + 3); c.lineTo(b.x + b.w - 3, b.y + b.h - 3); c.moveTo(b.x + b.w - 3, b.y + 3); c.lineTo(b.x + 3, b.y + b.h - 3); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(b.x + 2, b.y + 2, b.w - 4, 3);
  }

  function drawButton(c, b) {
    const d = b.depth;
    c.fillStyle = '#2a2a2a'; c.fillRect(b.x - 1, b.r * T + T - 3, b.w + 2, 3);
    c.fillStyle = b.col; c.fillRect(b.x + 3, b.r * T + T - 3 - 6 * (1 - d * 0.8), b.w - 6, 6 * (1 - d * 0.8));
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(b.x + 3, b.r * T + T - 3 - 6 * (1 - d * 0.8), b.w - 6, 2);
  }
  function drawLever(c, l) {
    const bx = l.c * T + 15, by = l.r * T + T;
    c.save(); c.translate(bx, by - 4);
    c.rotate(l.ang * 0.6);
    c.strokeStyle = '#d9d2c0'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -20); c.stroke();
    c.fillStyle = l.col; c.beginPath(); c.arc(0, -21, 4.5, 0, Math.PI * 2); c.fill();
    c.restore();
    c.fillStyle = '#3a3a3a'; c.beginPath(); c.ellipse(bx, by - 2, 11, 5, 0, Math.PI, 0); c.fill();
    c.fillStyle = l.col; c.fillRect(bx - 11, by - 3, 22, 3);
  }
  function drawSensor(c, s, t) {
    const x = s.c * T + 15, y = s.r * T + 15;
    c.save(); c.translate(x, y);
    c.fillStyle = '#2b2f38'; c.beginPath(); c.arc(0, 0, 12, 0, Math.PI * 2); c.fill();
    c.strokeStyle = s.col; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 10, 0, Math.PI * 2); c.stroke();
    c.fillStyle = s.hit ? '#fffbe0' : '#555b66';
    if (s.hit) { c.shadowColor = '#fff3a0'; c.shadowBlur = 18; }
    c.beginPath(); c.moveTo(0, -6); c.lineTo(5, 0); c.lineTo(0, 6); c.lineTo(-5, 0); c.closePath(); c.fill();
    c.restore();
  }
  function drawEmitter(c, e) {
    const x = e.c * T + 15, y = e.r * T + 15;
    const ang = { R: 0, D: Math.PI / 2, L: Math.PI, U: -Math.PI / 2 }[e.dir];
    c.save(); c.translate(x, y); c.rotate(ang);
    c.fillStyle = '#3b3f48'; c.fillRect(-15, -12, 22, 24);
    c.fillStyle = e.col; c.fillRect(-15, -12, 4, 24);
    c.fillStyle = '#c9ccd3'; c.beginPath(); c.moveTo(7, -10); c.lineTo(15, -6); c.lineTo(15, 6); c.lineTo(7, 10); c.closePath(); c.fill();
    c.fillStyle = e.act ? '#fff8d0' : '#666'; c.beginPath(); c.arc(11, 0, 4, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  function drawMirror(c, m) {
    const x = m.c * T + 15, y = m.r * T + 15;
    const target = m.orient === '/' ? -Math.PI / 4 : Math.PI / 4;
    m.rot += (target - m.rot) * 0.25;
    c.save(); c.translate(x, y);
    c.fillStyle = '#2b2f38'; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.fill();
    c.strokeStyle = m.col; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 13, 0, Math.PI * 2); c.stroke();
    c.rotate(m.rot);
    c.fillStyle = '#e8f6ff'; c.fillRect(-14, -2.5, 28, 5);
    c.fillStyle = '#6b7a88'; c.fillRect(-14, 2.5, 28, 2);
    c.restore();
  }
  function drawFan(c, f, t) {
    const x = f.c * T, y = f.r * T + T - 8, w = f.wt * T;
    c.fillStyle = '#30353c'; c.fillRect(x, y, w, 8);
    c.fillStyle = f.col; c.fillRect(x, y + 6, w, 2);
    c.strokeStyle = '#9aa4ad'; c.lineWidth = 2;
    const sp = f.act ? t * 0.5 : 0;
    for (let k = 0; k < f.wt; k++) {
      const cx = x + k * T + 15;
      c.beginPath();
      for (let i = 0; i < 3; i++) { const a = sp + i * 2.09; c.moveTo(cx, y + 4); c.lineTo(cx + Math.cos(a) * 11, y + 4 + Math.sin(a) * 3); }
      c.stroke();
    }
    if (f.act) {
      c.strokeStyle = 'rgba(220,255,245,.22)'; c.lineWidth = 2;
      for (let i = 0; i < f.wt * 3; i++) {
        const lx = f.area.x + ((i * 37) % f.area.w) + 5;
        const ly = f.area.y + f.area.h - ((t * 4 + i * 53) % f.area.h);
        c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + Math.sin(ly * 0.05) * 3, ly - 16); c.stroke();
      }
    }
  }
  function drawPortal(c, p, t) {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    c.save(); c.translate(cx, cy);
    c.shadowColor = p.color; c.shadowBlur = 16;
    c.strokeStyle = p.color; c.lineWidth = 4;
    c.beginPath(); c.ellipse(0, 0, 12, 28, 0, 0, Math.PI * 2); c.stroke();
    c.shadowBlur = 0;
    c.globalAlpha = 0.35; c.fillStyle = p.color; c.beginPath(); c.ellipse(0, 0, 10, 26, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { const a = t * 0.06 + i * 2.1; c.beginPath(); c.ellipse(0, 0, 6, 18, 0, a, a + 1.2); c.stroke(); }
    c.restore();
  }
  function drawBeams(c, g, t) {
    for (const bm of g.beams) {
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.strokeStyle = 'rgba(255,240,170,.25)'; c.lineWidth = 10 + Math.sin(t * 0.2) * 2;
      c.beginPath(); bm.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
      c.strokeStyle = '#fffbe0'; c.lineWidth = 3;
      c.beginPath(); bm.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
      c.restore();
    }
  }

  // ------------------------------------------------------------ partículas
  const parts = [];
  function spark(x, y, col, n) {
    if (parts.length > 400) return;
    for (let i = 0; i < (n || 1); i++) parts.push({ x, y, vx: (Math.random() - .5) * 1.2, vy: -Math.random() * 1.5 - 0.3, life: 30 + Math.random() * 30, col, r: 1.5 + Math.random() * 1.5 });
  }
  function burst(x, y, col, n) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 4; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, life: 40 + Math.random() * 30, col, r: 2 + Math.random() * 3, g: 0.12 }); }
  }
  function drawParts(c) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g || 0; p.life--;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      c.globalAlpha = Math.min(1, p.life / 20); c.fillStyle = p.col;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------ cuadro completo
  let cache = { def: null, g: null, layers: null };
  function draw(c, g, theme) {
    const t = g.frame;
    const th = THEMES[theme];
    if (cache.def !== g.def || cache.theme !== theme) { cache = { def: g.def, theme, g: null, layers: buildStatic(g, theme) }; parts.length = 0; poolGrad = {}; }
    if (cache.g !== g) { linkColors(g); cache.g = g; }
    c.drawImage(cache.layers.bg, 0, 0);
    for (const p of g.plats) drawPlat(c, p, th);
    c.drawImage(cache.layers.tiles, 0, 0);
    for (const f of g.fans) drawFan(c, f, t);
    for (const pt of g.portals) drawPortal(c, pt, t);
    for (const id of ['f', 'w']) { const d = g.doors[id]; if (d) drawDoor(c, d, id, th, t, g.players.find(p => p.id === id).atDoor); }
    for (const l of g.levers) drawLever(c, l);
    for (const b of g.buttons) drawButton(c, b);
    if (!cache.pools) { cache.pools = []; for (let r = 0; r < ROWS; r++) for (let cc = 0; cc < COLS; cc++) { const ch = E.tileAt(g, cc, r); if (E.isPool(ch)) cache.pools.push([cc, r, ch]); } }
    for (const [cc, r, ch] of cache.pools) drawPool(c, g, cc, r, ch, t);
    for (const b of g.boxes) drawBox(c, b);
    for (const gm of g.gems) drawGem(c, gm, t);
    drawBeams(c, g, t);
    for (const e of g.emitters) drawEmitter(c, e);
    for (const m of g.mirrors) drawMirror(c, m);
    for (const s of g.sensors) drawSensor(c, s, t);
    for (const p of g.players) {
      if (!p.alive) continue;
      if (p.id === 'f') { drawChispa(c, p, t); if (Math.random() < 0.25) spark(p.x + 4 + Math.random() * 14, p.y + 4, '#ffb347'); }
      else { drawMarea(c, p, t); if (Math.random() < 0.08) spark(p.x + 4 + Math.random() * 14, p.y + p.h - 4, '#8fd6ff'); }
    }
    drawParts(c);
  }

  root.Render = { draw, spark, burst, THEMES, reset() { cache = { def: null, g: null, layers: null }; } };
})(typeof window !== 'undefined' ? window : globalThis);
