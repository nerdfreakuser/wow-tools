// Turns a worked-out route into text people paste into the game: one line for our Route Planner addon (read by
// addon/WoWRoutePlanner/Core/Journey.lua), or /way lines for TomTom. Positions are the game's own world yards (+x north, +y west).
(root => {
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const enc = s => String(s ?? '').replace(/[^\x20-\x7e]|[%;,|~]/g, c => c.charCodeAt(0) < 128 ? '%' + c.charCodeAt(0).toString(16).padStart(2, '0') : encodeURIComponent(c));
const sum = s => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h; };
// drop points that barely bend the line; keep: indexes that must stay
function thin(p, keep, tol) {
  const on = new Set(keep), split = (a, b) => {
    let m = -1, md = tol; const A = p[a], B = p[b], X = B[0] - A[0], Y = B[1] - A[1], L = X * X + Y * Y;
    for (let i = a + 1; i < b; i++) { const t = L ? Math.max(0, Math.min(1, ((p[i][0] - A[0]) * X + (p[i][1] - A[1]) * Y) / L)) : 0, d = Math.hypot(A[0] + X * t - p[i][0], A[1] + Y * t - p[i][1]); if (d > md) { md = d; m = i; } }
    if (m > 0) { on.add(m); split(a, m); split(m, b); }
  };
  const k = [...on].sort((a, b) => a - b); for (let i = 1; i < k.length; i++) split(k[i - 1], k[i]);
  return [...on].sort((a, b) => a - b);
}
// A walking step as [points, [[index of the point it ends at, text, warning]]]
function walk(s) {
  if (!s.real) return [s.path.map(p => [p.x, p.y]), []];
  const { pts, run, steps } = s.real, at = []; let y = 0;
  pts.forEach((p, i) => { if (i) y += hyp(p, pts[i - 1]); at.push([p[0], p[1], y, -1]); });
  steps.forEach((d, i) => { if (i < steps.length - 1) at.push([d.x, d.y, run[d.to].d, i]); });
  at.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  const kept = thin(at, [0, ...at.flatMap((p, i) => p[3] >= 0 ? [i] : []), at.length - 1], 4), out = kept.map(i => at[i]), end = [s.to.x, s.to.y], start = [s.from.x, s.from.y];
  // the first and last yards, to a door or dock the ground map can't show
  if (hyp(out[0], start) > 6) out.unshift([...start, 0, -1]);
  if (hyp(out[out.length - 1], end) > 6) out.push([...end, 0, -1]);
  return [out, steps.map((d, i) => [i === steps.length - 1 ? out.length - 1 : out.findIndex(p => p[3] === i), d.text, d.warn, d.foe])];
}
// the same warning the page gives for a whole step
const road = (s, level) => s.d >= 2 && level ? `${s.d === 3 ? 'Very dangerous' : 'Risky'} road at level ${level}` : '';
// r: a route from plan(), after Ground.refine. ts: describe() of each step. o: { from, to, side, level }
function forAddon(W, r, ts, o) {
  const rec = [['V', W.v, o.side, enc(o.from), enc(o.to), Math.round(r.time)]];
  const place = (k, p) => rec.push([k, p.m, Math.round(p.x), Math.round(p.y)]);
  r.steps.forEach((s, i) => {
    rec.push(['S', s.k, Math.round(s.t), enc(ts[i][0]), enc([ts[i][1], road(s, o.level), s.foes && W.guards(s)].filter(Boolean).join('. '))]);
    const why = W.dangers(s, o.level); if (why) rec.push(['W', enc(ts[i][1]), ...why.map(enc)]); // the detail without its warnings, a headline, then the reasons. Addons before 1.2 skip this
    if (s.k !== 'walk' && s.k !== 'fly') { if (s.k !== 'tele') place('A', s.from); return place('B', s.to); }
    const [pts, says] = walk(s), f = ['P', s.from.m]; let x = 0, y = 0;
    for (const p of pts) { const X = Math.round(p[0]), Y = Math.round(p[1]); f.push(X - x, Y - y); x = X; y = Y; }
    rec.push(f); for (const [n, text, warn] of says) rec.push(['I', n + 1, enc(text), enc(warn)]); // Lua counts from 1
  });
  const body = rec.map(f => f.join(',')).join(';'); return `WTJ1;${sum(body)};${body}`;
}
// TomTom points at the last line it is given, so the lines run from the end of the trip to the start
function forTomTom(W, r, ts, level) {
  let n = 0; const l = [], add = (m, x, y, zone, text, k) => { // k: the instruction's own number, if it has one
    let z = W.zones.findIndex(q => q[0] === zone && q[1] === m), q = W.zones[z]; const inside = q => q && x >= q[2] && x <= q[4] && y >= q[3] && y <= q[5];
    if (!inside(q)) q = W.zones[W.zoneAt(m, x, y)]; if (!q || !q[6]) return;
    const at = `#${q[6]} ${((q[5] - y) / (q[5] - q[3]) * 100).toFixed(2)} ${((q[4] - x) / (q[4] - q[2]) * 100).toFixed(2)}`, was = l[l.length - 1];
    if (was && was.m === m && Math.hypot(was.x - x, was.y - y) < 25) was.text += ' ' + text; else l.push({ m, x, y, at, text: `${k || ++n}. ${text}` });
  };
  const dot = t => /[.!?]$/.test(t) ? t : t + '.';
  r.steps.forEach((s, i) => {
    if (s.k === 'tele') return;
    if (s.k !== 'walk' && s.k !== 'fly') return add(s.from.m, s.from.x, s.from.y, null, dot(ts[i][0]));
    // extra points on the long bends, so the arrow doesn't aim through a hill
    const [pts, says] = walk(s), keep = says.map(q => q[0]), k = thin(pts, [0, ...keep, pts.length - 1], s.real?.steps.some(d => d.tight) ? 25 : 60).slice(1); let j = 0;
    for (const q of k) { while (j < says.length - 1 && says[j][0] < q) j++; const t = says[j]?.[1] ? says[j][1] + (says[j][3] ? ` Careful: ${says[j][3]}.` : '') + (q === k[0] && road(s, level) ? ` ${road(s, level)}.` : '') + (q === k[0] && W.timbermaw(s) ? ' Timbermaw Hold furbolgs attack until you are Unfriendly.' : '') : dot(ts[i][0]); const same = says[j]?.[1] ?? t; if (!q || l.text !== same || l.step !== i) n++; l.text = same; l.step = i; add(s.from.m, pts[q][0], pts[q][1], s.real?.steps[j]?.zone, t, n); }
  });
  return l.map(p => `/way ${p.at} ${p.text}`).reverse().join('\n');
}
root.Journey = { forAddon, forTomTom, sum }; if (typeof module !== 'undefined') module.exports = root.Journey;
})(typeof window !== 'undefined' ? window : globalThis);
