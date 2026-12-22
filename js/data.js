// Loads the content files and turns them into image URLs.
export const MODES = ['Assault', 'Control', 'Escort', 'Hybrid', 'Push', 'Flashpoint', 'Clash'];
export let MAPS = [], FRAMES = [], SPOTS = {};
const byId = new Map();

export async function loadData() {
  const get = async f => {
    const r = await fetch(`data/${f}.json`, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`data/${f}.json: ${r.status}`);
    return r.json();
  };
  const [maps, frames, spots] = await Promise.all(['maps', 'frames', 'spots'].map(get));
  setData(maps, frames, spots);
}
export function setData(maps, frames, spots) {
  MAPS = maps; SPOTS = spots; byId.clear();
  maps.forEach(m => byId.set(m.id, m));
  FRAMES = frames.filter(f => byId.has(f.map));
}
export const mapById = id => byId.get(id);

// A map is either a Google Drive image ("drive") or a plain image ("image").
export const overview = (m, w = 1600) => m.drive ? `https://lh3.googleusercontent.com/d/${m.drive}=w${w}-rw` : m.image;

const hex = v => Math.round(Math.min(1, Math.max(0, v)) * 65535).toString(16).padStart(4, '0');
export const crop = (m, [l, t, r, b], w) =>
  `https://lh3.googleusercontent.com/d/${m.drive}=w${w}-rw-fcrop64=1,${hex(l)}${hex(t)}${hex(r)}${hex(b)}`;

export const frameSrc = (src, w = 1600) =>
  src.includes('static.wikia.nocookie.net') ? `${src}/revision/latest/scale-to-width-down/${w}` : src;

export const safeUrl = u => typeof u === 'string' && /^(https:\/\/|frames\/)[^\s"'<>\\]+$/.test(u) ? u : '';
