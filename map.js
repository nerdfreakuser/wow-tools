// A map you can drag and zoom. Pictures come from maps/<land>/<zoom>/<row>_<col>.webp; the route is drawn on top.
class RealMap {
  constructor(el, tiles, g, o) {
    Object.assign(this, { el, T: tiles, g, o, pics: new Map(), step: null, leg: null });
    this.have = Object.fromEntries(Object.entries(tiles.t).map(([z, l]) => [z, new Set(l)]));
    const name = o.W.continent(g.pts[0]);
    el.innerHTML = `<svg tabindex="0" role="application" aria-label="Map of ${o.esc(name)} with the route drawn on it. Arrow keys move it, plus and minus zoom."><g class="pics"></g><g class="over"></g></svg><h3>${o.esc(name)}</h3><div class="zoom"><button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">−</button><button type="button" data-z="all">Whole route</button></div><p class="lost" role="status"></p>`;
    this.svg = el.querySelector('svg'); if (tiles.bg) this.svg.style.background = tiles.bg; this.P = el.querySelector('.pics'); this.O = el.querySelector('.over');
    this.w = el.clientWidth || 600; this.h = el.clientHeight || 400; this.whole(); this.events();
    new ResizeObserver(() => { if (!el.isConnected || !el.clientWidth || el.clientWidth === this.w) return; this.w = el.clientWidth; this.h = el.clientHeight; this.moved ? this.draw() : this.whole(); }).observe(el);
  }
  px(x, y) { return [this.w / 2 - (y - this.cy) * this.s, this.h / 2 - (x - this.cx) * this.s]; }
  fit(p, min = 700) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    this.s = Math.min(this.w * .78 / Math.max(d - c, min), this.h * .68 / Math.max(b - a, min)); this.cx = (a + b) / 2; this.cy = (c + d) / 2; this.draw();
  }
  whole() { this.moved = false; this.step = this.leg = null; const p = this.g.pts.map(q => [q.x, q.y]); for (const l of this.g.lines) if (l[3]?.real) p.push(...l[3].real.pts); this.fit(p, 1500); }
  look(s, leg) { this.moved = true; this.step = s; this.leg = leg == null ? null : +leg; const d = this.leg == null ? null : s.real.steps[this.leg]; this.fit(d ? s.real.run.slice(d.from, d.to + 1).map(q => [q.x, q.y]) : s.real.pts, d ? 260 : 400); }
  zoom(f, X = this.w / 2, Y = this.h / 2) {
    const x = this.cx - (Y - this.h / 2) / this.s, y = this.cy - (X - this.w / 2) / this.s, s = Math.max(Math.min(this.w / this.T.w, this.h / this.T.h) / this.T.u * .9, Math.min(1.3, this.s * f));
    this.moved = true; this.s = s; this.cx = x + (Y - this.h / 2) / s; this.cy = y + (X - this.w / 2) / s; this.draw();
  }
  move(dx, dy) { this.moved = true; this.cy += dx / this.s; this.cx += dy / this.s; this.draw(); }
  draw() {
    const T = this.T; this.cx = Math.max(T.x - T.h * T.u, Math.min(T.x, this.cx)); this.cy = Math.max(T.y - T.w * T.u, Math.min(T.y, this.cy));
    if (!this.busy) { this.busy = true; requestAnimationFrame(() => { this.busy = false; this.paint(); }); }
  }
  // a picture that fails to load is tried again, waiting longer each time, for as long as it is on the map
  fetch(i, url) {
    let n = 0;
    i.addEventListener('load', () => { n = 0; delete i.dataset.lost; this.tell(); });
    i.addEventListener('error', () => { if (!i.isConnected) return; if (++n > 1) { i.dataset.lost = 1; this.tell(); } setTimeout(() => { if (i.isConnected) i.setAttribute('href', `${url}&try=${n}`); }, Math.min(15000, 500 * 2 ** n)); });
    i.setAttribute('href', url);
  }
  tell() { const t = this.P.querySelector('[data-lost]') ? 'Part of this map didn’t load. Trying again…' : '', p = this.el.querySelector('.lost'); if (p.textContent !== t) p.textContent = t; }
  paint() {
    const { T, w, h, s } = this, dpr = Math.min(2, devicePixelRatio || 1); this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    let z = 2; while (z > 0 && s * T.u * 2 ** (2 - z) * dpr < .72) z--;
    const size = 512 * T.u * 2 ** (2 - z), S = size * s, want = new Set(), [ox, oy] = this.px(T.x, T.y);
    const add = (z, r, c, S) => { const k = `${z}/${r}_${c}`; if (!this.have[z].has(`${r}_${c}`)) return; want.add(k); let i = this.pics.get(k);
      if (!i) { i = document.createElementNS('http://www.w3.org/2000/svg', 'image'); this.fetch(i, `maps/${this.o.file}/${k}.webp?v=1`); i.setAttribute('preserveAspectRatio', 'none'); this.pics.set(k, i); const after = [...this.P.children].find(q => +q.dataset.z > z); i.dataset.z = z; this.P.insertBefore(i, after || null); }
      i.setAttribute('x', ox + c * S); i.setAttribute('y', oy + r * S); i.setAttribute('width', S + .6); i.setAttribute('height', S + .6); };
    const cover = (z, S) => { for (let r = Math.max(0, Math.floor(-oy / S)); r * S + oy < h; r++) for (let c = Math.max(0, Math.floor(-ox / S)); c * S + ox < w; c++) add(z, r, c, S); };
    if (z) cover(0, 512 * T.u * 4 * s); cover(z, S); // the coarse picture stays underneath while sharp ones load
    for (const [k, i] of this.pics) if (!want.has(k)) { i.remove(); this.pics.delete(k); }
    this.tell(); this.O.innerHTML = this.over();
  }
  over() {
    const { o, g, w, h, s } = this, { W, r, a, b, esc } = o, f = n => n.toFixed(1), at = p => this.px(p.x, p.y), seen = ([x, y], m = 0) => x > -m && x < w + m && y > -m && y < h + m, here = p => p && p.m === g.m && W.sheet(p.m, p.x, p.y) === g.k;
    const boxes = [], text = ([x, y], t, size, fill, halo, force, weight = 700) => { const tw = t.length * size * .5, L = Math.max(4, Math.min(w - tw - 4, x - tw / 2)); y = Math.max(size + (L < 230 ? 36 : 2), Math.min(h - 6, y)); const B = [L - 3, y - size, L + tw + 3, y + 5]; if (!force && boxes.some(q => B[0] < q[2] && B[2] > q[0] && B[1] < q[3] && B[3] > q[1])) return ''; boxes.push(B); return `<text x="${f(L)}" y="${f(y)}" font-size="${size}" font-weight="${weight}" fill="${fill}" stroke="${halo}" stroke-width="4">${esc(t)}</text>`; };
    let out = '', marks = '', names = ''; const drawn = new Set();
    for (const [p, q, k, st] of g.lines) {
      const A = at(p), B = at(q);
      if (st.real) { if (drawn.has(st)) continue; drawn.add(st); const d = 'M' + st.real.pts.map(v => this.px(...v)).map(v => f(v[0]) + ' ' + f(v[1])).join('L'), dim = this.step && this.step !== st ? ' opacity=".45"' : '';
        out += `<g${dim}><path d="${d}" stroke="#fff3cf" stroke-width="7" stroke-opacity=".55"/><path d="${d}" stroke="#3a0d03" stroke-width="7.5" stroke-dasharray=".1 11"/><path d="${d}" stroke="#d3260f" stroke-width="4.6" stroke-dasharray=".1 11"/></g>`; continue; }
      const c = ['taxi', 'boat', 'zeppelin', 'airship'].includes(k) ? .08 : 0, d = `M${f(A[0])} ${f(A[1])}Q${f((A[0] + B[0]) / 2 + (B[1] - A[1]) * c)} ${f((A[1] + B[1]) / 2 - (B[0] - A[0]) * c)} ${f(B[0])} ${f(B[1])}`, walk = k === 'walk';
      out += `<path d="${d}" stroke="#3a0d03" stroke-width="6.5" stroke-dasharray="${walk ? '.1 11' : ''}"/><path d="${d}" stroke="${walk ? '#d3260f' : '#ffd24a'}" stroke-width="3.6" stroke-dasharray="${walk ? '.1 11' : '11 6'}"/>`;
    }
    const end = r ? r.steps[r.steps.length - 1]?.to : b, pin = (p, t, c) => { if (!here(p)) return; const q = at(p); if (!seen(q, 20)) return; marks += `<path transform="translate(${f(q[0])} ${f(q[1])})" d="M0 0C-4-9-11-13-11-21a11 11 0 0 1 22 0C11-13 4-9 0 0z" fill="${c}" stroke="#fff6dc" stroke-width="2.5"/>`; names += text([q[0], q[1] + 19], t, 18, '#2c1a0c', '#fff3cf', true, 800); };
    pin(a, a?.name, '#1f7a3a'); pin(end, b?.name, '#b3210f');
    if (r) { const dots = [], said = new Set([a?.name, b?.name]); for (const st of r.steps) for (const p of [st.from, st.to]) { if (!here(p) || 'sg'.includes(p.kind)) continue; const q = at(p); if (!seen(q) || dots.some(v => Math.hypot(v[0] - q[0], v[1] - q[1]) < 9)) continue; dots.push(q); marks = `<circle cx="${f(q[0])}" cy="${f(q[1])}" r="5.5" fill="#fff3cf" stroke="#4a1a08" stroke-width="2.5"/>` + marks; const t = W.label(p, p.kind === 'l'); if (!said.has(t)) { said.add(t); names += text([q[0], q[1] - 11], t, 16, '#2c1a0c', '#fff3cf', false); } } }
    // numbers where each written direction ends
    const L = this.step?.real?.steps; if (L) L.forEach((d, i) => { if (i === L.length - 1 && this.leg !== i) return; const q = at(d); if (!seen(q)) return; const on = this.leg === i; marks += `<g><circle cx="${f(q[0])}" cy="${f(q[1])}" r="11" fill="${on ? '#b3210f' : '#2a1509'}" stroke="#ffd977" stroke-width="2"/><text x="${f(q[0])}" y="${f(q[1] + 5)}" text-anchor="middle" font-size="14" font-weight="800" fill="#fff3cf">${i + 1}</text></g>`; });
    let places = '';
    if (s > .055) for (const p of W.places) if (p.m === g.m && p.k !== 'z' && W.sheet(p.m, p.x, p.y) === g.k && (p.k !== 'd' || s > .1)) { const q = at(p); if (seen(q, -14) && p.name !== a?.name && p.name !== b?.name) places += text(q, p.name, 14, '#3b2509', '#f3e2b4', false); }
    const zones = W.zones.filter(z => z[1] === g.m && W.sheet(z[1], (z[2] + z[4]) / 2, (z[3] + z[5]) / 2) === g.k && z[0] !== a?.name && z[0] !== b?.name).map(z => { const q = this.px((z[2] + z[4]) / 2, (z[3] + z[5]) / 2); return seen(q, -20) ? text(q, z[0], s > .055 ? 19 : 14, '#4a3208', '#f6e7bf', false, 800) : ''; }).join('');
    return `<g opacity=".95">${zones}${places}</g><g fill="none" stroke-linecap="round" stroke-linejoin="round">${out}</g>${marks}${names}`;
  }
  events() {
    const el = this.svg, pt = new Map(); let d0 = 0;
    this.el.querySelector('.zoom').addEventListener('click', e => { const z = e.target.closest('button')?.dataset.z; if (z === 'all') this.whole(); else if (z) this.zoom(z === 'in' ? 1.7 : 1 / 1.7); });
    const where = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.h / r.height]; };
    el.addEventListener('pointerdown', e => { pt.set(e.pointerId, where(e)); el.setPointerCapture(e.pointerId); d0 = 0; });
    el.addEventListener('pointermove', e => {
      const p = pt.get(e.pointerId); if (!p) return; const q = where(e); pt.set(e.pointerId, q);
      if (pt.size === 1) { this.move(q[0] - p[0], q[1] - p[1]); return; }
      const [A, B] = [...pt.values()], d = Math.hypot(A[0] - B[0], A[1] - B[1]); if (d0) this.zoom(d / d0, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2); d0 = d;
    });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => { pt.delete(e.pointerId); d0 = 0; });
    // the wheel scrolls the page until the map has been clicked, so nobody gets stuck on it
    el.addEventListener('wheel', e => { if (!e.ctrlKey && document.activeElement !== el) return; e.preventDefault(); this.zoom(Math.exp(-e.deltaY / 420), ...where(e)); }, { passive: false });
    el.addEventListener('dblclick', e => this.zoom(1.8, ...where(e)));
    el.addEventListener('keydown', e => { const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (k) this.move(...k); else if (e.key === '+' || e.key === '=') this.zoom(1.5); else if (e.key === '-') this.zoom(1 / 1.5); else return; e.preventDefault(); });
  }
}
