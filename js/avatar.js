// Original agents drawn from layered SVG parts. An avatar is just a few small numbers,
// so it is cheap to send and safe to draw.
const SKIN = ['#f6d0b0', '#e8b48c', '#c98a5e', '#9a6240', '#6b412b', '#a9b7c4', '#7f8fa3', '#8fc4a5', '#b79ad6', '#e7a3a8'];
const HAIR = ['#23212b', '#5a3524', '#a3552b', '#e2b04a', '#ece7de', '#d8483f', '#3d7edb', '#8a4fd0', '#2f9d7c', '#ef7fb2'];
const SUIT = ['#f59a23', '#2f7fd6', '#2c9c6c', '#c23f57', '#7a52c7', '#38424f', '#e9e4da', '#1fa3ad'];
const BACK = ['#ffd08a', '#a8d5f5', '#b8e3c4', '#f3b9bd', '#d0bff0', '#2c3a4c', '#f4efe4', '#94dcd8'];

export const PARTS = {
  kind: { label: 'Species', names: ['Human', 'Omnic', 'Ape', 'Critter'] },
  hair: { label: 'Headgear', names: ['None', 'Swept', 'Mohawk', 'Long', 'Buns', 'Hood', 'Cap', 'Beret', 'Headset', 'Halo'] },
  eyes: { label: 'Eyes', names: ['Calm', 'Focused', 'Visor', 'Goggles', 'Shades', 'Eyepatch', 'Happy', 'Optics'] },
  mouth: { label: 'Mouth', names: ['Smile', 'Flat', 'Grin', 'Respirator', 'Beard', 'Fangs'] },
  suit: { label: 'Outfit', names: ['Armour', 'Hoodie', 'Scarf', 'Coat', 'Jetpack'] },
};
export const COLOURS = { skin: { label: 'Skin or shell', list: SKIN }, hairC: { label: 'Headgear colour', list: HAIR }, suitC: { label: 'Outfit colour', list: SUIT }, back: { label: 'Background', list: BACK } };
const SIZES = { ...Object.fromEntries(Object.entries(PARTS).map(([k, v]) => [k, v.names.length])), ...Object.fromEntries(Object.entries(COLOURS).map(([k, v]) => [k, v.list.length])) };

export const cleanAvatar = a => Object.fromEntries(Object.entries(SIZES).map(([k, n]) => [k, Number.isInteger(a?.[k]) && a[k] >= 0 && a[k] < n ? a[k] : 0]));
export const randomAvatar = () => Object.fromEntries(Object.entries(SIZES).map(([k, n]) => [k, Math.floor(Math.random() * n)]));

