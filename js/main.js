import { loadData, MAPS, FRAMES, mapById, overview, hasOverview, safeUrl } from './data.js';
import { TIERS, LIMITS, MAX_PLAYERS, available } from './game.js';
import { host, join, cleanCode, CODE_LENGTH } from './net.js';
import { avatarSvg, randomAvatar, cleanAvatar, PARTS, COLOURS } from './avatar.js';
import { MapView } from './mapview.js';
import { $, el, store, setupTheme, toast, sound, soundOn, contours } from './ui.js';

const app = $('#app'), SEATS = ['#f08a12', '#2b8fe6', '#17a673', '#d94f9b'];
const CREDIT = () => el('footer.credits', {},
  el('p', {}, 'Overhead maps courtesy of ', el('a', { href: 'https://overwatch.statbanana.com/images', target: '_blank', rel: 'noopener' }, 'statbanana.com'), '. Street frames and some overheads from the ', el('a', { href: 'https://overwatch.fandom.com', target: '_blank', rel: 'noopener' }, 'Overwatch Wiki'), ' and OverFast API.'),
  el('p', {}, 'A free fan project. Not affiliated with or endorsed by Blizzard Entertainment. Overwatch and its imagery belong to Blizzard. ', el('a', { href: 'studio.html' }, 'Open the frame studio')));

const profile = { name: store.get('name', ''), avatar: cleanAvatar(store.get('avatar', null) ?? randomAvatar()) };
let session = null, S = null, me = null, shown = '', view = null, busy = false, deadline = 0, ticker = 0;
const mine = () => S?.players.find(p => p.id === me);
const face = (p, cls = '') => el('span.face' + (cls ? '.' + cls : ''), { html: avatarSvg(p.avatar), style: `--seat:${SEATS[p.seat] || SEATS[0]}` });
const btn = (label, cls, onclick, props = {}) => el('button.btn' + cls, { type: 'button', onclick, ...props }, el('span', {}, label));
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const fmt = n => Math.round(n).toLocaleString('en-US');
const saveProfile = () => { store.set('name', profile.name); store.set('avatar', profile.avatar); session?.send({ t: 'profile', name: profile.name || 'Agent', avatar: profile.avatar }); };

// ---------- character creator (home screen and lobby) ----------
function creator() {
  let tab = 'kind';
  const pic = el('div.portrait'), tabs = el('div.tabs', { role: 'group', 'aria-label': 'Part to change' }), opts = el('div.options'), all = { ...PARTS, ...COLOURS };
  const name = el('input', { id: 'agent-name', maxlength: 14, placeholder: 'Your name', autocomplete: 'nickname', spellcheck: 'false', value: profile.name, oninput: () => { profile.name = name.value; saveProfile(); } });
  const draw = () => {
    pic.innerHTML = avatarSvg(profile.avatar);
    tabs.replaceChildren(...Object.entries(all).map(([k, v]) => el('button', { type: 'button', 'aria-pressed': String(k === tab), onclick: () => { tab = k; draw(); } }, v.label)));
    const pick = i => { profile.avatar = { ...profile.avatar, [tab]: i }; sound('pin'); draw(); saveProfile(); };
    opts.className = 'options ' + (PARTS[tab] ? 'parts' : 'swatches');
    opts.replaceChildren(...(PARTS[tab]?.names ?? COLOURS[tab].list).map((n, i) => el('button', { type: 'button', 'aria-pressed': String(profile.avatar[tab] === i), 'aria-label': PARTS[tab] ? null : `${COLOURS[tab].label} ${i + 1}`, onclick: () => pick(i), ...(PARTS[tab] ? { html: avatarSvg({ ...profile.avatar, [tab]: i }) + `<i>${n}</i>` } : { style: `background:${n}` }) })));
  };
  draw();
  return el('section.panel.creator', { 'aria-label': 'Your agent' },
    el('div.plate', {}, pic, el('div.plate-side', {}, el('label', { for: 'agent-name' }, 'Agent name'), name, btn('Surprise me', '.quiet', () => { profile.avatar = randomAvatar(); sound('pin'); draw(); saveProfile(); }))), tabs, opts);
}

