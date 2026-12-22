// Peer-to-peer lobbies over WebRTC. PeerJS's free public server only introduces the browsers
// to each other; the match itself runs in the host's browser.
import { Game } from './game.js';

const PREFIX = 'geowatch-lobby-', ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 5;
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map(b => ALPHABET[b % ALPHABET.length]).join('');
const token = (() => { let t = sessionStorage.getItem('gw-token'); if (!t) { t = crypto.randomUUID(); sessionStorage.setItem('gw-token', t); } return t; })();

const openPeer = id => new Promise((ok, no) => {
  if (!window.Peer) return no(new Error('offline'));
  const p = id ? new Peer(id) : new Peer();
  const t = setTimeout(() => { p.destroy(); no(new Error('timeout')); }, 15000);
  p.once('open', () => { clearTimeout(t); ok(p); });
  p.once('error', e => { clearTimeout(t); p.destroy(); no(e); });
});

/** Host session. With online=false it is a solo match that never touches the network. */
export async function host(profile, { online = true } = {}, cb) {
  let peer = null, code = 'SOLO';
  if (online) for (let i = 0; ; i++) {
    code = newCode();
    try { peer = await openPeer(PREFIX + code); break; } catch (e) { if (e.type !== 'unavailable-id' || i > 3) throw e; }
  }
  const conns = new Map();
  let queued = false;
  const game = new Game(code, () => { if (!queued) { queued = true; queueMicrotask(flush); } });
  const send = (c, m) => { try { c.open && c.send(m); } catch { /* the close event deals with it */ } };
  function flush() {
    queued = false; const s = game.snapshot();
    for (const [id, c] of conns) send(c, { t: 'state', you: id, s });
    cb.state(s, me.id);
  }
  const me = game.join(token, profile.name, profile.avatar, true);

  peer?.on('connection', c => {
    let id = null;
    const drop = () => { if (id && conns.get(id) === c) { conns.delete(id); game.leave(id); } id = null; };
    c.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello' && !id) {
        if (typeof m.token !== 'string' || m.token.length > 64) return;
        // a duplicated tab copies the host's session token, so give it its own seat
        const p = game.join(m.token === token ? token + '-copy' : m.token, m.name, m.avatar);
        if (!p) { send(c, { t: 'full' }); setTimeout(() => c.close(), 500); return; }
        id = p.id; const old = conns.get(id); conns.set(id, c); if (old && old !== c) { send(old, { t: 'replaced' }); setTimeout(() => old.close(), 500); }
        flush();
      } else if (m.t === 'bye' && id) { const gone = id; conns.delete(id); id = null; game.leave(gone, true); }
      else if (m.t === 'gone') drop();      // tab closed or refreshed: keep the seat and score
      else if (m.t === 'ping') { c.seen = Date.now(); }
      else if (id) game.handle(id, m);
    });
    c.seen = Date.now(); c.on('close', drop); c.on('error', drop); c.drop = drop;
  });
  peer?.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 2000));
  const sweep = setInterval(() => conns.forEach(c => { if (Date.now() - c.seen > 70000) { c.close(); c.drop(); } }), 5000);

  return {
    isHost: true, online, code, send: m => game.handle(me.id, m),
    configure: s => game.configure(s), start: () => game.start(), next: () => { if (game.phase === 'reveal') game.next(); }, toLobby: () => game.toLobby(),
    kick(id) { if (id === me.id) return; const c = conns.get(id); if (c) { send(c, { t: 'kicked' }); conns.delete(id); setTimeout(() => c.close(), 500); } game.leave(id, true); },
    leave() { clearInterval(sweep); game.clear(); for (const c of conns.values()) send(c, { t: 'closed' }); setTimeout(() => peer?.destroy(), 400); },
  };
}

export async function join(code, profile, cb) {
  let peer = await openPeer(), conn = null, done = false, current = profile, lastState = 0;
  const end = why => { if (done) return; done = true; clearInterval(beat); cb.end(why); setTimeout(() => peer.destroy(), 200); };
  const connect = () => new Promise((ok, no) => {
    const c = peer.connect(PREFIX + code, { reliable: true });
    const t = setTimeout(() => fail(new Error('timeout')), 12000);
    const fail = e => { clearTimeout(t); peer.off('error', fail); c.close(); no(e); };
    peer.on('error', fail);
    c.on('open', () => c.send({ t: 'hello', token, ...current }));
    c.on('data', m => {
      if (done) return;
      if (m?.t === 'state') {
        if (conn !== c) { conn = c; clearTimeout(t); peer.off('error', fail); ok(); }
        lastState = Date.now(); cb.state(m.s, m.you);
      } else if (m?.t === 'full') { clearTimeout(t); peer.off('error', fail); no(Object.assign(new Error('full'), { type: 'full' })); }
      else if (['kicked', 'closed', 'replaced'].includes(m?.t)) end(m.t);
    });
    c.on('close', () => { if (conn === c) { conn = null; retry(); } });
  });
  async function retry() {
    if (done) return; cb.link(false);
    for (let i = 0; i < 6 && !done; i++) {
      await new Promise(r => setTimeout(r, 800 + i * 1200));
      if (done) return;
      try { if (peer.destroyed) peer = await openPeer(); else if (peer.disconnected) peer.reconnect(); await connect(); cb.link(true); return; } catch { /* try again */ }
    }
    end('lost');
  }
  const beat = setInterval(() => { try { conn?.send({ t: 'ping' }); } catch { /* close event follows */ } }, 5000);
  try { await connect(); } catch (e) { done = true; clearInterval(beat); peer.destroy(); throw e; }
  return {
    isHost: false, online: true, code,
    send(m) { if (m.t === 'profile') current = { name: m.name, avatar: m.avatar }; try { conn?.send(m); } catch { /* reconnecting */ } },
    leave(refresh = false) { done = true; clearInterval(beat); try { conn?.send({ t: refresh ? 'gone' : 'bye' }); } catch { /* already gone */ } setTimeout(() => peer.destroy(), 300); },
  };
}
