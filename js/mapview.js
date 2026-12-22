// Pan, zoom and pin a top-down map. Mouse, touch and keyboard.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export class MapView {
  constructor(root, { onPin } = {}) {
    this.root = root; this.onPin = onPin; this.marks = []; this.lines = []; this.s = 1; this.x = this.y = 0;
    root.classList.add('mapview');
    root.innerHTML = `<div class="mv-stage" tabindex="0" role="application"><img alt="" draggable="false"><svg class="mv-lines"></svg><div class="mv-marks"></div></div>
      <div class="mv-tools"><button type="button" data-z="1.5" aria-label="Zoom in">+</button><button type="button" data-z=".667" aria-label="Zoom out">−</button><button type="button" data-z="0" aria-label="Fit the whole map">Fit</button></div><p class="mv-wait">Loading the map…</p>`;
    this.stage = root.querySelector('.mv-stage'); this.img = root.querySelector('img'); this.svg = root.querySelector('svg'); this.layer = root.querySelector('.mv-marks');
    root.querySelector('.mv-tools').onclick = e => { const z = e.target.dataset.z; if (z === undefined) return; +z ? this.zoom(+z) : this.fit(); };
    this.img.onload = () => { root.dataset.state = 'ok'; this.fit(); };
    this.img.onerror = () => { root.dataset.state = 'error'; root.querySelector('.mv-wait').textContent = 'The map image did not load. Pick the map again to retry.'; };
    this.gestures(); this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(this.stage);
  }
  destroy() { this.ro.disconnect(); }
  setImage(url, label = '') {
    this.marks = []; this.lines = []; this.root.dataset.state = 'wait';
    this.root.querySelector('.mv-wait').textContent = 'Loading the map…';
    this.stage.setAttribute('aria-label', `${label} seen from above.${this.onPin ? ' Click to place your pin, or use the arrow keys to move it.' : ''}`);
    this.img.removeAttribute('src'); this.img.src = url;
  }
  get size() { const w = this.stage.clientWidth, h = this.stage.clientHeight, a = (this.img.naturalWidth || 1) / (this.img.naturalHeight || 1); return w / h > a ? [h * a, h, w, h] : [w, w / a, w, h]; }
  fit() { this.s = 1; const [iw, ih, w, h] = this.size; this.x = (w - iw) / 2; this.y = (h - ih) / 2; this.draw(); }
  /** Zoom so the given points (0..1) are all comfortably in view. */
  focus(pts) {
    const [iw, ih, w, h] = this.size, xs = pts.map(p => p[0] * iw), ys = pts.map(p => p[1] * ih);
    const bw = Math.max(...xs) - Math.min(...xs) + iw * .3, bh = Math.max(...ys) - Math.min(...ys) + ih * .3;
    this.s = clamp(Math.min(w / bw, h / bh), 1, 4);
    this.x = w / 2 - (Math.max(...xs) + Math.min(...xs)) / 2 * this.s; this.y = h / 2 - (Math.max(...ys) + Math.min(...ys)) / 2 * this.s; this.bound(); this.draw();
  }
  zoom(k, cx = this.stage.clientWidth / 2, cy = this.stage.clientHeight / 2) {
    const s = clamp(this.s * k, 1, 8), f = s / this.s; this.x = cx - (cx - this.x) * f; this.y = cy - (cy - this.y) * f; this.s = s; this.bound(); this.draw();
  }
  bound() {
    const [iw, ih, w, h] = this.size, W = iw * this.s, H = ih * this.s;
    this.x = W <= w ? (w - W) / 2 : clamp(this.x, w - W, 0); this.y = H <= h ? (h - H) / 2 : clamp(this.y, h - H, 0);
  }
  toMap(px, py) { const [iw, ih] = this.size; return [(px - this.x) / (iw * this.s), (py - this.y) / (ih * this.s)]; }
  /** marks: {x, y, el, r?}; lines: {a:[x,y], b:[x,y], color} */
  set(marks, lines = []) { this.marks = marks; this.lines = lines; this.layer.replaceChildren(...marks.map(m => m.el)); this.draw(); }
  draw() {
    const [iw, ih, w, h] = this.size, W = iw * this.s, H = ih * this.s, P = (x, y) => [this.x + x * W, this.y + y * H];
    this.img.style.cssText = `width:${iw}px;height:${ih}px;transform:translate(${this.x}px,${this.y}px) scale(${this.s})`;
    for (const m of this.marks) {
      const [x, y] = P(m.x, m.y); m.el.style.transform = `translate(${x}px,${y}px)`;
      if (m.r) { const d = m.r * Math.min(W, H) * 2; m.el.style.width = m.el.style.height = d + 'px'; m.el.style.margin = `${-d / 2}px 0 0 ${-d / 2}px`; }
    }
    this.svg.setAttribute('viewBox', `0 0 ${w || 1} ${h || 1}`);
    this.svg.innerHTML = this.lines.map(l => { const [a, b] = P(...l.a), [c, d] = P(...l.b); return `<path d="M${a} ${b}L${c} ${d}" stroke="${l.color}"/>`; }).join('');
  }
  gestures() {
    const el = this.stage, pts = new Map(); let moved = 0, pinch = 0;
    const at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); if (pts.size === 1) moved = 0; pinch = 0; });
    el.addEventListener('pointermove', e => {
      const o = pts.get(e.pointerId); if (!o) return; const p = at(e);
      if (pts.size === 1) { moved += Math.hypot(p[0] - o[0], p[1] - o[1]); if (moved > 6) { this.x += p[0] - o[0]; this.y += p[1] - o[1]; this.bound(); this.draw(); } }
      pts.set(e.pointerId, p);
      if (pts.size === 2) { moved = 99; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; }
    });
    const up = e => { const had = pts.delete(e.pointerId); pinch = 0; if (had && e.type === 'pointerup' && !pts.size && moved <= 6) this.pin(...this.toMap(...at(e))); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); this.zoom(Math.exp(-e.deltaY * .0016), ...at(e)); }, { passive: false });
    el.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (d && this.onPin) { e.preventDefault(); const k = (e.shiftKey ? .05 : .01), m = this.last || [.5, .5]; this.pin(clamp(m[0] + d[0] * k, 0, 1), clamp(m[1] + d[1] * k, 0, 1)); }
      else if (e.key === '+' || e.key === '=') this.zoom(1.5); else if (e.key === '-') this.zoom(.667);
    });
  }
  pin(x, y) { if (!this.onPin || this.root.dataset.state !== 'ok' || x < 0 || y < 0 || x > 1 || y > 1) return; this.last = [x, y]; this.onPin(x, y); }
}
