/* Chispa y Marea — interfaz, entrada, bucle principal y guardado. */
(function () {
  'use strict';
  const E = window.Engine, R = window.Render, S = window.Sfx;
  const LEVELS = window.LEVELS, TEMPLES = window.TEMPLES;
  const $ = s => document.querySelector(s);
  const canvas = $('#game'), ctx = canvas.getContext('2d');

  // ---------------------------------------------------------------- guardado
  const KEY = 'chispa-y-marea-v1';
  let save = { best: {}, sound: true, touch: false, unlockAll: false };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) save = Object.assign(save, s); } catch (e) { }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };
  S.enabled = save.sound;
  const RANKV = { A: 3, B: 2, C: 1 };
  const isUnlocked = i => save.unlockAll || i === 0 || !!save.best[i - 1] || !!save.best[i];

  // ---------------------------------------------------------------- pantallas
  let screen = 'title';
  function show(name) {
    screen = name;
    for (const el of document.querySelectorAll('.screen')) el.classList.add('hidden');
    const map = { title: '#scr-title', select: '#scr-select', help: '#scr-help', settings: '#scr-settings', pause: '#scr-pause', win: '#scr-win' };
    if (map[name]) $(map[name]).classList.remove('hidden');
    const inGame = name === 'game' || name === 'pause' || name === 'win';
    $('#hud').classList.toggle('hidden', !inGame);
    updateTouch();
    if (name === 'select') buildSelect();
  }
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { S.play('menu'); show(b.dataset.go); }));
  $('#go-play').onclick = () => { S.play('menu'); show('select'); };
  $('#go-help').onclick = () => { S.play('menu'); show('help'); };
  $('#go-settings').onclick = () => {
    S.play('menu');
    $('#opt-sound').checked = save.sound; $('#opt-touch').checked = save.touch; $('#opt-unlock').checked = save.unlockAll;
    show('settings');
  };
  $('#opt-sound').onchange = e => { save.sound = e.target.checked; S.enabled = save.sound; persist(); };
  $('#opt-touch').onchange = e => { save.touch = e.target.checked; persist(); };
  $('#opt-unlock').onchange = e => { save.unlockAll = e.target.checked; persist(); };
  $('#opt-reset').onclick = () => { if (confirm('¿Borrar todo el progreso?')) { save.best = {}; persist(); } };

  function buildSelect() {
    const wrap = $('#temples'); wrap.innerHTML = '';
    let a = 0;
    TEMPLES.forEach((tp, ti) => {
      const col = document.createElement('div'); col.className = 'temple ' + tp.theme;
      col.innerHTML = `<h3>${tp.short}</h3>`;
      LEVELS.forEach((lv, i) => {
        if (lv.temple !== ti) return;
        const b = document.createElement('button'); b.className = 'lv' + (isUnlocked(i) ? '' : ' locked');
        const best = save.best[i];
        if (best && best.rank === 'A') a++;
        b.innerHTML = `<span class="n">${i + 1}</span><span class="nm">${lv.name}</span><span class="rk ${best ? best.rank : ''}">${best ? best.rank : (isUnlocked(i) ? '·' : '🔒')}</span>`;
        b.onclick = () => { S.play('menu'); startLevel(i); };
        col.appendChild(b);
      });
      wrap.appendChild(col);
    });
    $('#total-ranks').textContent = `Rangos A: ${a}/${LEVELS.length}`;
  }

  // ---------------------------------------------------------------- partida
  let g = null, cur = 0, theme = 'forest', winShown = false, toastT = 0;
  const input = { f: { l: false, r: false, j: false }, w: { l: false, r: false, j: false } };
  const keys = {}, touchKeys = { f: {}, w: {} };

  function startLevel(i) {
    cur = i;
    const def = LEVELS[i];
    g = E.load(def);
    theme = TEMPLES[def.temple].theme;
    R.reset();
    winShown = false;
    $('#hud-name').textContent = `${i + 1}. ${def.name}`;
    $('#pause-hint').textContent = def.hint || '';
    toast(def.hint, 5);
    show('game');
  }
  function restart() { if (g) { const keepToast = false; startLevel(cur); if (!keepToast) hideToast(); } }
  function toast(text, secs) {
    if (!text) return;
    const t = $('#toast'); t.textContent = text; t.classList.remove('hidden'); t.style.opacity = 1; toastT = secs * 60;
  }
  function hideToast() { $('#toast').classList.add('hidden'); toastT = 0; }

  $('#btn-restart').onclick = () => { restart(); };
  $('#btn-pause').onclick = () => { if (screen === 'game') show('pause'); };
  $('#p-resume').onclick = () => show('game');
  $('#p-restart').onclick = () => restart();
  $('#p-menu').onclick = () => { g = null; show('select'); };
  $('#w-next').onclick = () => { if (cur + 1 < LEVELS.length) startLevel(cur + 1); else { g = null; show('select'); } };
  $('#w-retry').onclick = () => restart();
  $('#w-menu').onclick = () => { g = null; show('select'); };

  function onWin() {
    const r = E.result(g);
    const prev = save.best[cur];
    if (!prev || RANKV[r.rank] > RANKV[prev.rank] || (r.rank === prev.rank && r.secs < prev.secs)) save.best[cur] = { rank: r.rank, secs: +r.secs.toFixed(1) };
    persist();
    const rk = $('#win-rank'); rk.textContent = r.rank; rk.className = 'rank ' + r.rank;
    $('#win-time').textContent = fmt(r.secs);
    $('#win-gems').textContent = `${r.gotF + r.gotW}/${g.totalGems.f + g.totalGems.w}`;
    $('#win-par').textContent = fmt(LEVELS[cur].par);
    $('#w-next').textContent = cur + 1 < LEVELS.length ? 'Siguiente nivel' : 'Volver a los templos';
    if (cur + 1 === LEVELS.length) $('#w-next').textContent = '¡Completaste los templos!';
    show('win');
  }
  const fmt = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---------------------------------------------------------------- entrada
  const KMAP = {
    ArrowLeft: ['f', 'l'], ArrowRight: ['f', 'r'], ArrowUp: ['f', 'j'],
    KeyA: ['w', 'l'], KeyD: ['w', 'r'], KeyW: ['w', 'j']
  };
  addEventListener('keydown', e => {
    S.init();
    if (KMAP[e.code]) { keys[e.code] = true; e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'KeyR' && (screen === 'game' || screen === 'pause')) restart();
    if (e.code === 'Escape' || e.code === 'KeyP') { if (screen === 'game') show('pause'); else if (screen === 'pause') show('game'); }
    if ((e.code === 'Enter' || e.code === 'Space') && screen === 'win') $('#w-next').click();
  });
  addEventListener('keyup', e => { if (KMAP[e.code]) keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  function readInput() {
    for (const id of ['f', 'w']) for (const k of ['l', 'r', 'j']) input[id][k] = !!touchKeys[id][k];
    for (const code in KMAP) if (keys[code]) { const [id, k] = KMAP[code]; input[id][k] = true; }
  }

  // mandos táctiles multitáctiles
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  function updateTouch() {
    const inGame = screen === 'game';
    const on = inGame && (isTouch || save.touch);
    $('#touch').classList.toggle('hidden', !on);
    document.body.classList.toggle('touch', isTouch || save.touch);
    $('#rotate').classList.toggle('need', isTouch);
  }
  document.querySelectorAll('.pad').forEach(pad => {
    const who = pad.dataset.who, ptrs = {};
    const refresh = () => {
      const on = {};
      for (const id in ptrs) if (ptrs[id]) on[ptrs[id]] = true;
      touchKeys[who] = on;
      pad.querySelectorAll('button').forEach(b => b.classList.toggle('on', !!on[b.dataset.k]));
    };
    const keyAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && pad.contains(el) && el.dataset.k ? el.dataset.k : null; };
    pad.addEventListener('pointerdown', e => { S.init(); pad.setPointerCapture(e.pointerId); ptrs[e.pointerId] = keyAt(e.clientX, e.clientY); refresh(); e.preventDefault(); });
    pad.addEventListener('pointermove', e => { if (e.pointerId in ptrs) { ptrs[e.pointerId] = keyAt(e.clientX, e.clientY); refresh(); } });
    const up = e => { delete ptrs[e.pointerId]; refresh(); };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); pad.addEventListener('lostpointercapture', up);
  });
  addEventListener('contextmenu', e => e.preventDefault());

  // ---------------------------------------------------------------- bucle
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const scale = Math.max(1, Math.min(2.5, (rect.width / E.W) * dpr));
    const w = Math.round(E.W * scale), h = Math.round(E.H * scale);
    if (canvas.width !== w) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }
  addEventListener('resize', resize);

  // decoración animada para la portada
  const demo = E.load(LEVELS[0]);
  let last = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(100, now - last); last = now; acc += dt;
    resize();
    const stepMs = 1000 / 60;
    let n = 0;
    while (acc >= stepMs && n < 5) {
      acc -= stepMs; n++;
      if (g && screen === 'game') {
        readInput();
        E.step(g, input);
        handleEvents();
      } else if (!g) { demo.frame++; }
      if (toastT > 0 && --toastT === 0) hideToast();
    }
    if (acc > stepMs * 5) acc = 0;
    if (g) {
      R.draw(ctx, g, theme);
      drawOverlay();
      const secs = g.time / 60;
      const tEl = $('#hud-time'); tEl.textContent = fmt(secs); tEl.classList.toggle('over', secs > LEVELS[cur].par);
      $('#hud-f').textContent = `${g.players[0].gems}/${g.totalGems.f}`;
      $('#hud-w').textContent = `${g.players[1].gems}/${g.totalGems.w}`;
    } else {
      R.draw(ctx, demo, 'forest');
    }
  }
  function handleEvents() {
    for (const ev of g.events) {
      S.play(ev.startsWith('land') ? '' : ev);
      if (ev === 'die') {
        const p = g.players.find(q => q.id === g.deadWho);
        R.burst(p.x + p.w / 2, p.y + p.h / 2, p.id === 'f' ? '#ff9a3a' : '#6fc3ff', 40);
        R.burst(p.x + p.w / 2, p.y + p.h / 2, '#dddddd', 15);
      }
      if (ev.startsWith('gem')) { const p = g.players.find(q => q.id === ev.slice(4)); R.burst(p.x + p.w / 2, p.y + 6, ev === 'gem_f' ? '#ff6b6b' : '#7fc0ff', 12); }
      if (ev === 'portal') { for (const p of g.players) R.burst(p.x + p.w / 2, p.y + p.h / 2, '#d9b3ff', 6); }
    }
    if (g.state === 'dead' && g.deadTimer > 75) restart();
    if (g.state === 'won' && !winShown) { winShown = true; setTimeout(onWin, 350); }
  }
  const WHY = {
    f: { water: 'Chispa se apagó en el agua', acid: 'Chispa cayó en el ácido' },
    w: { lava: 'Marea se evaporó en la lava', acid: 'Marea cayó en el ácido' }
  };
  function drawOverlay() {
    if (g.state === 'dead') {
      const a = Math.min(0.55, g.deadTimer / 40);
      ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, E.W, E.H);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 34px Trebuchet MS, sans-serif';
      ctx.fillText((WHY[g.deadWho] || {})[g.deadWhy] || '¡Oh no!', E.W / 2, E.H / 2 - 10);
      ctx.font = '20px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ccc';
      ctx.fillText('Reintentando…', E.W / 2, E.H / 2 + 26);
    }
  }

  // acceso directo para pruebas: ?nivel=N
  const qp = new URLSearchParams(location.search);
  show('title');
  if (qp.get('nivel')) { const n = Math.max(1, Math.min(LEVELS.length, +qp.get('nivel'))) - 1; startLevel(n); if (qp.has('sinpista')) hideToast(); }
  window.__cym = { get g() { return g; }, startLevel, input, LEVELS };
  requestAnimationFrame(frame);

})();