const INK = '#1c2430';
function suit(a, c) {
  const base = `<path d="M22 204c2-42 26-58 56-62h44c30 4 54 20 56 62z" fill="${c}"/><path d="M100 142h22c30 4 54 20 56 62h-78z" fill="#000" opacity=".13"/>`;
  return [
    base + `<path d="M22 204c1-26 11-43 27-52l19 12-6 40zM178 204c-1-26-11-43-27-52l-19 12 6 40z" fill="#fff" opacity=".28"/><path d="M78 150l22 20 22-20v20l-22 18-22-18z" fill="${INK}" opacity=".55"/><circle cx="100" cy="184" r="6" fill="#ffe9b8"/>`,
    base + `<path d="M62 150c8-14 68-14 76 0-6 18-24 26-38 26s-32-8-38-26z" fill="#000" opacity=".28"/><path d="M88 172v26M112 172v26" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`,
    base + `<path d="M58 142c20-10 64-10 84 0l4 16c-24 14-68 14-92 0z" fill="#fff" opacity=".85"/><path d="M118 158l20-5 10 46-20 5z" fill="#fff" opacity=".7"/><path d="M58 152c28 11 56 11 84 0" stroke="${INK}" stroke-width="3" fill="none" opacity=".25"/>`,
    base + `<path d="M80 142l20 34 20-34 16 5-22 57H86L64 147z" fill="${INK}" opacity=".6"/><path d="M80 142l-22 8 20 32zM120 142l22 8-20 32z" fill="#fff" opacity=".35"/>`,
    `<rect x="24" y="122" width="34" height="62" rx="14" fill="${INK}"/><rect x="142" y="122" width="34" height="62" rx="14" fill="${INK}"/><path d="M30 134h22M148 134h22" stroke="#ffb648" stroke-width="5"/>` + base + `<path d="M66 146l10 58M134 146l-10 58" stroke="${INK}" stroke-width="9" opacity=".6"/>`,
  ][a.suit];
}
const HEAD = 'M64 84c0-26 14-42 36-42s36 16 36 42l-3 22c-4 18-18 30-33 30s-29-12-33-30z';
function head(a, s) {
  const neck = `<path d="M84 122h32v24c-8 9-24 9-32 0z" fill="${s}"/><path d="M84 130c10 9 22 9 32 0v8c-10 8-22 8-32 0z" fill="#000" opacity=".2"/>`;
  const shade = `<path d="M100 42c22 0 36 16 36 42l-3 22c-4 18-18 30-33 30z" fill="#000" opacity=".1"/>`;
  return [
    `${neck}<circle cx="64" cy="94" r="9" fill="${s}"/><circle cx="136" cy="94" r="9" fill="${s}"/><path d="${HEAD}" fill="${s}"/>${shade}<path d="M100 94l-4 13h8" fill="none" stroke="#000" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".28"/>`,
    `<path d="M88 122h24v26H88z" fill="${INK}"/><path d="M88 130h24M88 139h24" stroke="${s}" stroke-width="3"/><rect x="54" y="80" width="14" height="28" rx="6" fill="${INK}"/><rect x="132" y="80" width="14" height="28" rx="6" fill="${INK}"/><path d="M64 70c0-18 14-30 36-30s36 12 36 30v38l-16 28H80l-16-28z" fill="${s}"/><path d="M100 40c22 0 36 12 36 30v38l-16 28h-20z" fill="#000" opacity=".12"/><path d="M64 104l16 6v26M136 104l-16 6v26" fill="none" stroke="${INK}" stroke-width="2.5" opacity=".5"/><g fill="#8fe6ff"><circle cx="90" cy="60" r="3"/><circle cx="100" cy="56" r="3"/><circle cx="110" cy="60" r="3"/><circle cx="100" cy="66" r="3"/></g>`,
    `<path d="M74 118h52v32H74z" fill="${INK}"/><circle cx="58" cy="90" r="13" fill="${s}"/><circle cx="142" cy="90" r="13" fill="${s}"/><path d="M58 82c0-28 18-44 42-44s42 16 42 44c0 34-18 56-42 56S58 116 58 82z" fill="${INK}"/><path d="M68 88c0-14 14-18 32-10 18-8 32-4 32 10 0 10-2 16 0 24-2 16-16 24-32 24s-30-8-32-24c2-8 0-14 0-24z" fill="${s}"/><path d="M94 106c2 4 4 4 6 1 2 3 4 3 6-1" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    `${neck}<path d="M60 74L52 34l30 14zM140 74l8-40-30 14z" fill="${s}"/><path d="M63 64l-5-20 15 8zM137 64l5-20-15 8z" fill="#ff9fb0" opacity=".8"/><path d="${HEAD}" fill="${s}"/>${shade}<ellipse cx="100" cy="116" rx="22" ry="16" fill="#fff" opacity=".75"/><path d="M94 104h12l-6 7z" fill="${INK}"/><path d="M72 112l-18-4M72 118l-18 2M128 112l18-4M128 118l18 2" stroke="${INK}" stroke-width="2" opacity=".6"/>`,
  ][a.kind];
}
const eyes = a => [
  `<g fill="${INK}"><circle cx="84" cy="92" r="5"/><circle cx="116" cy="92" r="5"/></g><g fill="#fff"><circle cx="86" cy="90" r="1.6"/><circle cx="118" cy="90" r="1.6"/></g>`,
  `<path d="M74 82l18 6M126 82l-18 6" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><g fill="${INK}"><circle cx="85" cy="94" r="4.5"/><circle cx="115" cy="94" r="4.5"/></g>`,
  `<path d="M62 82h76l-6 20H68z" fill="${INK}"/><path d="M68 87h64l-3 9H71z" fill="#ff5a4d"/><path d="M72 88h22l-3 3H73z" fill="#fff" opacity=".6"/>`,
  `<path d="M60 88h80" stroke="${INK}" stroke-width="8"/><g fill="#8fe6ff" stroke="${INK}" stroke-width="6"><circle cx="84" cy="92" r="13"/><circle cx="116" cy="92" r="13"/></g><path d="M77 88l6-5M109 88l6-5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  `<path d="M66 83h30v8c0 8-6 12-14 12s-14-6-16-20zM134 83h-30v8c0 8 6 12 14 12s14-6 16-20z" fill="${INK}"/><path d="M94 85h12" stroke="${INK}" stroke-width="4"/><path d="M72 88l8 9M110 88l8 9" stroke="#fff" stroke-width="2.5" opacity=".5"/>`,
  `<path d="M62 74l74 14" stroke="${INK}" stroke-width="4"/><path d="M104 82h26v10c0 9-6 13-13 13s-13-5-13-13z" fill="${INK}"/><circle cx="84" cy="93" r="5" fill="${INK}"/>`,
  `<path d="M76 94q8-10 16 0M108 94q8-10 16 0" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  `<path d="M70 86h24v11H70zM106 86h24v11h-24z" fill="${INK}"/><path d="M74 91.500h16M110 91.500h16" stroke="#7df0c8" stroke-width="4"/>`,
][a.eyes];
const mouth = (a, h) => [
  `<path d="M88 118q12 10 24 0" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
  `<path d="M90 121h20" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
  `<path d="M84 115h32c-2 11-8 15-16 15s-14-4-16-15z" fill="${INK}"/><path d="M87 116h26v4H88z" fill="#fff"/>`,
  `<path d="M70 106h60l-6 24-12 10H88l-12-10z" fill="${INK}"/><circle cx="82" cy="124" r="7" fill="#7b8794"/><circle cx="118" cy="124" r="7" fill="#7b8794"/><path d="M94 116h12M94 122h12M94 128h12" stroke="#7b8794" stroke-width="3"/>`,
  `<path d="M66 102c8 8 18 6 34 6s26 2 34-6c0 28-14 44-34 44s-34-16-34-44z" fill="${h}"/><path d="M90 119h20" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`,
  `<path d="M86 118h28" stroke="${INK}" stroke-width="4" stroke-linecap="round"/><path d="M89 119l4 9 4-9zM103 119l4 9 4-9z" fill="#fff" stroke="${INK}" stroke-width="1.500"/>`,
][a.mouth];
const hairBack = (a, h) => ({ 3: `<path d="M58 84c-4-34 18-52 42-52s46 18 42 52l6 62c-14 8-82 8-96 0z" fill="${h}"/>`, 5: `<path d="M48 92c-4-44 24-66 52-66s56 22 52 66c-2 28-12 48-24 58H72C60 140 50 120 48 92z" fill="${h}"/>` })[a.hair] || '';
const hairFront = (a, h) => [
  '',
  `<path d="M60 84c-6-36 18-54 46-50 22 2 36 18 34 46-6-12-14-18-24-20-18 8-38 4-48 6-4 4-6 10-8 18z" fill="${h}"/><path d="M84 40c14-6 34-2 42 14" stroke="#fff" stroke-width="4" fill="none" opacity=".25" stroke-linecap="round"/>`,
  `<path d="M88 60c-6-20-2-40 12-50 14 10 18 30 12 50-8-5-16-5-24 0z" fill="${h}"/><path d="M100 14v40" stroke="#fff" stroke-width="3" opacity=".3"/>`,
  `<path d="M60 88c-4-34 14-54 40-54s44 20 40 54c-6-16-18-26-40-28-22 2-34 12-40 28z" fill="${h}"/>`,
  `<circle cx="66" cy="40" r="16" fill="${h}"/><circle cx="134" cy="40" r="16" fill="${h}"/><path d="M62 78c0-28 16-42 38-42s38 14 38 42c-10-12-24-16-38-16s-28 4-38 16z" fill="${h}"/>`,
  `<path d="M60 92c-2-32 14-48 40-48s42 16 40 48c8-44-8-66-40-66S52 48 60 92z" fill="${h}"/><path d="M60 92c-2-32 14-48 40-48s42 16 40 48" fill="none" stroke="#000" stroke-width="5" opacity=".25"/>`,
  `<path d="M62 72c0-24 14-38 38-38s38 14 38 38z" fill="${h}"/><path d="M58 70h70c18 0 28 4 30 12-30-4-66-4-100 0z" fill="${INK}"/><circle cx="100" cy="54" r="7" fill="#fff" opacity=".85"/>`,
  `<path d="M54 66c-4-20 20-36 52-34 30 2 46 14 40 26-4 8-14 8-22 10-22-4-46-4-70-2z" fill="${h}"/><path d="M62 70c24-7 52-7 76 0" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/><circle cx="82" cy="54" r="5" fill="#ffe9b8"/>`,
  `<path d="M58 88c-2-36 16-54 42-54s44 18 42 54" fill="none" stroke="${INK}" stroke-width="9"/><rect x="46" y="78" width="20" height="34" rx="9" fill="${h}"/><rect x="134" y="78" width="20" height="34" rx="9" fill="${h}"/><path d="M56 110c2 16 14 20 28 19" stroke="${INK}" stroke-width="4" fill="none"/><circle cx="86" cy="129" r="4" fill="${h}"/>`,
  `<ellipse cx="100" cy="24" rx="34" ry="9" fill="none" stroke="${h}" stroke-width="7"/><ellipse cx="100" cy="24" rx="34" ry="9" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/>`,
][a.hair];

export function avatarSvg(input, { bare = false } = {}) {
  const a = cleanAvatar(input), s = SKIN[a.skin], h = HAIR[a.hairC];
  return `<svg viewBox="${bare ? '36 8 128 140' : '0 0 200 200'}" aria-hidden="true">${bare ? '' : `<rect width="200" height="200" fill="${BACK[a.back]}"/><path d="M0 132L132 0h68v28L28 200H0z" fill="#fff" opacity=".18"/>`}${hairBack(a, h)}${suit(a, SUIT[a.suitC])}${head(a, s)}${mouth(a, h)}${eyes(a)}${hairFront(a, h)}</svg>`;
}
