// Loads the content files and turns them into image URLs.
export const MODES = ['Assault', 'Control', 'Escort', 'Hybrid', 'Push', 'Flashpoint', 'Clash', 'Payload Race'];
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

// A map's overhead is a Google Drive image ("drive") or a plain image ("image"). Maps with neither are name-only.
export const overview = (m, w = 1600) => m.drive ? `https://lh3.googleusercontent.com/d/${m.drive}=w${w}-rw` : m.image ? frameSrc(m.image, w) : '';
export const hasOverview = m => !!(m.drive || m.image);
// Drone shots need an image server that can crop: Google Drive, or the wiki when the image's pixel "size" is known.
export const canCrop = m => !!(m.drive || (m.size && m.image?.includes('static.wikia.nocookie.net')));

const hex = v => Math.round(Math.min(1, Math.max(0, v)) * 65535).toString(16).padStart(4, '0');
export const crop = (m, [l, t, r, b], w) => m.drive ? driveCrop(m, [l, t, r, b], w) : wikiCrop(m, [l, t, r, b], w);
const wikiCrop = (m, [l, t, r, b], w) => {
  const [W, H] = m.size, side = Math.min(W, H, Math.round((r - l) * W)), x = Math.max(0, Math.min(W - side, Math.round(l * W))), y = Math.max(0, Math.min(H - side, Math.round(t * H)));
  return `${m.image}/revision/latest/window-crop/width/${Math.min(w, side * 2)}/x-offset/${x}/y-offset/${y}/window-width/${side}/window-height/${side}`;
};
const driveCrop = (m, [l, t, r, b], w) =>
  `https://lh3.googleusercontent.com/d/${m.drive}=w${w}-rw-fcrop64=1,${hex(l)}${hex(t)}${hex(r)}${hex(b)}`;

export const frameSrc = (src, w = 1600) =>
  src.includes('static.wikia.nocookie.net') ? `${src}/revision/latest/scale-to-width-down/${w}` : src;

export const safeUrl = u => typeof u === 'string' && /^(https:\/\/|frames\/)[^\s"'<>\\]+$/.test(u) ? u : '';