// ---------- home ----------
function home() {
  setView('home');
  const wanted = cleanCode(new URLSearchParams(location.hash.slice(1)).get('join') || '');
  const code = el('input.code', { id: 'code', maxlength: CODE_LENGTH, placeholder: 'ABCDE', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', value: wanted, oninput: () => { code.value = cleanCode(code.value); } });
  const joinForm = el('form.join', { onsubmit: e => { e.preventDefault(); connect(() => enterLobby(code.value)); } },
    el('label', { for: 'code' }, wanted ? 'You are invited to lobby' : 'Have a lobby code?'), el('div.row', {}, code, el('button.btn' + (wanted ? '.primary' : ''), { type: 'submit' }, el('span', {}, 'Join lobby'))));
  const hostBtn = btn('Host a lobby', wanted ? '' : '.primary.big', () => connect(() => host(sender(), { online: true }, callbacks)));
  app.replaceChildren(el('div.home', {},
    el('section.pitch', {}, el('h1', {}, 'You know the map. ', el('em', {}, 'Where on it?')),
      el('p.lead', {}, `One frame, ${MAPS.length} Overwatch maps, up to four players. Name the map, then pin the exact spot.`),
      el('div.enter', {}, wanted ? [joinForm, hostBtn] : [hostBtn, joinForm], btn('Practise alone', '.quiet', () => connect(() => host(sender(), { online: false }, callbacks))))),
    creator()), CREDIT());
}
const sender = () => ({ name: profile.name || 'Agent', avatar: profile.avatar });

async function connect(fn) {
  if (busy) return; busy = true; document.body.classList.add('busy'); sound('pin');
  try {
    session = await fn();
    if (S) render();
    if (session?.online) history.replaceState(null, '', '#join=' + session.code);
  } catch (e) {
    session = null; S = null;
    const t = e?.type;
    toast(t === 'peer-unavailable' || e?.message === 'timeout' ? 'No open lobby answers to that code. Check it with your host.' : t === 'full' ? `That lobby already has ${MAX_PLAYERS} players.` : e?.message === 'code' ? `Lobby codes have ${CODE_LENGTH} characters.` : 'Could not reach the lobby server. Check your connection, or practise alone.');
  } finally { busy = false; document.body.classList.remove('busy'); }
}
const enterLobby = code => { if (code.length !== CODE_LENGTH) throw new Error('code'); return join(code, sender(), callbacks); };
const callbacks = {
  state(s, id) { S = s; me = id; if (s.left != null) deadline = performance.now() + s.left; if (session) render(); },
  link(up) { $('#link').hidden = up; },
  end(why) { toast({ kicked: 'The host removed you from the lobby.', closed: 'The host closed the lobby.', lost: 'Lost the connection to the host.', replaced: 'You joined this lobby from another tab.' }[why] || 'The lobby ended.'); quit(false); },
};
function quit(tell = true) {
  if (tell) session?.leave(); session = null; S = null; me = null; $('#link').hidden = true;
  history.replaceState(null, '', location.pathname + location.search); home();
}
addEventListener('pagehide', () => session?.leave(true));
addEventListener('beforeunload', e => { if (session?.online && S?.players.length > 1 && S.phase !== 'lobby') e.preventDefault(); });

// ---------- state to screen ----------
function setView(v) { if (shown === v) return false; shown = v; view?.destroy?.(); view = null; clearInterval(ticker); document.body.dataset.view = v.split(':')[0]; scrollTo(0, 0); return true; }
function render() {
  const key = S.phase === 'lobby' || S.phase === 'final' ? S.phase : S.phase === 'reveal' ? `reveal:${S.n}` : `round:${S.n}`;
  if (setView(key)) view = S.phase === 'lobby' ? lobby() : S.phase === 'final' ? final() : S.phase === 'reveal' ? reveal() : round();
  view?.update?.();
}

// ---------- lobby ----------
function lobby() {
  const seats = el('ul.seats'), side = el('div.lobby-side'), start = el('div.start'), link = location.origin + location.pathname + '#join=' + S.code;
  const share = async () => {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: 'GeoWatch', text: `Join my GeoWatch lobby: ${S.code}`, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(link); toast('Invite link copied. Send it to your friends.'); } catch { prompt('Copy this invite link', link); }
  };
  const invite = session.online ? el('div.invite', {}, el('div', {}, el('small', {}, 'Lobby code'), el('strong', {}, S.code)), btn('Copy invite link', '.primary', share)) : el('div.invite', {}, el('div', {}, el('small', {}, 'Practice'), el('strong', {}, 'Just you')));
  const settings = settingsPanel();
  app.replaceChildren(el('div.lobby', {}, el('section.panel.team', {}, invite, seats, start), side), CREDIT());
  side.append(settings.node, el('details.panel.edit', {}, el('summary', {}, 'Edit your agent'), creator()));
  return {
    update() {
      const slots = session.online ? MAX_PLAYERS : 1;
      seats.replaceChildren(...Array.from({ length: slots }, (_, i) => {
        const p = S.players.find(p => p.seat === i);
        if (!p) return el('li.empty', {}, el('button', { type: 'button', onclick: share }, el('span', { 'aria-hidden': 'true' }, '+'), 'Invite a player'));
        return el('li' + (p.ready ? '.ready' : ''), { style: `--seat:${SEATS[i]}` }, face(p), el('div', {}, el('b', {}, p.name + (p.id === me ? ' (you)' : '')), el('small', {}, p.host ? 'Host' : p.ready ? 'Ready' : 'Getting ready')),
          session.isHost && !p.host ? el('button.link', { type: 'button', onclick: () => session.kick(p.id), 'aria-label': `Remove ${p.name}` }, 'Remove') : null);
      }));
      const pool = available(S.settings), waiting = S.players.filter(p => !p.ready).length, short = pool.rounds < S.settings.rounds;
      start.replaceChildren(session.isHost
        ? btn(waiting ? `Start without waiting (${waiting} not ready)` : 'Start the match', (waiting ? '' : '.primary') + '.big', () => session.start(), { disabled: pool.rounds === 0 })
        : btn(mine()?.ready ? 'Not ready after all' : 'I am ready', (mine()?.ready ? '' : '.primary') + '.big', () => { sound('lock'); session.send({ t: 'ready', v: !mine()?.ready }); }),
        el('p.note', {}, pool.rounds === 0 ? 'These maps have no street frames yet. Add more maps or allow drone frames.' : short ? `Only ${pool.rounds} street frames match, so the match will be ${pool.rounds} rounds.` : session.isHost ? 'Everyone sees setting changes straight away.' : 'The host picks the settings and starts the match.'),
        el('button.link', { type: 'button', onclick: () => quit() }, 'Leave the lobby'));
      settings.update();
    },
  };
}
function settingsPanel() {
  const node = el('section.panel.settings', { 'aria-label': 'Match settings' }), can = session.isHost, set = s => { sound('pin'); session.configure(s); };
  let open = false, last = '';
  const seg = (label, key, values, names) => el('fieldset', { disabled: !can }, el('legend', {}, label), el('div.seg', {}, values.map((v, i) => el('button', { type: 'button', 'aria-pressed': String(S.settings[key] === v), onclick: () => set({ [key]: v }) }, names?.[i] ?? v))));
  const toggle = (label, key, blurb) => el('label.toggle', {}, el('input', { type: 'checkbox', role: 'switch', checked: S.settings[key], disabled: !can, onchange: e => set({ [key]: e.target.checked }) }), el('span', {}, el('b', {}, label), el('small', {}, blurb)));
  return {
    node, update() {
      const sig = JSON.stringify(S.settings); if (sig === last) return; last = sig;
      const chosen = new Set(S.settings.maps ?? MAPS.map(m => m.id)), focus = node.contains(document.activeElement) ? [...node.querySelectorAll('button,input')].indexOf(document.activeElement) : -1;
      node.replaceChildren(el('h2', {}, 'Match settings'),
        el('fieldset.tiers', { disabled: !can }, el('legend', {}, 'Difficulty'), TIERS.map((t, i) => el('button', { type: 'button', 'aria-pressed': String(S.settings.tier === t.id), onclick: () => set({ tier: t.id }) }, el('span.pips', { 'aria-hidden': 'true', html: t.id === 'climb' ? '<i style="height:4px"></i><i style="height:7px"></i><i style="height:10px"></i><i style="height:13px"></i><i style="height:16px"></i>' : [0, 1, 2, 3, 4].map(k => `<i${k > i ? ' class="off"' : ''}></i>`).join('') }), el('b', {}, t.name), el('small', {}, t.blurb)))),
        el('div.cols', {}, seg('Rounds', 'rounds', LIMITS.rounds), seg('Seconds per round', 'time', LIMITS.time)),
        seg('Frames', 'frames', LIMITS.frames, ['Both kinds', 'Street view only', 'Drone shots only']),
        toggle('Name-only rounds', 'naming', 'Newer maps have no overhead image yet, so you only name them, for 2,500 points.'),
        el('div.cols', {}, toggle('Rush', 'rush', 'The first lock-in cuts the clock to 15 seconds.'), toggle('Speed bonus', 'speed', 'Up to 500 extra points for fast, accurate pins.')),
        el('details.pool', { open, ontoggle: e => { open = e.target.open; } }, el('summary', {}, `Map pool: ${chosen.size} of ${MAPS.length}`),
          el('fieldset', { disabled: !can }, el('div.pool-tools', {}, el('button.link', { type: 'button', onclick: () => set({ maps: null }) }, 'All maps'), [...new Set(MAPS.map(m => m.mode))].map(mode => el('button.link', { type: 'button', onclick: () => set({ maps: MAPS.filter(m => m.mode === mode).map(m => m.id) }) }, `Only ${mode}`))),
            el('div.chips', {}, MAPS.map(m => el('button', { type: 'button', 'aria-pressed': String(chosen.has(m.id)), onclick: () => { const n = new Set(chosen); n.has(m.id) ? n.delete(m.id) : n.add(m.id); if (!n.size) return toast('Keep at least one map in the pool.'); set({ maps: [...n] }); } }, m.name))))));
      if (focus >= 0) [...node.querySelectorAll('button,input')][focus]?.focus();
    },
  };
}

// ---------- the frame ----------
function frameView(v, onReady) {
  const img = el('img', { alt: v.kind === 'street' ? 'A street-level frame from an Overwatch map' : 'A close-up of an Overwatch map from above', draggable: 'false' }), box = el('div.frame.' + (v.kind === 'drone' ? 'drone' : 'street') + (v.grey ? '.grey' : ''), {}, img);
  let tries = 0;
  img.onload = () => { box.classList.add('ok'); onReady?.(); };
  img.onerror = () => { if (tries++ < 2) setTimeout(() => { img.src = safeUrl(v.url) + (v.url.includes('?') ? '&' : '?') + 'r=' + tries; }, 700); else { box.append(el('p.frame-error', {}, 'This frame did not load. You can still guess.')); onReady?.(); } };
  img.style.cssText = v.kind === 'street' ? `transform-origin:${v.ox * 100}% ${v.oy * 100}%;transform:scale(${+v.zoom || 1})` : `transform:translate(-50%,-50%) rotate(${+v.rot || 0}deg)`;
  img.src = safeUrl(v.url);
  if (v.kind === 'drone') { const fit = () => { img.style.width = img.style.height = Math.ceil(v.rot % 180 === 0 ? Math.max(box.clientWidth, box.clientHeight) : v.rot % 90 === 0 ? Math.max(box.clientWidth, box.clientHeight) : Math.hypot(box.clientWidth, box.clientHeight)) + 'px'; }; new ResizeObserver(fit).observe(box); }
  return box;
}
function dial(total) {
  const n = 40, ticks = Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832; return `<path d="M${50 + Math.sin(a) * 38} ${50 - Math.cos(a) * 38}L${50 + Math.sin(a) * 46} ${50 - Math.cos(a) * 46}"/>`; }).join('');
  const node = el('div.dial', { role: 'timer', html: `<svg viewBox="0 0 100 100" aria-hidden="true">${ticks}</svg><b></b>` }), marks = node.querySelectorAll('path'), num = $('b', node); let last = null;
  return { node, set(ms) { const s = Math.ceil(ms / 1000); marks.forEach((m, i) => m.classList.toggle('on', i / n < ms / total)); node.classList.toggle('low', s <= 5); if (s !== last) { num.textContent = s; if (last !== null && s <= 5 && s > 0) sound('tick'); last = s; } } };
}

