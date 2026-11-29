/* Chispa y Marea — juego en línea.
   Netcode determinista con ROLLBACK (como los juegos de pelea en línea):
   - Los dos navegadores simulan exactamente el mismo juego; por la red solo viajan las teclas.
   - Tu personaje responde al instante; lo que hace tu compañero se PREDICE y, cuando llega
     su entrada real, se corrige re-simulando unos cuadros (normalmente invisible).
   - Solo se envían mensajes cuando cambia una tecla, más un latido cada 4 cuadros.
   - Cada 2 s se compara una huella del estado; si alguna vez difieren, Chispa (anfitrión)
     envía el estado y se re-sincroniza solo. */
(function (root) {
  'use strict';
  const E = root.Engine;
  const DELAY = 2;        // cuadros de retardo local (33 ms): reduce correcciones casi sin notarse
  const MAXPRED = 20;     // máximo de cuadros de predicción antes de esperar al otro
  const HB = 4;           // latido cada 4 cuadros si no hay cambios
  const enc = i => (i.l ? 1 : 0) | (i.r ? 2 : 0) | (i.j ? 4 : 0);
  const dec = b => ({ l: !!(b & 1), r: !!(b & 2), j: !!(b & 4) });
  const LAG = +(new URLSearchParams(location.search).get('lag') || 0);   // latencia simulada para pruebas

  // ------------------------------------------------------------------ conexión
  class Conn {
    constructor(code, want, handlers) {
      this.code = code; this.want = want; this.h = handlers;
      this.rtt = 60; this.samples = []; this.role = null; this.closedByUser = false; this.tries = 0;
      this.open();
    }
    open() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = this.ws = new WebSocket(`${proto}://${location.host}/api/sala/${this.code}?pj=${this.want}`);
      ws.onopen = () => { this.tries = 0; this.ping(); };
      ws.onmessage = ev => { if (LAG) setTimeout(() => this.recv(ev.data), LAG / 2); else this.recv(ev.data); };
      ws.onclose = ev => {
        clearInterval(this.pingT);
        if (this.closedByUser) return;
        if (ev.code === 4000) { this.h.onFull && this.h.onFull(); return; }
        if (this.tries < 6) { this.tries++; this.h.onStatus && this.h.onStatus('reconectando'); setTimeout(() => this.open(), 400 * this.tries); }
        else this.h.onStatus && this.h.onStatus('caido');
      };
      clearInterval(this.pingT);
      this.pingT = setInterval(() => this.ping(), 1500);
    }
    ping() { this.pingAt = performance.now(); this.raw('{"t":"ping"}'); }
    raw(s) {
      if (!this.ws || this.ws.readyState !== 1) return;
      if (LAG) setTimeout(() => { try { this.ws.send(s); } catch (e) { } }, LAG / 2); else this.ws.send(s);
    }
    send(obj) { this.raw(JSON.stringify(obj)); }
    recv(data) {
      if (data === '{"t":"pong"}') { this.sample(performance.now() - this.pingAt); return; }
      const c = data.charCodeAt(0);
      if (c === 105 || c === 104) { this.h.onCompact && this.h.onCompact(data); return; }   // 'i' / 'h'
      let m; try { m = JSON.parse(data); } catch (e) { return; }
      if (m.t === 'hello') { this.role = m.role; this.want = m.role; }
      if (m.t === 'pong') { this.sample(performance.now() - this.pingAt); return; }
      this.h.onMsg && this.h.onMsg(m);
    }
    // latencia = mínimo de las últimas mediciones (filtra pausas del navegador)
    sample(ms) { this.samples.push(ms); if (this.samples.length > 6) this.samples.shift(); this.rtt = Math.min(...this.samples); }
    close() { this.closedByUser = true; clearInterval(this.pingT); try { this.ws.close(1000); } catch (e) { } }
  }

  // ------------------------------------------------------------------ sesión de juego (un nivel)
  class Session {
    constructor(def, me, sid, conn) {
      this.def = def; this.me = me; this.sid = sid; this.conn = conn;
      this.conf = { g: E.load(def) }; this.confF = 0;     // estado confirmado (ambas entradas conocidas)
      this.pred = { g: E.load(def) }; this.cur = 0;       // estado mostrado (con predicción)
      this.loc = []; this.rem = []; this.used = [];
      for (let f = 0; f < DELAY; f++) { this.loc[f] = 0; this.rem[f] = 0; }
      this.locT = DELAY - 1; this.rl = DELAY - 1; this.lastSentT = DELAY - 1;
      this.lastBits = 0; this.remBits = 0; this.changes = [];
      this.dirty = false; this.remoteCur = 0; this.remoteAt = performance.now();
      this.myHash = new Map(); this.theirHash = new Map(); this.snaps = new Map();
      this.restartReq = false; this.yieldN = 0;
      this.stats = { rollbacks: 0, resim: 0, stalls: 0, desync: 0 };
    }
    stepWrapped(S, bLocal, bRemote) {
      const bF = this.me === 'f' ? bLocal : bRemote, bW = this.me === 'f' ? bRemote : bLocal;
      if ((bF | bW) & 8) { S.g = E.load(this.def); return; }               // reinicio pedido por alguien
      E.step(S.g, { f: dec(bF), w: dec(bW) });
      if (S.g.state === 'dead' && S.g.deadTimer > 75) S.g = E.load(this.def);  // reinicio tras morir
    }
    // un cuadro de 1/60 s; devuelve true si el juego avanzó
    tick(raw, now) {
      if (this.cur - this.rl > MAXPRED) { this.stats.stalls++; this.flush(true); return false; }
      // sincronía de reloj: si voy adelantado, cedo un cuadro de vez en cuando
      const remoteEst = this.remoteCur + (now - this.remoteAt) / 16.667;
      if (this.cur - remoteEst > 2.5 && (++this.yieldN % 3 === 0)) { this.flush(false); return false; }
      let bits = enc(raw);
      if (this.restartReq) { bits |= 8; this.restartReq = false; }
      const T = this.cur + DELAY;
      this.loc[T] = bits; this.locT = T;
      if (bits !== this.lastBits) { this.changes.push(T, bits); this.lastBits = bits; }
      this.flush(false);
      this.advanceConf();
      if (this.dirty) this.resim();
      this.stepPred(false);
      return true;
    }
    flush(force) {
      if (!this.changes.length && this.locT - this.lastSentT < HB && !force) return;
      if (this.locT <= this.lastSentT && !this.changes.length && !force) return;
      this.conn.raw(`i,${this.sid},${this.locT},${this.cur}` + (this.changes.length ? ',' + this.changes.join(',') : ''));
      this.lastSentT = this.locT; this.changes.length = 0;
    }
    onCompact(data) {
      const p = data.split(',');
      if (+p[1] !== this.sid) return;
      if (p[0] === 'i') {
        const T = +p[2], C = +p[3];
        const ch = new Map();
        for (let k = 4; k + 1 < p.length; k += 2) ch.set(+p[k], +p[k + 1]);
        for (let f = this.rl + 1; f <= T; f++) {
          if (ch.has(f)) this.remBits = ch.get(f);
          this.rem[f] = this.remBits;
          if (f < this.cur && this.used[f] !== this.remBits) this.dirty = true;
        }
        if (T > this.rl) this.rl = T;
        this.remoteCur = C + (this.conn.rtt / 2) / 16.667; this.remoteAt = performance.now();
      } else if (p[0] === 'h') {
        const F = +p[2], h = +p[3];
        this.theirHash.set(F, h); this.checkHash(F);
      }
    }
    advanceConf() {
      while (this.confF < this.cur && this.confF <= this.rl) {
        this.stepWrapped(this.conf, this.loc[this.confF], this.rem[this.confF]);
        this.confF++;
        if (this.confF % 120 === 0) {
          const F = this.confF, h = E.hash(this.conf.g);
          this.myHash.set(F, h);
          this.conn.raw(`h,${this.sid},${F},${h}`);
          if (this.me === 'f') { this.snaps.set(F, E.serialize(this.conf.g)); for (const k of this.snaps.keys()) if (k < F - 600) this.snaps.delete(k); }
          this.checkHash(F);
        }
      }
    }
    checkHash(F) {
      if (!this.myHash.has(F) || !this.theirHash.has(F)) return;
      const ok = this.myHash.get(F) === this.theirHash.get(F);
      this.myHash.delete(F); this.theirHash.delete(F);
      if (!ok) {
        this.stats.desync++;
        if (this.me === 'f' && this.snaps.has(F)) this.conn.send({ t: 'snap', sid: this.sid, F, g: this.snaps.get(F) });
      }
    }
    onSnap(m) {   // solo Marea recibe: adopta el estado del anfitrión y re-simula lo confirmado
      if (m.sid !== this.sid || this.me === 'f') return;
      this.conf.g = E.deserialize(m.g, this.def);
      for (let f = m.F; f < this.confF; f++) this.stepWrapped(this.conf, this.loc[f], this.rem[f]);
      this.dirty = true;
    }
    resim() {
      this.dirty = false; this.stats.rollbacks++;
      this.pred.g = E.clone(this.conf.g);
      for (let f = this.confF; f < this.cur; f++) {
        const r = f <= this.rl ? this.rem[f] : this.remBits;
        this.used[f] = r;
        this.stepWrapped(this.pred, this.loc[f], r);
        this.stats.resim++;
      }
    }
    stepPred() {
      const f = this.cur;
      const r = f <= this.rl ? this.rem[f] : this.remBits;
      this.used[f] = r;
      this.stepWrapped(this.pred, this.loc[f], r);
      this.cur++;
    }
    get g() { return this.pred.g; }
  }

  root.Net = { Conn, Session, DELAY };
})(window);
