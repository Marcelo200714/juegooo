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
  const MIN_DELAY = 2;    // retardo local mínimo (33 ms); se ajusta según la latencia al empezar cada nivel
  const MAXPRED = 40;     // máximo de cuadros de predicción antes de esperar al otro
  const HB = 4;           // latido cada 4 cuadros si no hay cambios
  const enc = i => (i.l ? 1 : 0) | (i.r ? 2 : 0) | (i.j ? 4 : 0);
  const dec = b => ({ l: !!(b & 1), r: !!(b & 2), j: !!(b & 4) });
  const QS = new URLSearchParams(location.search);
  const LAG = +(QS.get('lag') || 0);                 // latencia simulada para pruebas
  const NOP2P = QS.get('p2p') === '0';               // forzar el servidor (pruebas)
  const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  const later = (fn) => LAG ? setTimeout(fn, LAG / 2) : fn();

  // ------------------------------------------------------------------ conexión
  class Conn {
    constructor(code, want, handlers) {
      this.code = code; this.want = want; this.h = handlers;
      this.wsRtt = 60; this.samples = []; this.role = null;
      this.pc = null; this.dc = null; this.direct = false; this.p2pSamples = []; this.p2pRtt = 0; this.cands = []; this.closedByUser = false; this.tries = 0;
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
      if (m.t === 'hello') { this.role = m.role; this.want = m.role; if (m.peer && m.role === 'f') this.startP2P(true); }
      if (m.t === 'peer') { if (m.on) { if (this.role === 'f') setTimeout(() => this.startP2P(true), 150); } else this.closeP2P(); }
      if (m.t === 'rtc') { this.onRtc(m); return; }
      if (m.t === 'pong') { this.sample(performance.now() - this.pingAt); return; }
      this.h.onMsg && this.h.onMsg(m);
    }
    // latencia = mínimo de las últimas mediciones (filtra pausas del navegador)
    sample(ms) { this.samples.push(ms); if (this.samples.length > 6) this.samples.shift(); this.wsRtt = Math.min(...this.samples); }
    get rtt() { return this.direct && this.p2pRtt ? this.p2pRtt : this.wsRtt; }

    // ---------------- conexión directa entre jugadores (WebRTC); la sala solo hace de intermediaria
    startP2P(initiator) {
      if (NOP2P || !window.RTCPeerConnection) return;
      this.closeP2P();
      let pc;
      try { pc = this.pc = new RTCPeerConnection({ iceServers: ICE }); } catch (e) { return; }
      pc.onicecandidate = e => { if (e.candidate) this.send({ t: 'rtc', c: e.candidate }); };
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this.setDirect(false); };
      const setup = dc => {
        this.dc = dc;
        dc.onopen = () => { this.setDirect(true); this.p2pPing(); };
        dc.onclose = () => this.setDirect(false);
        dc.onmessage = ev => later(() => this.recvDC(ev.data));
      };
      if (initiator) {
        setup(pc.createDataChannel('juego', { ordered: true }));
        pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.send({ t: 'rtc', sdp: pc.localDescription })).catch(() => { });
      } else pc.ondatachannel = e => setup(e.channel);
    }
    onRtc(m) {
      if (NOP2P) return;
      if (!this.pc) this.startP2P(false);
      const pc = this.pc; if (!pc) return;
      if (m.sdp) {
        pc.setRemoteDescription(m.sdp).then(() => {
          for (const c of this.cands) pc.addIceCandidate(c).catch(() => { });
          this.cands = [];
          if (m.sdp.type === 'offer') return pc.createAnswer().then(a => pc.setLocalDescription(a)).then(() => this.send({ t: 'rtc', sdp: pc.localDescription }));
        }).catch(() => { });
      } else if (m.c) {
        if (pc.remoteDescription) pc.addIceCandidate(m.c).catch(() => { }); else this.cands.push(m.c);
      }
    }
    setDirect(on) {
      if (this.direct === on) return;
      this.direct = on; if (!on) { this.p2pSamples = []; this.p2pRtt = 0; }
      this.h.onDirect && this.h.onDirect(on);
    }
    closeP2P() {
      clearInterval(this.p2pT);
      try { this.dc && this.dc.close(); } catch (e) { }
      try { this.pc && this.pc.close(); } catch (e) { }
      this.pc = null; this.dc = null; this.cands = []; this.setDirect(false);
    }
    dcOpen() { return this.dc && this.dc.readyState === 'open'; }
    p2pPing() {
      clearInterval(this.p2pT);
      const go = () => { if (this.dcOpen()) { const s = 'p,' + performance.now(); later(() => { try { this.dc.send(s); } catch (e) { } }); } };
      go(); this.p2pT = setInterval(go, 1000);
    }
    recvDC(data) {
      const c = data.charCodeAt(0);
      if (c === 112) { const s = 'q,' + data.slice(2); later(() => { try { this.dc.send(s); } catch (e) { } }); return; }   // 'p'
      if (c === 113) {                                                                                                    // 'q'
        this.p2pSamples.push(performance.now() - +data.slice(2)); if (this.p2pSamples.length > 6) this.p2pSamples.shift();
        this.p2pRtt = Math.min(...this.p2pSamples); return;
      }
      this.recv(data);
    }
    // envío rápido: por la conexión directa si existe y la sesión la usa
    fast(s, direct) {
      if (direct && this.dcOpen()) { later(() => { try { this.dc.send(s); } catch (e) { this.raw(s); } }); }
      else this.raw(s);
    }
    close() { this.closedByUser = true; clearInterval(this.pingT); this.closeP2P(); try { this.ws.close(1000); } catch (e) { } }
  }

  // ------------------------------------------------------------------ sesión de juego (un nivel)
  class Session {
    constructor(def, me, sid, conn) {
      this.def = def; this.me = me; this.sid = sid; this.conn = conn;
      this.direct = conn.dcOpen();                       // la sesión usa siempre el mismo canal
      const rtt = conn.rtt;
      const DELAY = this.delay = rtt < 80 ? 2 : rtt < 150 ? 3 : rtt < 240 ? 4 : 5;
      this.conf = { g: E.load(def) }; this.confF = 0;     // estado confirmado (ambas entradas conocidas)
      this.pred = { g: E.load(def) }; this.cur = 0;       // estado mostrado (con predicción)
      this.loc = []; this.rem = []; this.used = [];
      for (let f = 0; f < DELAY; f++) this.loc[f] = 0;
      for (let f = 0; f < MIN_DELAY; f++) this.rem[f] = 0;     // cada lado puede usar otro retardo: solo se asume el mínimo
      this.locT = DELAY - 1; this.rl = MIN_DELAY - 1; this.lastSentT = DELAY - 1;
      this.lastBits = 0; this.remBits = 0; this.changes = [];
      this.dirty = false; this.remoteCur = 0; this.remoteAt = performance.now();
      this.myHash = new Map(); this.theirHash = new Map(); this.snaps = new Map();
      this.restartReq = false; this.yieldN = 0; this.stalledFor = 0;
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
      if (this.cur - this.rl > MAXPRED) { this.stats.stalls++; this.stalledFor++; this.flush(true); return false; }
      this.stalledFor = 0;
      // sincronía de reloj: si voy adelantado, cedo un cuadro de vez en cuando
      const remoteEst = this.remoteCur + (now - this.remoteAt) / 16.667;
      if (this.cur - remoteEst > 2.5 && (++this.yieldN % 3 === 0)) { this.flush(false); return false; }
      let bits = enc(raw);
      if (this.restartReq) { bits |= 8; this.restartReq = false; }
      const T = this.cur + this.delay;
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
      this.conn.fast(`i,${this.sid},${this.locT},${this.cur}` + (this.changes.length ? ',' + this.changes.join(',') : ''), this.direct);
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
          this.conn.fast(`h,${this.sid},${F},${h}`, this.direct);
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

  root.Net = { Conn, Session };
})(window);