// ---------- playing ----------
function round() {
  const v = S.view, n = S.n, clock = dial(S.settings.time * 1000), tier = TIERS.find(t => t.id === v.tier), roster = el('ul.roster');
  let guess = { map: null, x: null, y: null }, locked = !!mine()?.locked, live = false, mv = null, peeked = false, pick = null;
  const frame = frameView(v, () => session?.send({ t: 'loaded', n })), veil = el('div.veil', {}, el('p', {}, 'Waiting for everyone to load the frame…')), dock = el('section.dock', { 'aria-label': 'Your guess' }), lock = btn('Pick a map', '.primary.big', () => submit(), { disabled: true });
  const naming = !!v.nopin, pool = MAPS.filter(m => (!S.settings.maps || S.settings.maps.includes(m.id)) && (naming || hasOverview(m))), pinEl = () => el('span.pin', { style: `--seat:${SEATS[mine()?.seat ?? 0]}`, html: `<i>${avatarSvg(profile.avatar, { bare: true })}</i>` });
  const label = () => { $('span', lock).textContent = locked ? 'Locked in' : !guess.map ? 'Pick a map' : !naming && guess.x == null ? 'Place your pin' : 'Lock in'; lock.disabled = locked || !live || !guess.map || (!naming && guess.x == null); dock.classList.toggle('locked', locked); };
  function submit() { if (locked || !live) return; locked = true; sound('lock'); session.send({ t: 'guess', n, ...guess }); label(); }
  function grid() {
    mv?.destroy(); mv = null; guess = { map: null, x: null, y: null };
    const tiles = pool.map(m => el('button', { type: 'button', 'aria-pressed': naming ? 'false' : null, onclick: () => choose(m) }, hasOverview(m) ? el('img', { src: overview(m, 220), alt: '', loading: 'lazy', class: m.aspect > 1.5 ? 'wide' : null }) : el('i.where', {}, m.place), el('span', {}, m.name)));
    const none = el('p.none', { hidden: true }, 'No map matches that.'), find = el('input.find', { type: 'search', placeholder: 'Find by name, mode or place', 'aria-label': 'Find a map', autocomplete: 'off', oninput: () => { let n = 0; pool.forEach((m, i) => { const ok = fold(`${m.name} ${m.mode} ${m.place}`).includes(fold(find.value.trim())); tiles[i].hidden = !ok; n += ok; }); none.hidden = n > 0; } });
    pick = m => tiles.forEach((t, i) => t.setAttribute('aria-pressed', String(pool[i] === m)));
    dock.replaceChildren(el('h2', {}, 'Which map is this?'), naming ? el('p.note', {}, 'Name-only round: just pick the map, no pin.') : '', pool.length > 12 ? find : '', none, el('div.maps', {}, tiles), naming ? lock : ''); label();
  }
  function choose(m) {
    if (locked) return; sound('pin'); guess = { map: m.id, x: null, y: null };
    if (naming) { pick(m); return label(); }
    const box = el('div'); dock.replaceChildren(el('div.dock-head', {}, el('button.link.back', { type: 'button', onclick: () => { if (!locked) grid(); } }, 'All maps'), el('h2', {}, m.name)), box, lock);
    mv?.destroy(); mv = new MapView(box, { onPin: (x, y) => { if (locked) return; sound('pin'); guess.x = x; guess.y = y; mv.set([{ x, y, el: pinEl() }]); label(); } });
    mv.setImage(overview(m), m.name); mv.stage.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); }); label();
  }
  const score = el('b');
  app.replaceChildren(el('div.play', {}, el('div.stage', {}, frame, veil, el('div.hud', {}, el('div.chip', {}, el('small', {}, `Round ${S.n} of ${S.total}`), el('b', {}, tier?.name || '')), clock.node, el('div.chip.right', {}, el('small', {}, 'Your score'), score)), v.hint ? el('p.hint', {}, v.hint) : null, roster), dock));
  grid(); if (locked) label();
  const tick = () => {
    if (!live) return; const ms = Math.max(0, deadline - performance.now()); clock.set(ms);
    if (v.peek && !peeked && S.settings.time * 1000 - ms > v.peek * 1000) { peeked = true; frame.classList.add('gone'); frame.append(el('p.frame-error', {}, 'The frame is gone. Trust your memory.')); }
    if (ms <= 0 && !locked) { if (guess.map) submit(); else { locked = true; label(); } }
  };
  ticker = setInterval(tick, 100);
  return {
    destroy() { mv?.destroy(); },
    update() {
      if (S.phase === 'playing' && !live) { live = true; veil.remove(); sound('go'); label(); tick(); }
      score.textContent = fmt(mine()?.score || 0); if (S.phase === 'loading') clock.set(S.settings.time * 1000);
      roster.replaceChildren(...S.players.map(p => el('li' + (p.locked ? '.locked' : '') + (p.online ? '' : '.off'), { style: `--seat:${SEATS[p.seat]}` }, face(p), el('span', {}, p.name), el('small', {}, !p.online ? 'Away' : p.locked ? 'Locked in' : S.phase === 'loading' ? (p.loaded ? 'Loaded' : 'Loading') : 'Looking'))));
      if (mine()?.locked && !locked) { locked = true; label(); }
    },
  };
}

