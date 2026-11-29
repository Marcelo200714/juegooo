/* Chispa y Marea — servidor de salas en Cloudflare.
   - Los archivos del juego se sirven como "static assets".
   - /api/sala/CODIGO abre un WebSocket hacia un Durable Object (una instancia por sala).
   - La sala solo reparte mensajes entre los 2 jugadores; la simulación corre en los navegadores
     (netcode determinista con rollback), así el servidor es mínimo y muy rápido. */

const ROOM_RE = /^\/api\/sala\/([A-Z0-9]{4,8})$/;

// La sala se crea en la región de quien la abre (p. ej. Sudamérica), para que la latencia sea baja.
function regionHint(cf) {
  if (!cf) return undefined;
  const lon = parseFloat(cf.longitude || '0');
  switch (cf.continent) {
    case 'SA': return 'enam';   // Cloudflare aún no aloja salas en Sudamérica: la más cercana es el este de EE. UU.
    case 'NA': return lon < -100 ? 'wnam' : 'enam';
    case 'EU': return lon > 20 ? 'eeur' : 'weur';
    case 'AS': return 'apac';
    case 'OC': return 'oc';
    case 'AF': return 'afr';
    default: return undefined;
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(ROOM_RE);
    if (m) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Se esperaba un WebSocket', { status: 426 });
      const hint = regionHint(request.cf);
      const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1]), hint ? { locationHint: hint } : undefined);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  }
};

export class Room {
  constructor(ctx, env) {
    this.ctx = ctx;
    // responde los ping sin despertar al objeto (no cuenta tiempo de cómputo)
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}')); } catch (e) { }
  }

  peers(except) { return this.ctx.getWebSockets().filter(s => s !== except && s.readyState === 1); }
  info(ws) { try { return ws.deserializeAttachment() || {}; } catch (e) { return {}; } }
  sendAll(msg, except) { const s = typeof msg === 'string' ? msg : JSON.stringify(msg); for (const ws of this.peers(except)) { try { ws.send(s); } catch (e) { } } }

  async whereAmI() {   // ciudad del centro de datos donde corre la sala (diagnóstico)
    if (this.colo !== undefined) return this.colo;
    try {
      const r = await fetch('https://cloudflare.com/cdn-cgi/trace', { signal: AbortSignal.timeout(1500) });
      const m = (await r.text()).match(/colo=([A-Z]+)/);
      this.colo = m ? m[1] : '';
    } catch (e) { this.colo = ''; }
    return this.colo;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const colo = await this.whereAmI();
    const want = url.searchParams.get('pj') === 'w' ? 'w' : 'f';
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const others = this.peers(server);
    if (others.length >= 2) {
      server.send(JSON.stringify({ t: 'full' }));
      server.close(4000, 'Sala llena');
      return new Response(null, { status: 101, webSocket: client });
    }
    const taken = others.map(s => this.info(s).role);
    const role = taken.length ? (taken[0] === 'f' ? 'w' : 'f') : want;
    server.serializeAttachment({ role, ready: -1 });
    server.send(JSON.stringify({ t: 'hello', role, peer: taken.length > 0, colo, you: (request.cf && request.cf.colo) || '' }));
    this.sendAll({ t: 'peer', on: true }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string') return;
    // Ruta rápida: entradas y huellas ("i,..." / "h,...") se reenvían tal cual, sin interpretarlas
    const c = msg.charCodeAt(0);
    if (c !== 123) { this.sendAll(msg, ws); return; }
    let m; try { m = JSON.parse(msg); } catch (e) { return; }
    switch (m.t) {
      case 'lvl': {   // alguien eligió nivel: los dos van a la pantalla de inicio de ese nivel
        for (const s of this.ctx.getWebSockets()) { const a = this.info(s); a.ready = -1; s.serializeAttachment(a); }
        this.sendAll({ t: 'lvl', n: m.n | 0 });
        break;
      }
      case 'ready': { // cuando los dos están listos, ambos arrancan a la vez
        const a = this.info(ws); a.ready = m.n | 0; ws.serializeAttachment(a);
        const all = this.peers();
        if (all.length === 2 && all.every(s => this.info(s).ready === (m.n | 0))) {
          for (const s of all) { const b = this.info(s); b.ready = -1; s.serializeAttachment(b); }
          this.sendAll({ t: 'go', n: m.n | 0, s: (Date.now() % 100000) });
        }
        break;
      }
      case 'ping': ws.send(JSON.stringify({ t: 'pong', ts: m.ts })); break;
      default: this.sendAll(msg, ws);   // snap, menu, etc.
    }
  }

  webSocketClose(ws) {
    this.sendAll({ t: 'peer', on: false }, ws);
    try { ws.close(1000, 'adios'); } catch (e) { }
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}
