/* Chispa y Marea — motor del juego (lógica pura, sin DOM).
   Funciona en el navegador (window.Engine) y en Node (module.exports) para pruebas. */
(function (root) {
  'use strict';
  const T = 30, COLS = 32, ROWS = 22, W = T * COLS, H = T * ROWS;
  const PW = 22, PH = 34, BOX = 28;
  const G = 0.55, JUMP = 9.6, MAXFALL = 10, POOLD = 10, STEP = 10;
  const CH = {
    f: { max: 3.3, acc: 0.8, iceMax: 4.9, iceAcc: 0.32 },  // Chispa: rápido en hielo
    w: { max: 3.3, acc: 0.8, iceMax: 2.2, iceAcc: 0.12 }   // Marea: lenta en hielo
  };
  const DIRS = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
  const REFLECT = {
    '/': { R: 'U', U: 'R', L: 'D', D: 'L' },
    '\\': { R: 'D', D: 'R', L: 'U', U: 'L' }
  };

  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const isPool = ch => ch === 'L' || ch === 'W' || ch === 'G';

  // ---------------------------------------------------------------- carga
  function load(def) {
    const g = {
      def, frame: 0, time: 0, state: 'play', deadTimer: 0, winTimer: 0, events: [],
      tiles: [], frozen: {}, players: [], boxes: [], plats: [], buttons: [], levers: [],
      sensors: [], emitters: [], mirrors: [], fans: [], portals: [], freezes: [],
      gems: [], doors: {}, trig: {}, beams: []
    };
    for (let r = 0; r < ROWS; r++) g.tiles.push((def.map[r] || '').padEnd(COLS, '.').split('').slice(0, COLS));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const ch = g.tiles[r][c];
      if (ch === '1' || ch === '2') {
        const id = ch === '1' ? 'f' : 'w';
        g.players.push(mkPlayer(id, c * T + (T - PW) / 2, (r + 1) * T - PH));
        g.tiles[r][c] = '.';
      } else if (ch === 'r' || ch === 'b') {
        g.gems.push({ kind: ch === 'r' ? 'f' : 'w', x: c * T + 15, y: r * T + 15, got: false });
        g.tiles[r][c] = '.';
      } else if (ch === 'F' || ch === 'M') {
        g.doors[ch === 'F' ? 'f' : 'w'] = { x: c * T, y: (r - 1) * T, w: T, h: 2 * T, open: 0 };
        g.tiles[r][c] = '.';
      }
    }
    g.players.sort((a, b) => (a.id === 'f' ? -1 : 1));
    for (const e of def.ents || []) addEnt(g, e);
    g.totalGems = { f: g.gems.filter(x => x.kind === 'f').length, w: g.gems.filter(x => x.kind === 'w').length };
    return g;
  }

  function mkPlayer(id, x, y) {
    return { kind: 'player', id, x, y, w: PW, h: PH, vx: 0, vy: 0, onGround: false, onIce: false,
      coyote: 0, jcool: 0, face: 1, alive: true, atDoor: false, portalLock: null, pushing: 0, gems: 0, anim: 0 };
  }

  function addEnt(g, e) {
    const on = e.on ? (Array.isArray(e.on) ? e.on : [e.on]) : null;
    const base = { on, logic: e.logic || 'or', invert: !!e.invert, cycle: e.cycle || null, phase: e.phase || 0, color: e.color };
    switch (e.type) {
      case 'plat': {
        const p = Object.assign({ kind: 'plat', x: e.x * T, y: e.y * T, w: (e.w || 1) * T, h: (e.h || 1) * T,
          ax: e.x * T, ay: e.y * T, bx: (e.x + e.to[0]) * T, by: (e.y + e.to[1]) * T, speed: e.speed || 2,
          style: e.style || (e.h > e.w ? 'gate' : 'lift') }, base);
        g.plats.push(p); break;
      }
      case 'box': g.boxes.push({ kind: 'box', x: e.x * T + (T - BOX) / 2, y: (e.y + 1) * T - BOX, w: BOX, h: BOX,
        vx: 0, vy: 0, onGround: false, portalLock: null, sx: e.x, sy: e.y }); break;
      case 'button': g.buttons.push({ id: e.id, c: e.x, r: e.y, x: e.x * T + 2, y: e.y * T + T - 7, w: T - 4, h: 7,
        pressed: false, color: e.color, depth: 0 }); g.trig[e.id] = false; break;
      case 'lever': g.levers.push({ id: e.id, c: e.x, r: e.y, x: e.x * T + 4, y: e.y * T + 8, w: T - 8, h: T - 8,
        state: !!e.start, color: e.color, ang: e.start ? 1 : -1 }); g.trig[e.id] = !!e.start; break;
      case 'sensor': g.sensors.push({ id: e.id, c: e.x, r: e.y, hit: false, color: e.color }); g.trig[e.id] = false; break;
      case 'light': g.emitters.push(Object.assign({ c: e.x, r: e.y, dir: e.dir || 'R' }, base)); break;
      case 'mirror': g.mirrors.push(Object.assign({ c: e.x, r: e.y, states: e.states || ['/', '/'], orient: (e.states || ['/'])[0], rot: 0 }, base)); break;
      case 'fan': g.fans.push(Object.assign({ c: e.x, r: e.y, wt: e.w || 1, ht: e.h || 5, power: e.power || 1.15,
        area: { x: e.x * T, y: (e.y + 1 - (e.h || 5)) * T, w: (e.w || 1) * T, h: (e.h || 5) * T }, act: false }, base)); break;
      case 'portal': g.portals.push({ id: e.id, pair: e.pair, c: e.x, r: e.y, color: e.color || '#c58cff',
        x: e.x * T + 3, y: (e.y - 1) * T, w: T - 6, h: 2 * T }); break;
      case 'freeze': g.freezes.push(Object.assign({ c: e.x, r: e.y, wt: e.w || 1, act: false }, base)); break;
    }
  }

  // ---------------------------------------------------------------- activación
  function srcVal(g, ent) {
    if (!ent.on) return true;
    const vals = ent.on.map(id => !!g.trig[id]);
    if (ent.logic === 'and') return vals.every(Boolean);
    if (ent.logic === 'xor') return vals.reduce((a, b) => a !== b, false);
    return vals.some(Boolean);
  }
  function active(g, ent) {
    let v = srcVal(g, ent);
    if (ent.invert) v = !v;
    if (ent.cycle) {
      const [on, off] = ent.cycle, per = on + off;
      v = v && ((g.frame + (ent.phase || 0)) % per) < on;
    }
    return v;
  }

  // ---------------------------------------------------------------- geometría
  function tileAt(g, c, r) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return '#';
    return g.tiles[r][c];
  }
  function tileRect(g, c, r) {
    const ch = tileAt(g, c, r);
    if (ch === '#' || ch === 'I') return { x: c * T, y: r * T, w: T, h: T, ch };
    if (isPool(ch)) return { x: c * T, y: r * T + POOLD, w: T, h: T - POOLD, ch };
    return null;
  }
  function solids(g, rect, self, opts) {
    const out = [];
    const c1 = Math.floor(rect.x / T), c2 = Math.floor((rect.x + rect.w - 0.001) / T);
    const r1 = Math.floor(rect.y / T), r2 = Math.floor((rect.y + rect.h - 0.001) / T);
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
      const tr = tileRect(g, c, r);
      if (tr && overlap(rect, tr)) out.push(tr);
    }
    for (const p of g.plats) if (p !== (opts && opts.skip) && overlap(rect, p)) out.push(p);
    if (!(self && self.kind === 'box' && opts && opts.noBoxes))
      for (const b of g.boxes) if (b !== self && overlap(rect, b)) out.push(b);
    return out;
  }

  function moveBodyX(g, b, dx, opts) {
    if (!dx) return true;
    const ox = b.x;
    b.x += dx;
    const hits = solids(g, b, b, opts).filter(h => dx > 0 ? h.x >= ox + b.w - 0.01 : h.x + h.w <= ox + 0.01);
    if (!hits.length) return true;
    if (b.kind === 'player' && b.onGround) {           // subir escalones pequeños
      const oy = b.y;
      for (let s = 1; s <= STEP; s++) { b.y = oy - s; if (!solids(g, b, b, opts).length) return true; }
      b.y = oy;
    }
    if (dx > 0) b.x = Math.min(...hits.map(h => h.x)) - b.w;
    else b.x = Math.max(...hits.map(h => h.x + h.w));
    if ((dx > 0 && b.x < ox) || (dx < 0 && b.x > ox)) b.x = ox;
    b.vx = 0;
    return false;
  }
  function moveBodyY(g, b, dy, opts) {
    if (!dy) return true;
    const oy = b.y;
    b.y += dy;
    const hits = solids(g, b, b, opts).filter(h => dy > 0 ? h.y >= oy + b.h - 0.01 : h.y + h.h <= oy + 0.01);
    if (!hits.length) return true;
    if (dy > 0) { b.y = Math.min(...hits.map(h => h.y)) - b.h; b.onGround = true; }
    else b.y = Math.max(...hits.map(h => h.y + h.h));
    b.vy = 0;
    return false;
  }

  // ---------------------------------------------------------------- luz
  function blockedCell(g, c, r) {
    const ch = tileAt(g, c, r);
    if (ch === '#' || ch === 'I' || isPool(ch)) return true;
    const px = c * T + 15, py = r * T + 15;
    const pt = { x: px - 1, y: py - 1, w: 2, h: 2 };
    for (const p of g.plats) if (overlap(pt, p)) return true;
    for (const b of g.boxes) if (overlap(pt, b)) return true;
    return false;
  }
  function computeLight(g) {
    g.beams = [];
    for (const s of g.sensors) s.hit = false;
    for (const m of g.mirrors) m.orient = m.states[active(g, m) && m.on ? 1 : 0];
    for (const e of g.emitters) {
      e.act = active(g, e);
      if (!e.act) continue;
      let c = e.c, r = e.r, d = e.dir;
      const pts = [[c * T + 15, r * T + 15]];
      for (let i = 0; i < 200; i++) {
        const [dc, dr] = DIRS[d];
        c += dc; r += dr;
        const cx = c * T + 15, cy = r * T + 15;
        if (blockedCell(g, c, r)) {
          // cortar en el borde del obstáculo
          let ex = cx - dc * 15, ey = cy - dr * 15;
          const pt = { x: cx - 1, y: cy - 1, w: 2, h: 2 };
          for (const o of g.plats.concat(g.boxes)) if (overlap(pt, o)) {
            if (dc > 0) ex = Math.max(cx - 15, o.x); if (dc < 0) ex = Math.min(cx + 15, o.x + o.w);
            if (dr > 0) ey = Math.max(cy - 15, o.y); if (dr < 0) ey = Math.min(cy + 15, o.y + o.h);
          }
          pts.push([ex, ey]); break;
        }
        const m = g.mirrors.find(m => m.c === c && m.r === r);
        if (m) { pts.push([cx, cy]); d = REFLECT[m.orient][d]; continue; }
        const s = g.sensors.find(s => s.c === c && s.r === r);
        if (s) { s.hit = true; pts.push([cx, cy]); break; }
        if (i === 199) pts.push([cx, cy]);
      }
      g.beams.push({ pts, color: e.color || '#fff6c8' });
    }
    for (const s of g.sensors) g.trig[s.id] = s.hit;
  }

  // ---------------------------------------------------------------- interruptores
  function bodies(g) { return g.players.filter(p => p.alive).concat(g.boxes); }
  function updateTriggers(g) {
    const bs = bodies(g);
    for (const b of g.buttons) {
      const zone = { x: b.x, y: b.r * T + T - 10, w: b.w, h: 12 };
      const was = b.pressed;
      b.pressed = bs.some(o => overlap(o, zone) && o.y + o.h <= b.r * T + T + 1.5);
      b.depth += ((b.pressed ? 1 : 0) - b.depth) * 0.3;
      if (b.pressed !== was) g.events.push(b.pressed ? 'click' : 'unclick');
      g.trig[b.id] = b.pressed;
    }
    for (const l of g.levers) {
      for (const p of g.players) {
        if (!p.alive || !overlap(p, l)) continue;
        if (p.vx > 0.4 && !l.state) { l.state = true; g.events.push('lever'); }
        else if (p.vx < -0.4 && l.state) { l.state = false; g.events.push('lever'); }
      }
      l.ang += ((l.state ? 1 : -1) - l.ang) * 0.3;
      g.trig[l.id] = l.state;
    }
  }

  // ---------------------------------------------------------------- plataformas
  function updatePlat(g, p) {
    const act = active(g, p);
    p.act = act;
    const tx = act ? p.bx : p.ax, ty = act ? p.by : p.ay;
    let dx = tx - p.x, dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.01) { p.x = tx; p.y = ty; p.mvx = p.mvy = 0; return; }
    const s = Math.min(p.speed, d);
    dx = dx / d * s; dy = dy / d * s;
    const bs = bodies(g);
    const riders = bs.filter(b => Math.abs(b.y + b.h - p.y) < 1.6 && b.x + b.w > p.x + 0.5 && b.x < p.x + p.w - 0.5);
    const saved = bs.map(b => [b, b.x, b.y]);
    const restore = () => { for (const [b, x, y] of saved) { b.x = x; b.y = y; } };
    // subir: mover primero a los pasajeros
    if (dy < 0) for (const b of riders) {
      if (!moveBodyY(g, b, dy, { skip: p })) { restore(); p.mvx = p.mvy = 0; return; }
    }
    const ox = p.x, oy = p.y;
    p.x += dx; p.y += dy;
    // empujar a quien no viaja encima
    for (const b of bs) {
      if (riders.includes(b) || !overlap(b, p)) continue;
      if (Math.abs(dy) >= Math.abs(dx)) b.y = dy < 0 ? p.y - b.h : p.y + p.h;
      else b.x = dx > 0 ? p.x + p.w : p.x - b.w;
      if (solids(g, b, b).length) { p.x = ox; p.y = oy; restore(); p.mvx = p.mvy = 0; return; }
    }
    if (dy > 0) for (const b of riders) moveBodyY(g, b, dy + 0.01);
    if (dx) for (const b of riders) moveBodyX(g, b, dx);
    p.mvx = dx; p.mvy = dy;
  }

  // ---------------------------------------------------------------- cuerpos
  function feetTiles(g, b) {
    const y = b.y + b.h + 1;
    const r = Math.floor(y / T);
    const out = [];
    for (let c = Math.floor((b.x + 3) / T); c <= Math.floor((b.x + b.w - 3) / T); c++) {
      const ch = tileAt(g, c, r);
      const top = isPool(ch) ? r * T + POOLD : r * T;
      if (Math.abs(top - (b.y + b.h)) < 2) out.push(frozenAt(g, c, r) ? 'I' : ch);
    }
    return out;
  }
  function frozenAt(g, c, r) { return !!g.frozen[c + ',' + r]; }

  function applyFans(g, b) {
    for (const f of g.fans) if (f.act && overlap(b, f.area)) {
      b.vy -= f.power;
      if (b.vy < -6) b.vy = -6;
      b.inFan = true;
    }
  }

  function updatePlayer(g, p, inp) {
    if (!p.alive) return;
    const c = CH[p.id];
    const ice = p.onIce && p.onGround;
    const max = ice ? c.iceMax : c.max;
    const acc = ice ? c.iceAcc : (p.onGround ? c.acc : 0.55);
    const dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
    if (dir) {
      p.face = dir;
      const prev = p.vx;
      p.vx += dir * acc;
      const lim = p.pushing > 0 ? Math.min(max, 2.1) : max;
      if (Math.abs(p.vx) > lim) {
        const decay = p.onGround ? (ice ? 0.03 : 0.35) : 0.03;   // en el aire se conserva el impulso
        p.vx = Math.sign(p.vx) * Math.max(lim, Math.abs(prev) - decay);
      }
    } else {
      p.vx *= ice ? 0.975 : (p.onGround ? 0.5 : 0.86);
      if (Math.abs(p.vx) < 0.05) p.vx = 0;
    }
    if (p.jcool > 0) p.jcool--;
    if (inp.j && p.coyote > 0 && p.jcool === 0) {
      p.vy = -JUMP; p.coyote = 0; p.jcool = 12; p.onGround = false; g.events.push('jump_' + p.id);
    }
    p.inFan = false;
    p.vy += G;
    applyFans(g, p);
    if (p.vy > MAXFALL) p.vy = MAXFALL;

    // empujar cajas
    p.pushing = Math.max(0, p.pushing - 1);
    if (p.vx) {
      const probe = { x: p.x + p.vx, y: p.y, w: p.w, h: p.h };
      for (const bx of g.boxes) {
        if (overlap(probe, bx) && !overlap(p, bx) && p.y + p.h > bx.y + 4 && p.y < bx.y + bx.h - 4) {
          moveBodyX(g, bx, p.vx);
          p.pushing = 3;
        }
      }
    }
    moveBodyX(g, p, p.vx);
    const wasGround = p.onGround;
    p.onGround = false;
    moveBodyY(g, p, p.vy);
    if (p.onGround && !wasGround && p.vy === 0) g.events.push('land_' + p.id);
    const ft = p.onGround ? feetTiles(g, p) : [];
    p.onIce = ft.includes('I');
    p.coyote = p.onGround ? 6 : Math.max(0, p.coyote - 1);
    if (p.onGround && p.vy > 0) p.vy = 0;
    p.anim += Math.abs(p.vx) * 0.15;
  }

  function updateBox(g, b) {
    b.vy += G;
    b.inFan = false;
    applyFans(g, b);
    if (b.vy > MAXFALL) b.vy = MAXFALL;
    b.onGround = false;
    moveBodyY(g, b, b.vy);
    if (b.onGround) b.vy = 0;
  }

  // ---------------------------------------------------------------- peligros y objetos
  function poolUnder(g, p) {
    const fy = p.y + p.h;
    const r = Math.floor((fy - 1) / T);
    for (let c = Math.floor((p.x + 5) / T); c <= Math.floor((p.x + p.w - 5) / T); c++) {
      const ch = tileAt(g, c, r);
      if (isPool(ch) && fy >= r * T + 6 && !frozenAt(g, c, r)) return ch;
    }
    return null;
  }
  function kill(g, p, why) {
    if (!p.alive) return;
    p.alive = false;
    g.state = 'dead'; g.deadTimer = 0; g.deadWho = p.id; g.deadWhy = why;
    g.events.push('die');
  }

  function teleport(g, b) {
    let inside = null;
    for (const pt of g.portals) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx > pt.x && cx < pt.x + pt.w && cy > pt.y && cy < pt.y + pt.h) inside = pt;
    }
    if (!inside) { b.portalLock = null; return; }
    if (b.portalLock === inside.id) return;
    const dst = g.portals.find(q => q.id === inside.pair);
    if (!dst) return;
    const nx = dst.x + dst.w / 2 - b.w / 2, ny = dst.y + dst.h - b.h;
    const test = { x: nx, y: ny, w: b.w, h: b.h };
    if (solids(g, test, b).length) return;
    b.x = nx; b.y = ny; b.portalLock = dst.id;
    g.events.push('portal');
  }

  // ---------------------------------------------------------------- paso
  function step(g, input) {
    g.events = [];
    if (g.state === 'won') return;
    g.frame++;
    if (g.state === 'play') g.time++;
    // hielo creado por luz o interruptores
    for (const fz of g.freezes) {
      fz.act = active(g, fz);
      for (let c = fz.c; c < fz.c + fz.wt; c++) {
        if (tileAt(g, c, fz.r) !== 'W') continue;
        const k = c + ',' + fz.r;
        if (fz.act) g.frozen[k] = true;
        else if (g.frozen[k]) {
          // no derretir si hay alguien encima de ese tramo... sí se derrite: es la regla
          delete g.frozen[k];
        }
      }
    }
    computeLight(g);
    updateTriggers(g);
    for (const f of g.fans) f.act = active(g, f);
    for (const p of g.plats) updatePlat(g, p);
    if (g.state === 'play') {
      for (const p of g.players) updatePlayer(g, p, input[p.id] || {});
    } else if (g.state === 'dead') {
      g.deadTimer++;
    }
    for (const b of g.boxes) updateBox(g, b);
    for (const b of bodies(g)) teleport(g, b);
    if (g.state !== 'play') return;
    for (const p of g.players) {
      const pool = poolUnder(g, p);
      if (pool === 'G') kill(g, p, 'acid');
      else if (pool === 'W' && p.id === 'f') kill(g, p, 'water');
      else if (pool === 'L' && p.id === 'w') kill(g, p, 'lava');
      if (!p.alive) return;
      for (const gm of g.gems) {
        if (gm.got || gm.kind !== p.id) continue;
        const nx = Math.max(p.x, Math.min(gm.x, p.x + p.w)), ny = Math.max(p.y, Math.min(gm.y, p.y + p.h));
        if ((nx - gm.x) * (nx - gm.x) + (ny - gm.y) * (ny - gm.y) < 121) { gm.got = true; p.gems++; g.events.push('gem_' + p.id); }
      }
      const d = g.doors[p.id];
      const cx = p.x + p.w / 2;
      p.atDoor = !!d && p.onGround && cx > d.x + 3 && cx < d.x + d.w - 3 && Math.abs(p.y + p.h - (d.y + d.h)) < 4;
    }
    for (const id of ['f', 'w']) { const d = g.doors[id]; if (d) { const p = g.players.find(q => q.id === id); d.open += ((p && p.atDoor ? 1 : 0) - d.open) * 0.15; } }
    if (g.players.every(p => p.atDoor)) {
      g.winTimer++;
      if (g.winTimer > 24) { g.state = 'won'; g.events.push('win'); }
    } else g.winTimer = 0;
  }

  function result(g) {
    const secs = g.time / 60;
    const gotF = g.players.find(p => p.id === 'f').gems, gotW = g.players.find(p => p.id === 'w').gems;
    const allGems = gotF === g.totalGems.f && gotW === g.totalGems.w;
    const fast = secs <= g.def.par;
    const rank = allGems && fast ? 'A' : (allGems || fast ? 'B' : 'C');
    return { secs, gotF, gotW, allGems, fast, rank };
  }

  // ---------------------------------------------------------------- red: copia y huella del estado
  function clone(g) {
    const { def, tiles, events, beams, ...rest } = g;
    const c = structuredClone(rest);
    c.def = def; c.tiles = tiles; c.events = []; c.beams = beams;
    return c;
  }
  function serialize(g) { const { def, tiles, events, beams, ...rest } = g; return JSON.stringify(rest); }
  function deserialize(json, def) { const c = JSON.parse(json); const base = load(def); c.def = def; c.tiles = base.tiles; c.events = []; c.beams = []; return c; }
  function hash(g) {
    let h = 2166136261 >>> 0;
    const mix = v => { h ^= (Math.round(v * 64) | 0); h = Math.imul(h, 16777619) >>> 0; };
    for (const p of g.players) { mix(p.x); mix(p.y); mix(p.vx); mix(p.vy); mix(p.gems); mix(p.alive ? 1 : 0); }
    for (const b of g.boxes) { mix(b.x); mix(b.y); }
    for (const p of g.plats) { mix(p.x); mix(p.y); }
    for (const l of g.levers) mix(l.state ? 1 : 0);
    mix(g.time); mix(g.state.length);
    return h;
  }

  const Engine = { T, COLS, ROWS, W, H, PW, PH, POOLD, load, step, result, tileAt, frozenAt, active, isPool, clone, serialize, deserialize, hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