// ---------- reveal ----------
function verdict(r, map, nopin) {
  if (!r.map) return 'No guess'; if (r.map !== map.id) return `Said ${mapById(r.map)?.name ?? 'another map'}`;
  if (nopin) return 'Right map';
  if (r.d == null) return 'Right map, no pin'; if (r.d <= 0) return 'Right on the spot'; return `Off by ${Math.max(1, Math.round(r.d * 100))}% of the map`;
}
function reveal() {
  const { result: R } = S, map = mapById(R.map), box = el('div'), next = el('span.count'), order = [...S.players].sort((a, b) => b.score - a.score);
  const my = R.results.find(r => r.id === me), lastRound = S.n >= S.total;
  app.replaceChildren(el('div.reveal', {}, el('section.panel.answer', {}, box),
    el('section.panel.scores', {}, el('small', {}, `Round ${S.n} of ${S.total}. It was`), el('h1', {}, map.name), el('p.where', {}, `${map.mode} · ${map.place}`),
      R.nopin ? null : el('img.full', { src: safeUrl(R.full), alt: `The full frame from ${map.name}` }),
      el('ol.results', {}, order.map(p => { const r = R.results.find(r => r.id === p.id); return el('li' + (p.id === me ? '.me' : ''), { style: `--seat:${SEATS[p.seat]}` }, face(p), el('div', {}, el('b', {}, p.name), el('small', {}, r ? verdict(r, map, R.nopin) : 'Just joined')), el('div.pts', {}, el('b', {}, fmt(p.score)), el('small', {}, `+${fmt(r?.total || 0)}`))); })),
      el('div.next', {}, session.isHost ? btn(lastRound ? 'See the final result' : 'Next round', '.primary', () => session.next()) : null, next))));
  const tick = () => { next.textContent = `${lastRound ? 'Final result' : 'Next round'} in ${Math.max(0, Math.ceil((deadline - performance.now()) / 1000))}s`; }; tick(); ticker = setInterval(tick, 250);
  sound(my?.total > (R.nopin ? 0 : 3000) ? 'win' : 'reveal');
  if (R.nopin) { box.replaceWith(el('img.whole', { src: safeUrl(R.full), alt: `The full frame from ${map.name}` })); return {}; }
  const mv = new MapView(box), marks = [], lines = [];
  mv.img.addEventListener('load', () => {
    const ax = map.aspect || 1, near = g => R.pins.reduce((a, b) => Math.hypot((a[0] - g.x) * ax, a[1] - g.y) <= Math.hypot((b[0] - g.x) * ax, b[1] - g.y) ? a : b);
    R.pins.forEach(p => { marks.push({ x: p[0], y: p[1], r: Math.max(R.r, .02), el: el('span.zone') }); marks.push({ x: p[0], y: p[1], el: el('span.flag', { html: '<svg viewBox="0 0 64 80"><use href="#pinmark"/></svg>' }, el('b', {}, 'Here')) }); });
    const pts = R.pins.map(p => [...p]);
    for (const r of R.results) { if (r.map !== R.map || r.x == null) continue; const p = S.players.find(p => p.id === r.id); if (!p) continue; const c = SEATS[p.seat]; pts.push([r.x, r.y]); lines.push({ a: [r.x, r.y], b: near(r), color: c }); marks.push({ x: r.x, y: r.y, el: el('span.pin', { style: `--seat:${c}`, html: `<i>${avatarSvg(p.avatar, { bare: true })}</i>` }, el('b', {}, p.name)) }); }
    mv.set(marks, lines); mv.focus(pts);
  }, { once: true });
  mv.setImage(overview(map), map.name);
  return { destroy: () => mv.destroy() };
}

