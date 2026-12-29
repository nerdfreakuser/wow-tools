// Real walking paths over the terrain, and directions written from them. Used by the page and by the Claude skill.
// Grids are made by tools/terrain. Cells: 0 blocked, 1 swim, 2 open ground, 3 road or floor.
(root => {
const COMPASS = ['north', 'north-west', 'west', 'south-west', 'south', 'south-east', 'east', 'north-east']; // +x is north, +y is west
const COST = [0, 3.6, 1.8, 1], SWIM = 4.7, STEEP = 3.5, ISLE = 600; // a piece of ground with fewer cells than this is a door or a cave that the map cut off by mistake. Undercity (929) really is apart
const NEW = new Set(['Riverglades', 'Gilneas', 'Ruins of Gilneas', "Shen'dralas", 'Mount Hyjal', 'Dragonmaw Retreat', 'Skywatcher Plateau', 'Gloomrise', "Camp Gev'rek", 'Thalassian Vanguard Camp']);
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const round = y => y < 95 ? Math.max(10, Math.round(y / 10) * 10) : Math.round(y / 50) * 50;

// Dire Maul: F foot of the outside steps, X where the hall meets the cross corridor, C the courtyard, then the doors. x, y, how near counts
const SPOTS = { F: [-4433, 1331, 14], X: [-4046, 1121, 14], C: [-3942, 1123, 14], E: [-3760, 935, 14], S: [-3984, 772, 14], W: [-3823, 1250, 14], N: [-3520, 1090, 14] };
const HALLS = {
  FX: 'Climb the big steps and go in. Follow the hall north, then east, then north again, until it meets a corridor running east and west',
  XS: 'Go east along the corridor to its far end, then north, then take the narrow passage east',
  XC: 'Go east along the corridor and take the first opening north, then go west and down the steps on the north side into the courtyard',
  CE: 'Go east along the south side of the courtyard, then north up its east side on the lower path. At the end go east up the ramp',
  CW: 'Go west along the south side of the courtyard, then north up its west side. At the end go west and up the ramp',
  CN: 'Go north up onto the terrace, pass the arena pit on its west side, then go down and up the steps at the far end',
  XF: 'Follow the hall south, then west, then south again, and go down the big steps outside',
  SX: 'Go west along the narrow passage, then south, then west along the corridor to the main hall',
  CX: 'Go up the steps at the south end, then east, then south through the side passage, and west along the corridor to the main hall',
  EC: 'Go west down the ramp, south along the east side of the courtyard, then west to the steps at its south end',
  WC: 'Go down and east, south along the west side of the courtyard, then east to the steps at its south end',
  NC: 'Go south down and up the steps, pass the arena pit on its west side, and carry on to the south end of the courtyard'
};
class Ground {
  // buf: [json length u32][json][cells, 4 to a byte][area index per 4x4 cells, u16]
  constructor(buf) {
    const u8 = new Uint8Array(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength), n = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true);
    Object.assign(this, JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n)))); // m, x0, y0 (north-west corner), cell, w, h, areas, spans
    const c = this.w * this.h, q = u8.subarray(4 + n, 4 + n + (c >> 2)); this.g = new Uint8Array(c);
    for (let i = 0; i < c; i++) this.g[i] = q[i >> 2] >> (i & 3) * 2 & 3;
    const a = 4 + n + (c >> 2), e = a + (this.w >> 2) * (this.h >> 2) * 2; this.aw = this.w >> 2; this.ar = new Uint16Array(u8.slice(a, e).buffer);
    this.st = this.steep ? u8.slice(e) : null; // a bit per cell: hillside a player can only just climb, or not at all in places (tools/terrain/roads.py)
  }
  // the ground as version v has it: land that only WoW Forever added is closed in the others
  as(v) {
    this.isles = this.m < 2 && ['forever', 'era', 'tbc', 'wrath'].includes(v); // these maps leave a few doors and caves on tiny islands of ground
    if (v === 'forever' || v === 'mop' || v === 'retail' || this.m > 1) return this; if (this.old) return this.old;
    const o = this.old = Object.create(this), g = o.g = this.g.slice(), shut = this.areas.map(a => NEW.has(a[0]) || NEW.has(a[1]));
    for (let i = 0; i < g.length; i++) { const k = this.ar[((i / this.w | 0) >> 2) * this.aw + (i % this.w >> 2)]; if (k && shut[k - 1]) g[i] = 0; }
    return o;
  }
  at(x, y) { return [Math.floor((this.x0 - x) / this.cell), Math.floor((this.y0 - y) / this.cell)]; }
  pos(r, c) { return [this.x0 - (r + .5) * this.cell, this.y0 - (c + .5) * this.cell]; }
  hill(i) { return this.st !== null && (this.st[i >> 3] >> (i & 7) & 1) === 1; }
  // what a step onto this cell costs, for a cell that isn't blocked
  fare(r, c) { const i = r * this.w + c, v = this.g[i]; return v === 2 && this.hill(i) ? STEEP : COST[v]; }
  get(r, c) { return r < 0 || c < 0 || r >= this.h || c >= this.w ? 0 : this.g[r * this.w + c]; }
  area(r, c) { const i = this.ar[(r >> 2) * this.aw + (c >> 2)]; return i ? this.areas[i - 1] : null; } // [name, zone, level]
  // which connected piece of ground a spot is on, as [piece, cells in it]; null when it is off the map, like a door deep in a cliff
  piece(x, y) {
    if (!Object.hasOwn(this, 'pc')) { const { w, g } = this, N = g.length, L = this.pc = new Uint16Array(N), Q = new Int32Array(N), n = this.pn = [0];
      for (let s = 0; s < N; s++) { if (L[s] || !g[s]) continue; const id = Math.min(n.length, 65535); let a = 0, b = 1; Q[0] = s; L[s] = id; const add = k => { if (!L[k] && g[k]) { L[k] = id; Q[b++] = k; } };
        while (a < b) { const u = Q[a++], c = u % w; if (c) add(u - 1); if (c < w - 1) add(u + 1); if (u >= w) add(u - w); if (u + w < N) add(u + w); } n[id] = b; } }
    const c = this.snap(x, y), q = c && this.pos(...c), id = c && this.pc[c[0] * this.w + c[1]]; return c && Math.hypot(q[0] - x, q[1] - y) < 100 ? [id, this.pn[id]] : null;
  }
  // the nearest cell of the piece the other end is on, or of the main land if that end is cut off too
  shore([r, c], max, o) { const id = o[1] > ISLE ? o[0] : this.pn.indexOf(this.pn.reduce((a, b) => Math.max(a, b))); let b = null, bd = max; for (let i = -max; i <= max; i++) for (let j = -max; j <= max; j++) { const d = Math.hypot(i, j); if (d < bd && this.get(r + i, c + j) > 1 && this.pc[(r + i) * this.w + c + j] === id) { bd = d; b = [r + i, c + j]; } } return b; }
  // no path was found between two spots, though the map covers both well: there is none, or only a long way round. No guessing then
  apart(a, b) { const p = this.piece(...a), q = this.piece(...b); return !!p && !!q && (p[0] === q[0] || Math.min(p[1], q[1]) > ISLE); }
  zoneAt(x, y) { const a = this.area(...this.at(x, y)); return a && a[1]; }
  snap(x, y, max = 30) {
    const [r, c] = this.at(x, y); let b = null, bd = 1e9;
    for (let k = 0; k <= max && k <= bd + 3; k++) for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j += Math.abs(i) === k ? 1 : 2 * k || 1) { const v = this.get(r + i, c + j); if (!v) continue; const d = Math.hypot(i, j) + (v === 1 ? 8 : 0); if (d < bd) { bd = d; b = [r + i, c + j]; } }
    return b;
  }
  // pts: world points the planner chose. The path stays near that line, because it already avoids enemy towns, but need not touch each one.
  // foes: enemy towns [{ name, x, y, r, R }]. The path bends round them where it can; path.foes lists those it still comes close to.
  path(pts, foes = []) {
    const ends = [pts[0], pts[pts.length - 1]], shun = foes.filter(f => !ends.some(p => Math.hypot(p[0] - f.x, p[1] - f.y) < f.R)), p = this.route(pts, 110, shun) || this.route(pts, 420, shun);
    if (p) p.foes = foes.map(f => [f, p.run.findIndex(q => Math.hypot(q.x - f.x, q.y - f.y) < f.r)]).filter(q => q[1] >= 0); return p;
  }
  route(pts, pad, foes = []) {
    let A = this.snap(...pts[0]), B = this.snap(...pts[pts.length - 1]), short = [0, 0]; if (!A || !B) return null;
    if (this.isles) { const p = this.piece(...pts[0]), q = this.piece(...pts[pts.length - 1]); if (p && q && p[0] !== q[0]) [A, B] = [[p, A, pts[0], q], [q, B, pts[pts.length - 1], p]].map(([i, c, at, o], k) => { const n = i[1] > ISLE ? null : this.shore(c, 30, o); if (!n) return c; short[k] = hyp(this.pos(...n), at); return n; }); }
    const line = pts.map(p => this.at(...p)) , all = [...line, A, B];
    const r0 = Math.max(0, Math.min(...all.map(p => p[0])) - pad), r1 = Math.min(this.h - 1, Math.max(...all.map(p => p[0])) + pad), c0 = Math.max(0, Math.min(...all.map(p => p[1])) - pad), c1 = Math.min(this.w - 1, Math.max(...all.map(p => p[1])) + pad);
    const W = c1 - c0 + 1, H = r1 - r0 + 1, N = W * H, cost = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), g = this.g, w = this.w;
    const BW = (W >> 3) + 1, far = new Float32Array(BW * ((H >> 3) + 1)); // extra cost away from the line, per 8x8 block
    for (let i = 0; i < far.length; i++) { const r = (Math.floor(i / BW) << 3) + 4 + r0, c = (i % BW << 3) + 4 + c0; let d = 1e9;
      for (let k = 0; k < line.length; k++) { const p = line[k], q = line[Math.min(k + 1, line.length - 1)], vr = q[0] - p[0], vc = q[1] - p[1], L = vr * vr + vc * vc, t = L ? Math.max(0, Math.min(1, ((r - p[0]) * vr + (c - p[1]) * vc) / L)) : 0; d = Math.min(d, Math.hypot(p[0] + vr * t - r, p[1] + vc * t - c)); }
      far[i] = 1 + Math.max(0, d - 45) / 60; }
    let fo = null; // extra cost near enemy towns, per cell
    for (const f of foes) { const [r, c] = this.at(f.x, f.y), n = Math.ceil(f.R / this.cell); if (r + n < r0 || r - n > r1 || c + n < c0 || c - n > c1) continue; fo ||= new Float32Array(N).fill(1);
      for (let i = Math.max(r0, r - n); i <= Math.min(r1, r + n); i++) for (let j = Math.max(c0, c - n); j <= Math.min(c1, c + n); j++) { const d = Math.hypot(i - r, j - c) / n; if (d < 1) { const q = (i - r0) * W + j - c0; fo[q] = Math.max(fo[q], 2 + 10 * (1 - d)); } } }
    const mul = fo && ((r, c) => fo[(r - r0) * W + c - c0] || 1);
    const heap = [], key = [], push = (i, f) => { let k = heap.length; heap.push(i); key.push(f); while (k) { const p = k - 1 >> 1; if (key[p] <= f) break; heap[k] = heap[p]; key[k] = key[p]; k = p; } heap[k] = i; key[k] = f; };
    const pop = () => { const top = heap[0], i = heap.pop(), f = key.pop(), n = heap.length; if (n) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && key[c + 1] < key[c]) c++; if (key[c] >= f) break; heap[k] = heap[c]; key[k] = key[c]; k = c; } heap[k] = i; key[k] = f; } return top; };
    const s = (A[0] - r0) * W + A[1] - c0, e = (B[0] - r0) * W + B[1] - c0, h = i => Math.hypot((i / W | 0) - (B[0] - r0), i % W - (B[1] - c0)), done = new Uint8Array(N); cost[s] = 0; push(s, 0);
    while (heap.length) {
      const u = pop(); if (u === e) break; if (done[u]) continue; done[u] = 1; const r = u / W | 0, c = u % W;
      for (let dr = -1; dr < 2; dr++) for (let dc = -1; dc < 2; dc++) {
        if (!dr && !dc) continue; const R = r + dr, C = c + dc; if (R < 0 || C < 0 || R >= H || C >= W) continue;
        const v = g[(R + r0) * w + C + c0]; if (!v) continue; const n = R * W + C; if (done[n]) continue;
        if (dr && dc && (!g[(r + r0) * w + C + c0] || !g[(R + r0) * w + c + c0])) continue; // no squeezing between corners
        const j = (R + r0) * w + C + c0; let k = COST[v]; if (v === 2) { if (this.hill(j)) k = STEEP; if (!g[j - 1] || !g[j + 1] || !g[j - w] || !g[j + w]) k += .5; }
        const x = cost[u] + (dr && dc ? 1.41421 : 1) * k * far[(R >> 3) * BW + (C >> 3)] * (fo ? fo[n] : 1); if (x < cost[n]) { cost[n] = x; prev[n] = u; push(n, x + h(n)); }
      }
    }
    if (!isFinite(cost[e])) return null;
    let cells = []; for (let u = e; u >= 0; u = prev[u]) cells.push([(u / W | 0) + r0, u % W + c0]); cells.reverse();
    const f = this.finish(this.pull(cells, mul)), e0 = pts[0], e1 = pts[pts.length - 1], z = f.pts;
    f.off = Math.hypot(z[0][0] - e0[0], z[0][1] - e0[1]) + Math.hypot(z[z.length - 1][0] - e1[0], z[z.length - 1][1] - e1[1]); f.short = short; return f;
  }
  // walking distance between two points, with swimming counted as slower, and long swims as something to avoid; null if this ground can't tell
  yards(a, b, foes) { const p = this.path([a, b], foes); this.last = p; this.hits = p ? p.foes.length : 0; if (p && this.m > 1 && this.m !== 2991 && p.swim > 900) return null; /* nobody swims round Northrend */ return p && p.off - p.short[0] - p.short[1] < 130 ? p.yards + p.swim * .5 + Math.max(0, p.swim - 150) * 2 + p.off : null; }
  // straighten the zigzag of grid steps across open ground, without leaving a road or cutting a corner
  walkLine(a, b, mul) { const n = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) * 2; let s = 0; for (let i = 1; i <= n; i++) { const r = Math.round(a[0] + (b[0] - a[0]) * i / n), c = Math.round(a[1] + (b[1] - a[1]) * i / n), v = this.get(r, c); if (!v) return Infinity; s += this.fare(r, c) * (mul ? mul(r, c) : 1); } return n ? s / n * Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; }
  pull(c, mul) {
    const acc = [0]; for (let i = 1; i < c.length; i++) acc.push(acc[i - 1] + hyp(c[i], c[i - 1]) * this.fare(...c[i]) * (mul ? mul(...c[i]) : 1));
    const out = [c[0]]; let i = 0;
    while (i < c.length - 1) { let j = i + 1; for (const step of [96, 48, 24, 12, 6, 3, 2]) { const k = Math.min(c.length - 1, i + step); if (k > j && this.walkLine(c[i], c[k], mul) <= (acc[k] - acc[i]) * 1.015) { j = k; break; } } out.push(c[j]); i = j; }
    return out;
  }
  finish(c) {
    const p = c.map(q => this.pos(...q)); let y = 0, road = 0, swim = 0; const run = []; // run: one sample every half cell
    for (let i = 1; i < c.length; i++) { const L = hyp(p[i], p[i - 1]), n = Math.max(1, Math.round(L / this.cell * 2)); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n, r = c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, q = c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t, R = Math.round(r), Q = Math.round(q), v = this.get(R, Q); run.push({ x: p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, y: p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, d: y + L * t, v, a: this.area(R, Q) }); } y += L; }
    for (let i = 1; i < run.length; i++) { const d = run[i].d - run[i - 1].d; if (run[i].v === 3) road += d; if (run[i].v === 1) swim += d; }
    return { pts: p, yards: y, road, swim, run };
  }
  // [{ text, warn, x, y, zone, from, to }] : from and to index path.run
  // how risky the areas on the way are: 2 when 60 yards or more lie in areas 4 levels above the player (where directions() warns), 3 when 10 above. home: ground that friendly guards hold, which doesn't count
  risk(path, level, home) {
    let a = 0, b = 0; path.run.forEach((q, i) => { const L = i && q.a ? q.d - path.run[i - 1].d : 0; if (!L || q.a[2] < level + 4 || home(q)) return; a += L; if (q.a[2] >= level + 10) b += L; });
    return b >= 60 ? 3 : a >= 60 ? 2 : 0;
  }
  // the highest area level that at least 60 yards of the path lie in or above, home ground left out
  peak(path, home) {
    const by = {}; path.run.forEach((q, i) => { const L = i && q.a ? q.d - path.run[i - 1].d : 0; if (L && !home(q)) by[q.a[2]] = (by[q.a[2]] || 0) + L; });
    let sum = 0; for (const l of Object.keys(by).map(Number).sort((a, b) => b - a)) if ((sum += by[l]) >= 60) return l; return 0;
  }
  directions(path, o) { return this.inside(path, o) || this.legs(path, o); }
  // Dire Maul is all halls and floors, where "head north for 90 yards" helps nobody: written directions from landmark to landmark
  inside(path, o) {
    if (this.m % 100 !== 1) return null;
    const run = path.run, hit = []; run.forEach((q, i) => { for (const k in SPOTS) { const d = Math.hypot(q.x - SPOTS[k][0], q.y - SPOTS[k][1]); if (d > SPOTS[k][2]) continue; const l = hit[hit.length - 1]; if (l && l.k === k) { if (d < l.d) { l.i = i; l.d = d; } } else hit.push({ k, i, d }); } });
    const ok = hit.length > 1 && hit.every((h, j) => !j || HALLS[hit[j - 1].k + h.k]); if (!ok) return null;
    const a = hit[0].i, b = hit[hit.length - 1].i, n = run.length - 1, y = i => run[i].d, part = (i, j, q) => { const p = run.slice(i, j + 1); return this.legs({ run: p, yards: p[p.length - 1].d - p[0].d }, q).map(d => ({ ...d, from: d.from + i, to: d.to + i })); };
    const out = y(a) - y(0) > 60 ? part(0, a, { ...o, to: hit[0].k === 'F' ? 'the big steps up to Dire Maul' : o.to }) : [], from = out.length ? a : 0, tail = y(n) - y(b) > 60;
    hit.slice(1).forEach((h, j) => { const i = j ? hit[j].i : from, e = j === hit.length - 2 && !tail ? n : h.i, L = y(e) - y(i), q = run[e], lv = q.a ? q.a[2] : 0;
      out.push({ text: `${HALLS[hit[j].k + h.k]}${e === n && o.to && !'FXC'.includes(h.k) ? `, to ${o.to}` : ''}. That’s about ${round(L)} yards.`, x: q.x, y: q.y, zone: q.a && q.a[1], from: i, to: e, yards: L, road: false, tight: true, warn: o.level && lv >= o.level + 4 ? `${q.a[0]} is a level ${lv} area` : '' }); });
    return tail ? out.concat(part(b, n, { ...o, from: 'Dire Maul' })) : out;
  }
  legs(path, o) {
    const run = path.run, n = run.length; if (n < 2) return [];
    // main bends: keep a point where the path strays far from the straight line
    const tol = Math.max(55, Math.min(260, path.yards / 26)), keep = [0, n - 1], P = i => [run[i].x, run[i].y];
    const split = (a, b) => { let m = -1, md = tol; const A = P(a), B = P(b), L = hyp(A, B) || 1; for (let i = a + 1; i < b; i++) { const q = P(i), t = Math.max(0, Math.min(1, ((q[0] - A[0]) * (B[0] - A[0]) + (q[1] - A[1]) * (B[1] - A[1])) / L / L)), d = Math.hypot(A[0] + (B[0] - A[0]) * t - q[0], A[1] + (B[1] - A[1]) * t - q[1]); if (d > md) { md = d; m = i; } } if (m > 0) { keep.push(m); split(a, m); split(m, b); } };
    split(0, n - 1);
    const zoneOf = i => run[i].a && run[i].a[1];
    let zc = zoneOf(0); for (let i = 1; i < n; i++) { const z = zoneOf(i); if (z && z !== zc && zoneOf(Math.min(n - 1, i + 24)) === z) { if (zc) keep.push(i); zc = z; } } // borders
    let cut = [...new Set(keep)].sort((a, b) => a - b); const min = Math.max(110, Math.min(260, path.yards / 24));
    cut = cut.filter((i, k) => k === 0 || k === cut.length - 1 || zoneOf(Math.max(0, i - 1)) !== zoneOf(i) || true);
    for (let k = 1; k < cut.length - 1;) { const before = run[cut[k]].d - run[cut[k - 1]].d; if (before < min) cut.splice(cut.length > 3 && k > 1 && run[cut[k + 1]].d - run[cut[k]].d > before && zoneOf(cut[k - 1]) === zoneOf(Math.max(0, cut[k - 1] - 1)) ? k - 1 : k, 1); else k++; if (k < 1) k = 1; }
    if (cut.length > 2 && run[n - 1].d - run[cut[cut.length - 2]].d < min) cut.splice(cut.length - 2, 1);
    const out = [], said = new Set([o.from, o.to, run[0].a && run[0].a[0]]); let lastZone = zoneOf(0);
    for (let k = 1; k < cut.length; k++) {
      const a = cut[k - 1], b = cut[k], S = run.slice(a, b + 1), L = run[b].d - run[a].d, dir = COMPASS[(Math.round(Math.atan2(run[b].y - run[a].y, run[b].x - run[a].x) / (Math.PI / 4)) + 8) % 8];
      const share = v => S.filter(q => q.v === v).length / S.length, road = share(3), swim = share(1), past = [], cross = [], enter = []; let lv = 0, at = '';
      let z = lastZone, was = null, count = 0;
      for (const q of S) { if (!q.a) continue; if (q.a[1] !== z && q.a[1]) { if (zoneOf(b) === q.a[1] && !enter.length) enter.push(q.a[1]); z = q.a[1]; }
        if (q.a[0] === was) count++; else { was = q.a[0]; count = 0; } if (count === 8 && q.a[0] !== q.a[1] && !said.has(q.a[0]) && !(o.skip || '').includes(q.a[0])) { past.push(q.a[0]); said.add(q.a[0]); }
        if (q.a[2] > lv) { lv = q.a[2]; at = q.a[0]; } }
      lastZone = zoneOf(b) || lastZone;
      for (const s of this.spans || []) { const hit = S.find(q => Math.hypot(q.x - s[2], q.y - s[3]) < Math.max(12, s[4] * .55)); if (hit && s[1] === 'bridge' && Math.max(...S.map(q => Math.hypot(q.x - hit.x, q.y - hit.y))) < 15) continue; if (hit && !cross.some(c => c[0] === s[0])) cross.push([s[0], hit]); }
      const V = swim > .45 ? 'Swim' : road > .55 ? (out.length && out[out.length - 1].road ? 'Stay on the road, going' : 'Follow the road') : out.length && out[out.length - 1].road && road < .25 ? 'Leave the road and head' : 'Head';
      let t = `${V} ${dir} for ${round(L)} yards`;
      if (cross.length) t += `, ${cross.slice(0, 2).map(c => (c[0] === 'the lift' ? 'taking ' : /tunnel/.test(c[0]) ? 'through ' : 'over ') + c[0]).join(' and ')}`;
      if (swim > .06 && swim <= .45 && L * swim > 25) t += `, swimming about ${round(L * swim)} yards of it`;
      if (past.length) t += `, past ${past.slice(-2).join(' and ')}`;
      if (enter.length) t += `, into ${enter[0]}`;
      if (k === cut.length - 1 && o.to) t += `, to ${o.to}`;
      out.push({ text: t + '.', x: run[b].x, y: run[b].y, zone: zoneOf(b), from: a, to: b, yards: L, road: road > .55, warn: o.level && lv >= o.level + 4 ? `${at} is a level ${lv} area` : '' });
    }
    return out;
  }
}
Ground.NEW = NEW;
// Which ground file covers a spot is the engine's business: see LANDS and landOf there.
Object.defineProperties(Ground, { LANDS: { get: () => root.Planner.LANDS }, FILES: { get: () => [...new Set(Object.values(root.Planner.LANDS).flat())] } });
// Gives each walking step its true path, length, time and directions. g: map id -> Ground
Ground.refine = (W, routes, g, o) => {
  // enemy towns a walk comes close to. The one the trip starts in is no news.
  const guards = (r, s, l) => { const z = r.steps[0].from; l = l.filter(f => Math.hypot(f.x - z.x, f.y - z.y) > f.r + 150 || f.m !== z.m); if (l.length) s.foes = [...new Map(l.map(f => [f.name, f])).values()]; return l; };
  for (const r of routes) r.steps.forEach((s, i) => {
    const f = W.landOf(s.from.m, s.from.x, s.from.y), G = g[f], foes = s.k === 'walk' && s.from.side ? W.foesOn(f, s.from.side) : [];
    guards(r, s, foes.filter(q => s.path.some((p, k) => k && (a => { const X = p.x - a.x, Y = p.y - a.y, L = X * X + Y * Y, t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * X + (q.y - a.y) * Y) / L)) : 0; return Math.hypot(a.x + X * t - q.x, a.y + Y * t - q.y) < q.r; })(s.path[k - 1])))); // until the real path is known
    if (s.k !== 'walk' || !G || s.real || f !== W.landOf(s.to.m, s.to.x, s.to.y) || W.sky(s.from.m, s.from.x, s.from.y) || W.sky(s.to.m, s.to.x, s.to.y)) return; // Dalaran's streets are not on the ground map
    if (G.m === 1 && [s.from, s.to].every(p => W.label(p).includes('Thunder Bluff'))) return; // on top of the mesa: not on the ground map
    const pts = s.path.map(q => [q.x, q.y]); let p = G.path(pts, foes), gap = 0; const far = () => s.y > 300 && p.yards > s.y * 2 + 600; if (p && far()) p = G.path(pts);
    // the end is out of the ground map's reach (a door inside a cliff): real path to the stop before it, then the rest as the crow flies
    if (!p && pts.length > 2 && (p = G.path(pts.slice(0, -1), foes))) gap = hyp(pts[pts.length - 1], pts[pts.length - 2]);
    let lead = 0; if (!p && pts.length > 2 && (p = G.path(pts.slice(1), foes))) lead = hyp(pts[0], pts[1]); // and the same for a start it can't reach
    if (!p || far()) return; // the ground map has a gap here: keep the estimate
    const last = i === r.steps.length - 1 && s.to.kind === 'g', goal = last ? s.to.name : W.label(s.to), near = s.path[s.path.length - 2], to = gap ? W.label(near) : goal, t = Math.max(5, (p.yards - p.swim) / o.speed + p.swim / SWIM + (gap + lead + p.short[0] + p.short[1]) * 1.35 / o.speed);
    const says = G.directions(p, { level: o.level, from: lead ? W.label(s.path[1]) : W.label(s.from), to, skip: to }); if ((gap || lead) && !says.length) return; // already at the stop before it: nothing to draw, so keep the estimate
    r.time += t - s.t; s.t = t; s.y = p.yards + (gap + lead + p.short[0] + p.short[1]) * 1.35; s.real = p; p.steps = says; delete s.foes; if (W.classic) s.d = Math.max(s.d || 0, G.risk(p, o.level, W.homeOn(f, s.from.side)));
    const hit = guards(r, s, (p.foes || []).map(q => q[0])); for (const [q, at] of p.foes || []) if (hit.includes(q)) { const d = says.find(d => at <= d.to); if (d) { d.foe = `goes close to ${q.name} (${q.who} guards)`; d.warn = [d.warn, d.foe].filter(Boolean).join('; '); } }
    if (gap) p.steps[p.steps.length - 1].text += ` ${goal} is about ${round(gap)} yards further ${COMPASS[(Math.round(Math.atan2(s.to.y - near.y, s.to.x - near.x) / (Math.PI / 4)) + 8) % 8]}.`;
    const side = (a, b) => COMPASS[(Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) / (Math.PI / 4)) + 8) % 8];
    if (says.length && !gap && p.short[1]) p.steps[p.steps.length - 1].text += ` The last ${round(p.short[1])} yards ${side(p.pts[p.pts.length - 1], [s.to.x, s.to.y])} aren’t on our map.`;
    if (says.length && !lead && p.short[0]) says[0].text = `Go out about ${round(p.short[0])} yards ${side([s.from.x, s.from.y], p.pts[0])} to open ground. ` + says[0].text;
    if (lead) { const a = s.path[0], b = s.path[1], n = W.label(b); says[0].text = `Make your way to ${n === W.label(s.from) ? 'the road' : n}, about ${round(lead)} yards ${COMPASS[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8]}. ` + says[0].text; }
    // Thunder Bluff sits on top of its lifts, which the ground map can't show
    const tb = 'Thunder Bluff', first = p.steps[0], end = p.steps[p.steps.length - 1]; if (G.m === 1 && p.off > 25 && first) { const A = W.nameOf && W.label(s.from).includes(tb), B = to.includes(tb); if (A && !B) first.text = 'Take a lift down from ' + tb + '. ' + first.text; if (B && !A) end.text += ' Take a lift up.'; }
    // a walk inside one city reads best on the city's own map
    const cz = s.from.z === s.to.z && W.zones[s.to.z], city = cz && W.places.some(q => q.k === 'c' && q.name === cz[0]) ? s.to.z : -1;
    for (const d of p.steps) { const in_ = city >= 0 && W.coords(G.m, d.x, d.y, city), z = in_ ? city : W.zones.findIndex(q => q[0] === d.zone && q[1] === G.m), c = z < 0 ? '' : W.coords(G.m, d.x, d.y, z); d.at = c ? `${in_ ? cz[0] : d.zone} ${c}` : ''; }
  });
  if (o.pref === 'fast' && routes.length > 1) { const w = r => r.time + r.steps.reduce((n, s) => n + (s.foes ? s.foes.length : 0), 0) * 240; routes.sort((a, b) => w(a) - w(b)); } // a slightly quicker way through an enemy town is not better
  // the safest first: the lowest rating, or as low with a good deal less time in danger; else the quickest
  if (o.pref === 'safe' && routes.length > 1) {
    const rate = r => Math.max(0, ...r.steps.map(s => s.foes ? 3 : s.d >= 2 ? s.d : 0)), risky = r => r.steps.reduce((n, s) => n + (s.foes || s.d >= 2 ? s.t : 0), 0);
    const l = routes.slice().sort((a, b) => a.time - b.time); let top = l[0]; for (const r of l) if (rate(r) < rate(top) || rate(r) === rate(top) && risky(r) < risky(top) * .75) top = r;
    routes.splice(routes.indexOf(top), 1); routes.unshift(top);
  }
  // two choices that turned out to be the same walk become one
  const same = (a, b) => a.steps.length === b.steps.length && a.steps.every((s, i) => { const t = b.steps[i]; return s.k === t.k && s.to.i === t.to.i && Math.abs(s.t - t.t) < 20 + s.t * .06; });
  for (let i = routes.length - 1; i > 0; i--) if (routes.slice(0, i).some(q => same(q, routes[i]))) routes.splice(i, 1);
  return routes;
};
root.Ground = Ground; if (typeof module !== 'undefined') module.exports = Ground;
})(typeof window !== 'undefined' ? window : globalThis);
