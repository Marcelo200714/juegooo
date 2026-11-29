/* Chispa y Marea — interfaz, entrada, bucle principal, guardado y juego en línea. */
(function () {
  'use strict';
  const E = window.Engine, R = window.Render, S = window.Sfx, Net = window.Net;
  const LEVELS = window.LEVELS, TEMPLES = window.TEMPLES, STORY = window.STORY, EPILOGUE = window.EPILOGUE;
  const $ = s => document.querySelector(s);
  const canvas = $('#game'), ctx = canvas.getContext('2d', { alpha: false });

  // ---------------------------------------------------------------- guardado
  const KEY = 'chispa-y-marea-v1';
  let save = { best: {}, sound: true, touch: false, unlockAll: false, seenStory: {}, quality: 'auto' };
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) save = Object.assign(save, s); } catch (e) { }
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };
  S.enabled = save.sound;
  const RANKV = { A: 3, B: 2, C: 1 };
  const isUnlocked = i => save.unlockAll || i === 0 || !!save.best[i - 1] || !!save.best[i];

  // ---------------------------------------------------------------- estado general
  let screen = 'title', mode = 'local';
  let g = null, cur = 0, theme = 'forest', winShown = false, toastT = 0;
  let conn = null, sess = null, myRole = 'f', roomCode = '', peerOn = false, introLevel = -1, serverInfo = '';

  // ---------------------------------------------------------------- pantallas
  const SCREENS = { title: '#scr-title', select: '#scr-select', help: '#scr-help', settings: '#scr-settings', pause: '#scr-pause',
    win: '#scr-win', online: '#scr-online', room: '#scr-room', intro: '#scr-intro' };
  function show(name) {
    screen = name;
    for (const el of document.querySelectorAll('.screen')) el.classList.add('hidden');
    if (SCREENS[name]) $(SCREENS[name]).classList.remove('hidden');
    const inGame = name === 'game' || name === 'pause' || name === 'win';
    $('#hud').classList.toggle('hidden', !inGame);
    $('#hud-net').classList.toggle('hidden', mode !== 'online');
    $('#pause-online').classList.toggle('hidden', mode !== 'online');
    updateTouch();
    if (name === 'select') buildSelect();
  }
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { S.play('menu'); show(b.dataset.go); }));
  $('#go-play').onclick = () => { S.play('menu'); leaveRoom(); mode = 'local'; show('select'); };
  $('#go-online').onclick = () => { S.play('menu'); show('online'); };
  $('#go-help').onclick = () => { S.play('menu'); show('help'); };
  $('#go-settings').onclick = () => {
    S.play('menu');
    $('#opt-sound').checked = save.sound; $('#opt-touch').checked = save.touch; $('#opt-unlock').checked = save.unlockAll; $('#opt-quality').value = save.quality || 'auto';
    show('settings');
  };
  $('#opt-sound').onchange = e => { save.sound = e.target.checked; S.enabled = save.sound; persist(); };
  $('#opt-touch').onchange = e => { save.touch = e.target.checked; persist(); };
  $('#opt-unlock').onchange = e => { save.unlockAll = e.target.checked; persist(); };
  $('#opt-quality').onchange = e => { save.quality = e.target.value; persist(); if (save.quality !== 'auto') R.setQuality(save.quality); else R.setQuality('high'); };
  $('#opt-reset').onclick = () => { if (confirm('¿Borrar todo el progreso?')) { save.best = {}; save.seenStory = {}; persist(); } };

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
        b.onclick = () => { S.play('menu'); requestLevel(i); };
        col.appendChild(b);
      });
      wrap.appendChild(col);
    });
    $('#total-ranks').textContent = mode === 'online'
      ? `Sala ${roomCode} · eres ${myRole === 'f' ? 'Chispa' : 'Marea'}`
      : `Rangos A: ${a}/${LEVELS.length}`;
    $('#scr-select .back').dataset.go = mode === 'online' ? 'room' : 'title';
  }

  // ---------------------------------------------------------------- inicio de nivel e historia
  function requestLevel(i) {
    if (mode === 'online') { if (conn) conn.send({ t: 'lvl', n: i }); }
    else showIntro(i);
  }
  function showIntro(i) {
    introLevel = i;
    const st = STORY[i];
    stopSession();
    if (!st) {                         // sin historia: arranca directo
      if (mode === 'online') { conn.send({ t: 'ready', n: i }); showWaitCard(i); }
      else startLocal(i);
      return;
    }
    $('#intro-kicker').textContent = st.kicker;
    $('#intro-title').textContent = st.title;
    const tx = $('#intro-text'); tx.innerHTML = '';
    st.lines.forEach((l, k) => { const p = document.createElement('p'); p.textContent = l; p.style.animationDelay = (0.4 + k * 0.9) + 's'; tx.appendChild(p); });
    const m = $('#intro-motto'); m.textContent = st.motto; m.style.animationDelay = (0.4 + st.lines.length * 0.9) + 's';
    const go = $('#intro-go'); go.disabled = false; go.classList.remove('hidden');
    go.textContent = mode === 'online' ? '¡Estoy listo!' : '¡Comenzar!';
    $('#intro-wait').classList.add('hidden');
    show('intro');
  }
  function showWaitCard(i) {
    $('#intro-kicker').textContent = TEMPLES[LEVELS[i].temple].name;
    $('#intro-title').textContent = `${i + 1}. ${LEVELS[i].name}`;
    $('#intro-text').innerHTML = ''; $('#intro-motto').textContent = '';
    $('#intro-go').classList.add('hidden'); $('#intro-wait').classList.remove('hidden');
    show('intro');
  }
  $('#intro-go').onclick = () => {
    S.play('menu');
    if (mode === 'online') { conn.send({ t: 'ready', n: introLevel }); $('#intro-go').classList.add('hidden'); $('#intro-wait').classList.remove('hidden'); }
    else startLocal(introLevel);
  };

  function prepLevel(i) {
    cur = i; const def = LEVELS[i];
    theme = TEMPLES[def.temple].theme;
    winShown = false;
    $('#hud-name').textContent = `${i + 1}. ${def.name}`;
    $('#pause-hint').textContent = def.hint || '';
    hudCache = {};
    toast(def.hint, 5);
  }
  function startLocal(i) { mode = 'local'; prepLevel(i); g = E.load(LEVELS[i]); show('game'); }
  function startOnline(i, sid) {
    prepLevel(i);
    sess = new Net.Session(LEVELS[i], myRole, sid, conn);
    g = sess.g;
    for (const k in keys) keys[k] = false;
    show('game');
  }
  function stopSession() { sess = null; }
  function restart() {
    if (mode === 'online') { if (sess) sess.restartReq = true; if (screen === 'pause') show('game'); return; }
    if (g) { startLocal(cur); hideToast(); }
  }
  function toast(text, secs) {
    if (!text) return;
    const t = $('#toast'); t.textContent = text; t.classList.remove('hidden'); toastT = secs * 60;
  }
  function hideToast() { $('#toast').classList.add('hidden'); toastT = 0; }

  $('#btn-restart').onclick = () => restart();
  $('#btn-pause').onclick = () => { if (screen === 'game') show('pause'); };
  $('#p-resume').onclick = () => show('game');
  $('#p-restart').onclick = () => restart();
  $('#p-menu').onclick = () => {
    if (mode === 'online') { conn.send({ t: 'menu' }); stopSession(); g = null; show('select'); }
    else { g = null; show('select'); }
  };
  $('#w-next').onclick = () => { if (cur + 1 < LEVELS.length) requestLevel(cur + 1); else { g = null; stopSession(); show('select'); } };
  $('#w-retry').onclick = () => requestLevel(cur);
  $('#w-menu').onclick = () => { g = null; stopSession(); show('select'); };

  function onWin(gw) {
    const r = E.result(gw);
    const prev = save.best[cur];
    if (!prev || RANKV[r.rank] > RANKV[prev.rank] || (r.rank === prev.rank && r.secs < prev.secs)) save.best[cur] = { rank: r.rank, secs: +r.secs.toFixed(1) };
    persist();
    const rk = $('#win-rank'); rk.textContent = r.rank; rk.className = 'rank ' + r.rank;
    $('#win-time').textContent = fmt(r.secs);
    $('#win-gems').textContent = `${r.gotF + r.gotW}/${gw.totalGems.f + gw.totalGems.w}`;
    $('#win-par').textContent = fmt(LEVELS[cur].par);
    const last = cur + 1 === LEVELS.length;
    $('#w-next').textContent = last ? 'Volver a los templos' : 'Siguiente nivel';
    const epi = $('#win-epi'); epi.textContent = last ? EPILOGUE : ''; epi.classList.toggle('hidden', !last);
    $('#scr-win h2').textContent = last ? '¡El Corazón late de nuevo!' : '¡Nivel superado!';
    S.play('win');
    show('win');
  }
  const fmt = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  // ---------------------------------------------------------------- en línea: salas
  const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => Array.from({ length: 5 }, () => CODE_CH[Math.floor(Math.random() * CODE_CH.length)]).join('');
  function joinRoom(code, want) {
    leaveRoom();
    mode = 'online'; roomCode = code; myRole = want; peerOn = false;
    $('#room-code').textContent = code;
    $('#room-role').textContent = '';
    setRoomStatus('Conectando…');
    show('room');
    try { history.replaceState(null, '', '?sala=' + code); } catch (e) { }
    conn = new Net.Conn(code, want, {
      onMsg: onNetMsg,
      onCompact: d => { if (sess) { sess.onCompact(d); pumpHidden(); } },
      onDirect: on => {
        $('#room-direct').textContent = on ? '⚡ Conexión directa entre ustedes' : '';
        if (on) toast('⚡ Conexión directa establecida', 2);
      },
      onFull: () => { alert('Esa sala ya tiene 2 jugadores.'); leaveRoom(); show('online'); },
      onStatus: st => { if (st === 'reconectando') toast('Reconectando…', 3); else { toast('Se perdió la conexión con la sala.', 5); } }
    });
  }
  function leaveRoom() {
    if (conn) conn.close();
    conn = null; sess = null; peerOn = false;
    if (mode === 'online') { g = null; mode = 'local'; }
    try { if (location.search.includes('sala=')) history.replaceState(null, '', location.pathname); } catch (e) { }
  }
  function setRoomStatus(txt, waiting = true) { $('#room-status').innerHTML = (waiting ? '<span class="spin"></span>' : '') + txt; }
  function onNetMsg(m) {
    switch (m.t) {
      case 'hello':
        myRole = m.role;
        $('#room-role').innerHTML = `Tú eres <b class="${myRole === 'f' ? 't-fire' : 't-water'}">${myRole === 'f' ? 'Chispa' : 'Marea'}</b>`
          + (m.colo ? `<br><small class="srv">Servidor de la sala: ${m.colo}${m.you ? ' · tu conexión entra por ' + m.you : ''}</small>` : '');
        serverInfo = m.colo ? `Servidor ${m.colo}` : '';
        hudCache.youColo = m.you || '';
        peerOn = m.peer;
        if (peerOn) { toast('¡Conectados! Elijan un nivel.', 3); show('select'); }
        else setRoomStatus('Esperando a tu compañero… pásale el código o el enlace.');
        break;
      case 'peer':
        peerOn = m.on;
        if (m.on) { S.play('gem_w'); toast('¡Tu compañero entró a la sala!', 3); if (screen === 'room') show('select'); }
        else {
          toast('Tu compañero se desconectó. Esperando que vuelva…', 5);
          stopSession(); g = null; show('room'); setRoomStatus('Tu compañero salió. Esperando que vuelva…');
        }
        break;
      case 'lvl': if (m.n >= 0 && m.n < LEVELS.length) { cur = m.n; showIntro(m.n); } break;
      case 'go': startOnline(m.n, m.s); break;
      case 'snap': if (sess) sess.onSnap(m); break;
      case 'menu': stopSession(); g = null; toast('Tu compañero volvió al menú.', 3); show('select'); break;
      case 'full': break;
    }
  }
  $('#new-f').onclick = () => { S.play('menu'); joinRoom(newCode(), 'f'); };
  $('#new-w').onclick = () => { S.play('menu'); joinRoom(newCode(), 'w'); };
  $('#join-go').onclick = () => {
    const c = $('#join-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length < 4) { $('#join-code').focus(); return; }
    S.play('menu'); joinRoom(c, 'w');
  };
  $('#join-code').addEventListener('keydown', e => { if (e.key === 'Enter') $('#join-go').click(); });
  $('#room-leave').onclick = () => { leaveRoom(); show('online'); };
  $('#room-copy').onclick = async () => {
    const link = location.origin + location.pathname + '?sala=' + roomCode;
    try { await navigator.clipboard.writeText(link); $('#room-copy').textContent = '¡Enlace copiado!'; }
    catch (e) { prompt('Copia este enlace:', link); }
    setTimeout(() => $('#room-copy').textContent = 'Copiar enlace de invitación', 2000);
  };

  // ---------------------------------------------------------------- entrada
  const KMAP = {
    ArrowLeft: ['f', 'l'], ArrowRight: ['f', 'r'], ArrowUp: ['f', 'j'],
    KeyA: ['w', 'l'], KeyD: ['w', 'r'], KeyW: ['w', 'j']
  };
  const keys = {}, touchKeys = { f: {}, w: {} };
  const input = { f: { l: false, r: false, j: false }, w: { l: false, r: false, j: false } };
  addEventListener('keydown', e => {
    S.init();
    if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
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
  function myInput() {   // en línea: flechas o WASD mueven a tu personaje
    readInput();
    const a = input.f, b = input.w;
    return { l: a.l || b.l, r: a.r || b.r, j: a.j || b.j };
  }

  // mandos táctiles multitáctiles
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  function updateTouch() {
    const on = screen === 'game' && (isTouch || save.touch);
    $('#touch').classList.toggle('hidden', !on);
    document.body.classList.toggle('touch', isTouch || save.touch);
    $('.pad-f').classList.toggle('hidden', mode === 'online' && myRole !== 'f');
    $('.pad-w').classList.toggle('hidden', mode === 'online' && myRole !== 'w');
    $('#rotate').classList.toggle('need', isTouch);
    requestAnimationFrame(resize);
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
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); acc = 0; }
  });

  // ---------------------------------------------------------------- tamaño del lienzo (solo al cambiar)
  let scale = 1;
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    scale = Math.max(0.5, Math.min(2, (rect.width / E.W) * dpr));
    const w = Math.round(E.W * scale), h = Math.round(E.H * scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);

  // ---------------------------------------------------------------- bucle principal (paso fijo de 60 Hz)
  const demo = E.load(LEVELS[0]);
  let last = performance.now(), acc = 0, hudCache = {};
  const setText = (sel, v) => { if (hudCache[sel] !== v) { hudCache[sel] = v; $(sel).textContent = v; } };
  // simulación a paso fijo; se llama desde el dibujo y también (pestaña oculta) desde la red
  const stepMs = 1000 / 60;
  function pump(now, maxSteps) {
    acc += Math.min(maxSteps * stepMs, Math.max(0, now - last)); last = now;
    let n = 0;
    while (acc >= stepMs && n < maxSteps) {
      acc -= stepMs; n++;
      const playing = screen === 'game' || screen === 'pause' || screen === 'win';
      if (mode === 'online' && sess && playing) {
        const adv = sess.tick(screen === 'game' ? myInput() : { l: false, r: false, j: false }, now);
        g = sess.g;
        if (adv) handleEvents(false);
        if (sess.conf.g.state === 'won' && !winShown) { winShown = true; const gw = sess.conf.g; setTimeout(() => onWin(gw), 300); }
      } else if (mode === 'local' && g && screen === 'game') {
        readInput();
        E.step(g, input);
        handleEvents(true);
      } else if (!g) demo.frame++;
      if (toastT > 0 && --toastT === 0) hideToast();
    }
    if (acc > stepMs * maxSteps) acc = 0;
    return n;
  }
  // con la pestaña oculta el navegador frena el dibujo: la partida en línea sigue avanzando igual
  const pumpHidden = () => { if (document.hidden && mode === 'online' && sess) pump(performance.now(), 90); };
  setInterval(pumpHidden, 200);
  let fps = 60, lastFrameAt = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    fps = fps * 0.95 + (1000 / Math.max(1, now - lastFrameAt)) * 0.05; lastFrameAt = now;
    const n = pump(now, 6);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const t0 = performance.now();
    if (g) {
      R.draw(ctx, g, theme);
      drawOverlay();
      const secs = g.time / 60;
      setText('#hud-time', fmt(secs));
      const over = secs > LEVELS[cur].par;
      if (hudCache.over !== over) { hudCache.over = over; $('#hud-time').classList.toggle('over', over); }
      setText('#hud-f', `${g.players[0].gems}/${g.totalGems.f}`);
      setText('#hud-w', `${g.players[1].gems}/${g.totalGems.w}`);
      if (mode === 'online' && conn) {
        const ms = Math.round(conn.rtt);
        setText('#hud-net', `● ${ms} ms · ${conn.direct ? 'directo' : (serverInfo || 'servidor')}`);
        const cls = ms < 90 ? '' : ms < 180 ? 'slow' : 'bad';
        if (hudCache.netc !== cls) { hudCache.netc = cls; $('#hud-net').className = cls; }
      }
    } else {
      R.draw(ctx, demo, 'forest');
    }
    const drawMs = performance.now() - t0;
    autoQuality(drawMs, n);
    if (diagOn) updateDiag(drawMs);
  }
  // panel de diagnóstico (tecla F2 o tocar el indicador de ping)
  let diagOn = false, diagT = 0;
  const toggleDiag = () => { diagOn = !diagOn; $('#diag').classList.toggle('hidden', !diagOn); };
  $('#hud-net').addEventListener('click', toggleDiag);
  addEventListener('keydown', e => { if (e.code === 'F2') { e.preventDefault(); toggleDiag(); } });
  function updateDiag(drawMs) {
    if (++diagT % 15) return;
    const L = [`FPS: ${fps.toFixed(0)}   ·   dibujo: ${drawMs.toFixed(1)} ms   ·   gráficos: ${R.quality === 'high' ? 'altos' : 'rápidos'}`];
    if (conn) {
      L.push(`Conexión: ${conn.direct ? 'DIRECTA' : 'por servidor'}   ·   ping servidor: ${Math.round(conn.wsRtt)} ms` + (conn.direct ? `   ·   ping directo: ${Math.round(conn.p2pRtt)} ms` : ''));
      if (serverInfo) L.push(serverInfo + (hudCache.youColo ? ' · tu red entra por ' + hudCache.youColo : ''));
    }
    if (sess) {
      const st = sess.stats;
      L.push(`Retardo: ${sess.delay} cuadros   ·   adelanto: ${sess.cur - sess.rl}   ·   correcciones: ${st.rollbacks}   ·   esperas: ${st.stalls}   ·   desincr.: ${st.desync}`);
    }
    $('#diag').textContent = L.join('\n');
  }
  // si el equipo tarda mucho en dibujar, se apaga la iluminación y el ambiente (y viceversa)
  let drawAvg = 6, slowFor = 0, fastFor = 0;
  function autoQuality(ms, steps) {
    if (save.quality && save.quality !== 'auto') { if (R.quality !== save.quality) R.setQuality(save.quality); return; }
    drawAvg = drawAvg * 0.95 + ms * 0.05;
    const behind = steps > 1;
    if (R.quality === 'high' && (drawAvg > 11 || behind)) { if (++slowFor > 90) { R.setQuality('low'); slowFor = 0; fastFor = 0; } }
    else slowFor = Math.max(0, slowFor - 1);
    if (R.quality === 'low' && drawAvg < 4 && !behind) { if (++fastFor > 600) { R.setQuality('high'); fastFor = 0; } }
  }
  function handleEvents(local) {
    for (const ev of g.events) {
      if (!ev.startsWith('land')) S.play(ev);
      if (ev === 'die') {
        const p = g.players.find(q => q.id === g.deadWho);
        R.burst(p.x + p.w / 2, p.y + p.h / 2, p.id === 'f' ? '#ff9a3a' : '#6fc3ff', 40);
        R.burst(p.x + p.w / 2, p.y + p.h / 2, '#dddddd', 15);
      }
      if (ev.startsWith('gem')) { const p = g.players.find(q => q.id === ev.slice(4)); R.burst(p.x + p.w / 2, p.y + 6, ev === 'gem_f' ? '#ff6b6b' : '#7fc0ff', 12); }
      if (ev === 'portal') { for (const p of g.players) R.burst(p.x + p.w / 2, p.y + p.h / 2, '#d9b3ff', 6); }
    }
    if (!local) return;
    if (g.state === 'dead' && g.deadTimer > 75) restart();
    if (g.state === 'won' && !winShown) { winShown = true; const gw = g; setTimeout(() => onWin(gw), 300); }
  }
  const WHY = {
    f: { water: 'Chispa se apagó en el agua', acid: 'Chispa cayó en el ácido' },
    w: { lava: 'Marea se evaporó en la lava', acid: 'Marea cayó en el ácido' }
  };
  function drawOverlay() {
    if (mode === 'online' && sess && sess.stalledFor > 20 && g.state !== 'dead') {
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(E.W / 2 - 190, 70, 380, 44);
      ctx.fillStyle = '#ffe9b0'; ctx.textAlign = 'center'; ctx.font = 'bold 18px Trebuchet MS, sans-serif';
      ctx.fillText('Esperando a tu compañero…', E.W / 2, 98);
    }
    if (g.state === 'dead') {
      const a = Math.min(0.55, g.deadTimer / 40);
      ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fillRect(0, 0, E.W, E.H);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 34px Trebuchet MS, sans-serif';
      ctx.fillText((WHY[g.deadWho] || {})[g.deadWhy] || '¡Oh no!', E.W / 2, E.H / 2 - 10);
      ctx.font = '20px Trebuchet MS, sans-serif'; ctx.fillStyle = '#ccc';
      ctx.fillText('Juntos otra vez, desde el inicio…', E.W / 2, E.H / 2 + 26);
    }
  }

  // ---------------------------------------------------------------- arranque
  const qp = new URLSearchParams(location.search);
  show('title');
  resize();
  if (qp.get('sala')) {
    const c = qp.get('sala').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length >= 4) joinRoom(c, qp.get('pj') === 'f' ? 'f' : 'w');
  } else if (qp.get('nivel')) {
    const n = Math.max(1, Math.min(LEVELS.length, +qp.get('nivel'))) - 1;
    startLocal(n); if (qp.has('sinpista')) hideToast();
  }
  window.__cym = { get g() { return g; }, get sess() { return sess; }, get conn() { return conn; }, get screen() { return screen; }, startLocal, LEVELS, keys };
  requestAnimationFrame(frame);
})();