// ---------- final ----------
function final() {
  const order = [...S.players].sort((a, b) => b.score - a.score), top = order[0]?.score || 1, solo = order.length === 1, tie = !solo && order[1].score === order[0].score;
  sound('win');
  app.replaceChildren(el('div.final', {}, el('h1', {}, solo ? `${fmt(order[0].score)} points` : tie ? 'It is a tie' : `${order[0].name} wins`), el('p.lead', {}, solo ? `Out of a possible ${fmt(S.history.reduce((n, h) => n + h.max, 0))}.` : `After ${S.total} rounds.`),
    el('div.podium', {}, order.map((p, i) => el('div.stand' + (p.score === top ? '.first' : ''), { style: `--seat:${SEATS[p.seat]};--h:${(p.score / Math.max(1, top) * 100).toFixed(1)};order:${[2, 1, 3, 4][i]}` }, face(p, 'large'), el('b', {}, p.name), el('div.block', {}, el('strong', {}, fmt(p.score)))))),
    el('div.panel.table', {}, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Round'), order.map(p => el('th', {}, p.name)))), el('tbody', {}, S.history.map((h, i) => { const best = Math.max(...Object.values(h.scores)); return el('tr', {}, el('th', {}, `${i + 1}. ${mapById(h.map).name}`), order.map(p => el('td' + (h.scores[p.id] === best && best && !solo ? '.best' : ''), {}, h.scores[p.id] == null ? '–' : fmt(h.scores[p.id])))); })))),
    el('div.after', {}, session.isHost ? [btn('Play again', '.primary.big', () => session.start()), btn('Back to the lobby', '', () => session.toLobby())] : el('p.note', {}, 'Waiting for the host to start another match.'), el('button.link', { type: 'button', onclick: () => quit() }, 'Leave'))));
  return {};
}

// ---------- start ----------
document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><symbol id="pinmark" viewBox="0 0 64 80"><path d="M32 79C25 66 3 53 3 31a29 29 0 0 1 58 0c0 22-22 35-29 48z" fill="#17212e" stroke="#fff" stroke-width="3"/><circle cx="32" cy="31" r="20" fill="#f3f6f9"/><path d="M32 32V19M32 32l9 6" stroke="#17212e" stroke-width="5" stroke-linecap="round"/><path d="M14 23A20 20 0 0 1 50 23" fill="none" stroke="#f79a1f" stroke-width="6"/></symbol></svg>');
setupTheme(); contours($('#contours'));
const soundBtn = $('#sound'), soundText = () => { soundBtn.textContent = soundOn() ? 'Sound on' : 'Sound off'; }; soundText();
soundBtn.onclick = () => { store.set('sound', !soundOn()); soundText(); sound('pin'); };
$('#help').onclick = () => $('#howto').showModal();
$('#brand').onclick = () => { if (session) { if (S?.phase === 'lobby' || confirm('Leave this match?')) quit(); } else home(); };
addEventListener('hashchange', () => { if (!session) { shown = ''; home(); } });
loadData().then(home, e => app.replaceChildren(el('div.panel.boot', {}, el('h2', {}, 'The map data did not load'), el('p', {}, location.protocol === 'file:' ? 'Open GeoWatch through a web server or GitHub Pages, not as a file.' : `Reload the page to try again. (${e.message})`))));
if (!store.get('avatar', null)) store.set('avatar', profile.avatar);
