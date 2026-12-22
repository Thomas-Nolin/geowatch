// Small shared helpers: elements, theme, sound, background and toasts.
export const $ = (s, r = document) => r.querySelector(s);
/** el('div.card', {onclick}, child, 'text') - text always goes in as text, never as HTML. */
export function el(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.'), n = document.createElement(name || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'html') n.innerHTML = v; else if (k === 'style') n.style.cssText = v;
    else if (k.startsWith('on')) n[k] = v; else if (['value', 'checked', 'disabled'].includes(k)) n[k] = v; else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
}
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('gw-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('gw-' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

const mq = matchMedia('(prefers-color-scheme: dark)');
export const isDark = () => (store.get('theme') ?? (mq.matches ? 'dark' : 'light')) === 'dark';
export function applyTheme() {
  document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
  document.querySelectorAll('[data-theme-toggle]').forEach(b => { b.textContent = isDark() ? 'Light mode' : 'Dark mode'; });
}
export function setupTheme() { applyTheme(); mq.addEventListener('change', applyTheme); document.querySelectorAll('[data-theme-toggle]').forEach(b => { b.onclick = () => { store.set('theme', isDark() ? 'light' : 'dark'); applyTheme(); }; }); }

let toastTimer;
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 4200); }

let ac;
const tone = (f, t, d, v = .06, type = 'triangle') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t + d); o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + d); };
const SOUNDS = { pin: [[520, 0, .07]], lock: [[440, 0, .09], [660, .07, .14]], tick: [[900, 0, .05]], go: [[392, 0, .1], [523, .09, .1], [784, .18, .22]], reveal: [[330, 0, .12], [494, .1, .25]], win: [[523, 0, .14], [659, .12, .14], [784, .24, .14], [1047, .36, .4]] };
export const soundOn = () => store.get('sound', true);
export function sound(n) { if (!soundOn()) return; try { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); SOUNDS[n].forEach(s => tone(...s)); } catch { /* no audio */ } }

/** Contour lines, like a survey map. Drawn once from a fixed seed. */
export function contours(svg) {
  let seed = 7; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, out = [];
  for (const [cx, cy, n, gap] of [[250, 230, 9, 44], [1240, 690, 12, 46], [980, 60, 5, 40]]) {
    const w = [2, 3, 5].map(k => [k, r() * 6.28, .16 / k]);
    for (let i = 1; i <= n; i++) {
      const p = []; for (let a = 0; a < 48; a++) { const t = a / 48 * 6.2832, k = 1 + w.reduce((s, [f, o, m]) => s + Math.sin(t * f + o + i * .09) * m, 0); p.push([cx + Math.cos(t) * i * gap * k * 1.25, cy + Math.sin(t) * i * gap * k]); }
      let d = ''; p.forEach((q, j) => { const z = p[(j + 1) % 48], m = [(q[0] + z[0]) / 2, (q[1] + z[1]) / 2]; d += j ? `Q${q[0].toFixed(0)} ${q[1].toFixed(0)} ${m[0].toFixed(0)} ${m[1].toFixed(0)}` : `M${m[0].toFixed(0)} ${m[1].toFixed(0)}`; });
      d += `Q${p[0][0].toFixed(0)} ${p[0][1].toFixed(0)} ${((p[0][0] + p[1][0]) / 2).toFixed(0)} ${((p[0][1] + p[1][1]) / 2).toFixed(0)}`;
      out.push(`<path d="${d}"${i % 4 ? '' : ' class="major"'}/>`);
    }
  }
  svg.setAttribute('viewBox', '0 0 1440 900'); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.innerHTML = out.join('');
}
