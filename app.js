{
const { VERSIONS, MOUNTS, mountsFor, defaultMount, mins, World } = Planner;
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const KEY = 'wow-route-planner', worlds = {};
const st = { v: 'forever', side: 'a', level: 60, mount: 'g60', cls: '', pref: 'fast', dala: false, nofp: false, tome: false, from: 'Stormwind City', to: 'Everlook', hearth: '', avoid: [] };
const pick = { from: null, to: null, hearth: null };
const grounds = {}, live = []; let tiles = null;
let W = null, routes = [], sel = 0, job = 0;
const KIND = { c: 'City', z: 'Zone', t: 'Place', d: 'Dungeon or raid', x: 'Map coordinates' };
const S = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const WING = S('<path d="M2 7c5 0 8 2 10 6 2-4 5-6 10-6-1 5-4 8-7 8l-3 4-3-4c-3 0-6-3-7-8z"/>'), PORT = S('<ellipse cx="12" cy="12" rx="6.5" ry="9"/><path d="M12 7c3 1 3 6 0 7s-3-2-1-3"/>'), LIFT = S('<path d="M5 3v18M19 3v18M5 14h14M9 9l3-3 3 3"/>');
const T = { // colour, icon
  walk: ['#7a5a2b', S('<path d="M8 3v11c0 2-3 2-3 5h13c1-4-5-3-6-6V3z"/>')], fly: ['#3a7fa8', WING], taxi: ['#b8860b', WING],
  boat: ['#1d5f8f', S('<path d="M3 15h18l-3 5H6zM12 15V3l7 8h-7M10 6l-5 6h5"/>')], zeppelin: ['#8d3a1b', S('<ellipse cx="12" cy="9" rx="9" ry="5"/><path d="M8 14l1 5h6l1-5"/>')], airship: ['#8d3a1b', S('<ellipse cx="12" cy="9" rx="9" ry="5"/><path d="M8 14l1 5h6l1-5"/>')],
  portal: ['#6a3fa0', PORT], tele: ['#2c7a5b', PORT], passage: ['#55606b', PORT], tram: ['#55606b', S('<rect x="5" y="4" width="14" height="13" rx="2"/><path d="M5 11h14M8 21l2-4m6 4-2-4"/>')], lift: ['#55606b', LIFT]
};

const words = k => pick[k] && pick[k].w === W && pick[k].name === st[k] ? W.ref(pick[k].p) : st[k]; // a name on its own can mean two places
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...st, from: words('from'), to: words('to'), hearth: words('hearth') })); } catch {} };
function load() {
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
  const q = new URLSearchParams(location.hash.slice(1));
  if (q.get('to')) { for (const k of ['v', 'side', 'mount', 'cls', 'pref', 'from', 'to']) if (q.has(k)) st[k] = q.get(k); st.avoid = []; st.hearth = ''; st.dala = false; st.nofp = q.get('nofp') === '1'; st.tome = q.get('tome') === '1'; if (q.has('level')) st.level = +q.get('level'); }
  if (!VERSIONS[st.v]) st.v = 'forever'; if (!'ah'.includes(st.side) || !st.side) st.side = 'a'; if (!Array.isArray(st.avoid)) st.avoid = [];
  st.level = Math.max(1, Math.min(VERSIONS[st.v].max, Math.round(st.level) || VERSIONS[st.v].max));
  if (!mountsFor(st.v, st.level).includes(st.mount)) st.mount = defaultMount(st.v, st.level);
}
async function world(v) {
  if (!worlds[v]) worlds[v] = fetch(`data/${v}.json?v=8`).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(d => new World(v, d)).catch(e => { delete worlds[v]; throw e; });
  return worlds[v];
}
const unzip = async r => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
// real ground for the walking parts; without it the planner still works, with plain maps and estimates
async function ground(ms) {
  tiles ??= await fetch('maps/index.json?v=6').then(r => r.ok ? r.json() : null).catch(() => null);
  await Promise.all(ms.filter(m => !tiles || tiles[m]).map(async m => { try { grounds[m] ??= fetch(`ground/${m}.bin?v=3`).then(r => { if (!r.ok) throw 0; return unzip(r); }).then(b => new Ground(b)); grounds[m] = await grounds[m]; } catch { delete grounds[m]; } }));
}
const land = g => W.landOf(g.m, g.pts[0].x, g.pts[0].y), hasTiles = g => tiles && tiles[land(g)] && Ground.LANDS[st.v].includes(land(g));
function controls() {
  $('versions').querySelectorAll('input').forEach(i => i.checked = i.value === st.v);
  $('side-' + st.side).checked = true; $('level').value = st.level; $('level').max = VERSIONS[st.v].max;
  $('mount').innerHTML = mountsFor(st.v, st.level).map(k => `<option value="${k}">${MOUNTS[k][0]}</option>`).join(''); $('mount').value = st.mount;
  const dk = $('cls').querySelector('[value=dk]'); dk.hidden = dk.disabled = ['forever', 'era', 'tbc'].includes(st.v); if (dk.disabled && st.cls === 'dk') st.cls = '';
  $('cls').value = st.cls; $('pref').value = st.pref; $('pref').querySelector('[value=safe]').disabled = !VERSIONS[st.v].classic; if (!VERSIONS[st.v].classic && st.pref === 'safe') { st.pref = 'fast'; $('pref').value = 'fast'; }
  $('dala-row').hidden = st.v !== 'retail'; $('dala').checked = st.dala; $('nofp').checked = !!st.nofp;
  $('tome-row').hidden = !(st.v === 'wrath' && st.level >= 68 && st.level < 77 || st.v === 'mop' && st.level >= 85 && st.level < 90); $('tome').checked = !!st.tome; $('tome-land').textContent = st.v === 'mop' ? 'Pandaria' : 'Northrend';
  for (const k of ['from', 'to', 'hearth']) if (document.activeElement !== $(k)) $(k).value = st[k];
}
function resolve(k) {
  const q = st[k].trim(); if (!q) return pick[k] = null;
  if (pick[k] && pick[k].name === q && pick[k].w === W) return pick[k].p;
  const p = W.search(q)[0] || null; pick[k] = p && { name: p.name, p, w: W }; if (p) { st[k] = p.name; if (document.activeElement !== $(k)) $(k).value = p.name; }
  return p;
}
async function run() {
  const my = ++job; controls(); save();
  try { W = await world(st.v); } catch { if (my === job) { $('log').innerHTML = '<h2 class="sum">The maps didn’t load</h2><p>Check your connection, then press “Find route”.</p>'; } return; }
  if (my !== job) return;
  const a = resolve('from'), b = resolve('to'), h = resolve('hearth');
  for (const [k, p] of [['from', a], ['to', b]]) { const f = $(k).parentElement, miss = !p && st[k]; f.classList.toggle('bad', !!miss); $(k + '-where').textContent = p ? KIND[p.k] + ', ' + W.where(p) : miss ? 'No place by that name in ' + VERSIONS[st.v].name : ''; }
  controls(); save(); chips(); routes = []; sel = 0;
  if (!a || !b) { $('tabs').innerHTML = $('maps').innerHTML = ''; const m = !a && st.from ? ['from', a] : !b && st.to ? ['to', b] : null; $('log').innerHTML = m ? `<h2 class="sum">Can’t find “${esc(st[m[0]])}”</h2><p>${VERSIONS[st.v].name} has no place with that name. ${W.suggest(st[m[0]]).length ? 'Did you mean ' + W.suggest(st[m[0]]).map(p => esc(p.name)).join(', or ') + '?' : 'Try the zone instead, or pick another version.'}</p>` : '<h2 class="sum">Where to?</h2><p>Fill in both places to see the route.</p>'; drawMaps(null, a, b); return; }
  const o = { side: st.side, level: st.level, tome: !!st.tome, mount: st.mount, cls: st.cls, pref: st.pref, dala: st.dala, noTaxi: !!st.nofp, hearth: h, avoid: new Set(st.avoid.filter(x => x.v === st.v).map(x => x.id)) };
  const w = W, stand = () => w.ground = Object.fromEntries(Ground.LANDS[w.v].filter(f => grounds[f]?.as).map(f => [f, grounds[f].as(w.v)]));
  const doors = w.entrances(b), ends = doors || [b]; // a dungeon with several doors gets a route to each
  await ground([...new Set(ends.flatMap(e => w.needs(a, e, o)))]); if (my !== job) return;
  stand(); const sets = ends.map(e => w.plan(a, e, o)), rs = sets.flat();
  await ground(w.lands(rs.flatMap(r => r.steps).filter(s => s.k === 'walk').map(s => [s.from.m, s.from.x, s.from.y]))); if (my !== job) return;
  const gr = stand();
  for (const l of sets) { const main = l[0]; Ground.refine(W, l, gr, { level: st.level, speed: (MOUNTS[st.mount] || MOUNTS.foot)[1], pref: st.pref }); if (main && l[0] !== main) main.label = 'Another way'; }
  routes = doors ? sets.flatMap((l, i) => l[0] ? [Object.assign(l[0], { door: ends[i], label: ends[i].name })] : []) : sets[0]; routes.doors = doors; routes.a = a; routes.b = b; show();
}
function chips() {
  const l = st.avoid.filter(x => x.v === st.v); $('avoid').hidden = !l.length;
  $('avoid').innerHTML = l.length ? 'Not using: ' + l.map(x => `<button type="button" data-un="${esc(x.id)}" aria-label="Use ${esc(x.name)} again">${esc(x.name)} ✕</button>`).join('') : '';
}
function ways(s, i) {
  if (!s.real) return '';
  const l = s.real.steps, y = Math.round(s.real.yards / 10) * 10;
  return `<p>${y.toLocaleString('en')} yards${s.real.swim > 40 ? `, ${Math.round(s.real.swim / 10) * 10} of them swimming` : ''}. <button type="button" data-look="${i}">Show on map</button></p>` +
    (l.length > 1 || y > 250 ? `<details class="ways"${l.length <= 8 ? ' open' : ''}><summary>Directions, ${l.length} ${l.length === 1 ? 'part' : 'parts'}</summary><ol>${l.map((d, k) => `<li><button type="button" data-look="${i}" data-leg="${k}"><span>${esc(d.text)}</span>${d.at ? `<small>to ${esc(d.at)}</small>` : ''}</button>${d.warn ? `<p class="warn">${esc(d.warn)}</p>` : ''}</li>`).join('')}</ol></details>` : '');
}
// one line of warning that folds open to the reasons
function why(s) {
  const d = W.dangers(s, st.level); if (!d) return '';
  const head = s.d >= 2 ? `${d[0]} at level ${st.level}` : W.timbermaw(s) ? d[0] : `${d[0]} near ${s.foes.map(f => f.name).join(' and ')}`;
  return `<details class="ways why"><summary>${esc(head)}. <u>Why?</u></summary>${d.slice(1).map(t => `<p>${esc(t)}</p>`).join('')}</details>`;
}
// the buttons that take the route into the game
function ingame(r, ts) {
  const way = Journey.forTomTom(W, r, ts, st.level);
  return `<div class="ingame"><h3>Follow it in the game</h3><div><button type="button" class="gold" id="forwow">Copy for WoW</button>${way ? '<button type="button" class="gold plain" id="fortt">Copy for TomTom</button>' : ''}</div>` +
    `<p>Paste it into our free <a href="addon.html">Route Planner addon</a> and follow the arrow, turn by turn.${way ? ' Or type <code>/ttpaste</code> in TomTom and paste it there.' : ''}</p></div>`;
}
function show() {
  const { a } = routes, r = routes[sel], b = r?.door || routes.b;
  $('tabs').innerHTML = routes.length > 1 ? routes.map((q, i) => `<button type="button" data-tab="${i}" aria-pressed="${i === sel}"><b>${mins(q.time)}</b>${i || q.door ? esc(q.label) : { fast: 'Fastest', simple: 'Fewest changes', safe: 'Safest roads' }[st.pref]}</button>`).join('') : '';
  if (a.name === b.name && a.m === b.m || r && !r.steps.length) { $('log').innerHTML = `<h2 class="sum">You’re already there</h2><p>${esc(b.name)} is where you’re standing.</p>`; drawMaps(null, a, b); return; }
  if (!r) { $('log').innerHTML = `<h2 class="sum">No way through</h2><p>${st.avoid.some(x => x.v === st.v) ? 'Nothing reaches ' + esc(b.name) + ' without the steps you ruled out. Remove one above to try again.' : W.why(a, b, st.side) ? esc(W.why(a, b, st.side)) : `${esc(b.name)} can’t be reached from ${esc(a.name)} with the travel this planner knows about. ${needsFlying(a, b) || 'It may need a quest or a mage.'}`}</p>`; drawMaps(null, a, b); return; }
  const ts = r.steps.map((s, i) => W.describe(s, r.steps[i + 1], i === r.steps.length - 1, st.mount));
  const wait = r.steps.reduce((t, s) => t + (s.wait || 0), 0);
  $('log').innerHTML = `<h2 class="sum">${esc(a.name)} to ${esc(b.name)}</h2><p class="sub">About ${mins(r.time)}${wait > 45 ? `, including ${mins(wait)} of average waiting` : ''}</p>` + (routes.doors ? `<p>${esc(routes.b.name)} has ${routes.doors.length} entrances. ${routes.length > 1 ? 'Pick one above the directions.' : 'This is the only one I found a way to.'}</p>` : '') + (W.note(b) ? `<p class="warn">${esc(W.note(b))}</p>` : '') + (W.grounded(r, st) ? `<p class="warn">${esc(W.grounded(r, st))}</p>` : '') +
    (r.brave || W.hostile(b, st.side) ? `<p class="warn">Enemy territory. Guards will attack you${r.brave ? ', and there is no friendly way in' : ''}.</p>` : '') +
    `<div class="bar" aria-hidden="true">${r.steps.map(s => `<i style="flex:${Math.max(1, s.t)};background:${T[s.k][0]}"></i>`).join('')}</div>` + ingame(r, ts) + '<ol>' +
    r.steps.map((s, i) => `<li class="step"><span class="ico" style="background:${T[s.k][0]}">${T[s.k][1]}</span><div><h3>${esc(ts[i][0])}</h3>${ts[i][1] ? `<p>${esc(ts[i][1])}</p>` : ''}${why(s)}${ways(s, i)}${s.wait ? `<p>About ${mins(s.wait)} wait, ${mins(s.t - s.wait)} ride</p>` : ''}${ts[i][2] ? `<button type="button" data-no="${i}">I don’t have this</button>` : ''}</div><time>${mins(s.t)}</time></li>`).join('') +
    `</ol><p class="arrive">${r.steps[r.steps.length - 1].to.kind === 'g' ? 'Arrive at ' + esc(b.name) : 'You’re in ' + esc(b.name)}</p><div class="tools"><button type="button" id="share">Copy link to this route</button><button type="button" id="steps">Copy the steps</button></div>`;
  routes.ts = ts; drawMaps(r, a, b);
}
// Maps: land is painted from the known places of each continent, so it works for every version.
const needsFlying = (a, b) => { const x = W.needsWings(a, b, { side: st.side, level: st.level, tome: !!st.tome, mount: st.mount, avoid: new Set(st.avoid.filter(q => q.v === st.v).map(q => q.id)) }); return x && (x.own ? 'You need to fly there.' : st.nofp ? 'You need a flying mount or a flight path for it.' : 'You can only get there with a flying mount.') + (x.when ? ` ${x.when}.` : ''); };
function drawMaps(r, a, b) {
  const segs = {}, order = [], add = (m, k) => { if (!segs[k]) { segs[k] = { m, pts: [], lines: [], k }; order.push(k); } return segs[k]; };
  const key = p => W.sheet(p.m, p.x, p.y);
  if (r) for (const s of r.steps) { let prev = null; s.path.forEach(p => { const g = add(p.m, key(p)); g.pts.push(p); if (prev && s.k !== 'tele') { const o = segs[key(prev)]; if (o === g) g.lines.push([prev, p, s.k, s]); else if (prev.m === p.m && ['walk', 'fly', 'taxi', 'boat', 'zeppelin', 'airship'].includes(s.k)) for (const q of [o, g]) { q.lines.push([prev, p, s.k, s]); q.across = true; } } prev = p; }); }
  else for (const p of [a, b]) if (p) add(p.m, key(p)).pts.push(p);
  const last = order.length - 1; const seen = new Set();
  const span = g => { const X = g.pts.map(p => p.x), Y = g.pts.map(p => p.y); return Math.max(Math.max(...X) - Math.min(...X), Math.max(...Y) - Math.min(...Y)); };
  let list = order.map(k => segs[k]); if (list.length > 2) list = list.filter((g, i) => i === 0 || i === last || g.across || span(g) > 700).slice(0, 8);
  live.length = 0; $('maps').innerHTML = list.map((g, i) => hasTiles(g) ? `<div class="map real" data-n="${i}" style="aspect-ratio:600/${list.length > 2 ? 330 : list.length > 1 ? 400 : 620}"></div>` : map(g, a, b, r, list.length)).join('');
  list.forEach((g, i) => { if (hasTiles(g)) live.push(new RealMap($('maps').querySelector(`[data-n="${i}"]`), tiles[land(g)], g, { file: land(g), W, a, b, r, side: st.side, esc })); });
}
function map(g, a, b, r, n) {
  const w = 600, h = n > 2 ? 270 : n > 1 ? 340 : 560;
  const X = g.pts.map(p => p.x), Y = g.pts.map(p => p.y); let x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
  const sc = Math.min(w * .72 / Math.max(y1 - y0, 1600), h * .6 / Math.max(x1 - x0, 1600)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const px = y => w / 2 - (y - cy) * sc, py = x => h / 2 + 10 - (x - cx) * sc, inV = (x, y, m = 60) => x > -m && x < w + m && y > -m && y < h + m;
  const all = W.pts.filter(p => p[2] === g.m && W.sheet(p[2], p[3], p[4]) === g.k).map(p => [px(p[4]), py(p[3])]).filter(p => inV(...p, 1300 * sc));
  const R = Math.max(16, 620 * sc), dots = (rad, c) => `<path d="${all.map(p => `M${p[0].toFixed(0)} ${p[1].toFixed(0)}h.01`).join('')}" stroke="${c}" stroke-width="${(rad * 2).toFixed(0)}" stroke-linecap="round" fill="none"/>`;
  const fm = W.taxi.filter(t => W.pts[t[0]][2] === g.m && t[0] < t[1]).map(t => { const p = W.pts[t[0]], q = W.pts[t[1]]; return q[2] !== g.m || W.sheet(p[2], p[3], p[4]) !== g.k || (p[5] !== 'n' && p[5] !== st.side) || (q[5] !== 'n' && q[5] !== st.side) ? '' : `M${px(p[4]).toFixed(0)} ${py(p[3]).toFixed(0)}L${px(q[4]).toFixed(0)} ${py(q[3]).toFixed(0)}`; }).join('');
  const boxes = []; const label = (x, y, t, size, fill, stroke, force, weight = 700) => { const tw = t.length * size * .5, L = Math.max(4, Math.min(w - tw - 4, x - tw / 2)); y = Math.max(size + (L < 230 ? 36 : 2), Math.min(h - 6, y)); const B = [L - 3, y - size, L + tw + 3, y + 5]; if (!force && boxes.some(q => B[0] < q[2] && B[2] > q[0] && B[1] < q[3] && B[3] > q[1])) return ''; boxes.push(B); return `<text x="${L.toFixed(0)}" y="${y.toFixed(0)}" font-size="${size}" font-weight="${weight}" fill="${fill}" stroke="${stroke}" stroke-width="4">${esc(t)}</text>`; };
  const marks = [], names = [], done = new Set(); const end = (p, t) => { if (p && p.m === g.m && W.sheet(p.m, p.x, p.y) === g.k) return [px(p.y), py(p.x), t]; };
  const S0 = end(a, a?.name), E0 = r ? (() => { const q = r.steps[r.steps.length - 1]?.to; return q && end(q, b.name); })() : end(b, b?.name);
  for (const [q, c] of [[S0, '#1f7a3a'], [E0, '#b3210f']]) if (q) { marks.push(`<path transform="translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})" d="M0 0C-4-9-11-13-11-21a11 11 0 0 1 22 0C11-13 4-9 0 0z" fill="${c}" stroke="#fff6dc" stroke-width="2.5"/>`); names.push(label(q[0], q[1] + 19, q[2], 18, '#2c1a0c', '#fff3cf', true, 800)); done.add(q[2]); }
  const stops = []; if (r) for (const s of r.steps) for (const p of [s.from, s.to]) if (p.m === g.m && key2(p) === g.k && !'sg'.includes(p.kind)) { const x = px(p.y), y = py(p.x); if (stops.some(q => Math.hypot(q[0] - x, q[1] - y) < 9)) continue; stops.push([x, y]); marks.unshift(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="#fff3cf" stroke="#4a1a08" stroke-width="2.5"/>`); const t = W.label(p, p.kind === 'l'); if (!done.has(t)) { done.add(t); names.push(label(x, y - 11, t, 16, '#2c1a0c', '#fff3cf', false, 700)); } }
  const zs = W.zones.filter(z => z[1] === g.m && !done.has(z[0])).map(z => { const x = (z[2] + z[4]) / 2, y = (z[3] + z[5]) / 2; return W.sheet(g.m, x, y) === g.k && inV(px(y), py(x), -20) ? label(px(y), py(x), z[0], 14, '#4e3a16', '#d9c07e', false, 500) : ''; }).join('');
  const route = g.lines.map(([p, q, k]) => { const A = [px(p.y), py(p.x)], B = [px(q.y), py(q.x)], c = k === 'taxi' || k === 'boat' || k === 'zeppelin' || k === 'airship' ? .08 : 0, d = `M${A[0].toFixed(1)} ${A[1].toFixed(1)}Q${((A[0] + B[0]) / 2 + (B[1] - A[1]) * c).toFixed(1)} ${((A[1] + B[1]) / 2 - (B[0] - A[0]) * c).toFixed(1)} ${B[0].toFixed(1)} ${B[1].toFixed(1)}`; return `<path d="${d}" stroke="#3a0d03" stroke-width="8"/><path class="run" d="${d}" stroke="${k === 'walk' || k === 'fly' ? '#fff0b8' : '#ffc02e'}" stroke-width="4"/>`; }).join('');
  const title = W.continent(g.pts[0]);
  return `<div class="map"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Map of ${esc(title)} with the route drawn on it">${dots(R + 7, '#7fb0ad')}${dots(R + 2, '#5b431c')}${dots(R, '#cbb06c')}${dots(R * .55, '#d9c07e')}<path d="${fm}" stroke="#7a5a2b" stroke-opacity=".35" fill="none"/>${zs}<g fill="none" stroke-linecap="round">${route}</g>${marks.join('')}${names.join('')}</svg><h3>${esc(title)}</h3></div>`;
}
const key2 = p => W.sheet(p.m, p.x, p.y);

function combo(id) {
  const inp = $(id), ul = $(id + '-list'); let items = [], at = -1;
  const close = () => { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); };
  const mark = () => { [...ul.children].forEach((li, i) => li.setAttribute('aria-selected', i === at)); if (at >= 0) { inp.setAttribute('aria-activedescendant', `${id}-o${at}`); ul.children[at].scrollIntoView({ block: 'nearest' }); } };
  const choose = p => { pick[id] = { name: p.name, p, w: W }; st[id] = inp.value = p.name; close(); run(); };
  const split = () => { const m = id === 'from' && inp.value.match(/^\s*(?:from\s+)?(.+?)\s+(?:to|->|→)\s+(.+)$/i); if (!m) return false; pick.from = pick.to = null; st.from = m[1]; st.to = m[2]; inp.value = m[1]; $('to').value = m[2]; return true; };
  const commit = () => { if (split()) { close(); return run(); } if (inp.value.trim() === st[id]) return; pick[id] = null; st[id] = inp.value.trim(); run(); };
  inp.addEventListener('input', () => {
    if (!W) return; items = /\s(to|->|→)\s/i.test(inp.value) && id === 'from' ? [] : W.search(inp.value); at = items.length ? 0 : -1;
    ul.innerHTML = items.map((p, i) => `<li role="option" id="${id}-o${i}" data-i="${i}"><b>${esc(p.name)}</b><small>${KIND[p.k]}, ${esc(W.where(p))}</small></li>`).join('');
    ul.hidden = !items.length; inp.setAttribute('aria-expanded', String(!!items.length)); mark();
  });
  inp.addEventListener('focus', () => inp.select());
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (ul.hidden || !items.length) return; e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!ul.hidden && at >= 0) choose(items[at]); else { close(); commit(); } }
    else if (e.key === 'Escape') close();
  });
  ul.addEventListener('pointerdown', e => { const li = e.target.closest('li'); e.preventDefault(); if (li) choose(items[li.dataset.i]); });
  inp.addEventListener('blur', () => { if (!ul.hidden && at >= 0 && inp.value.trim() !== st[id]) choose(items[at]); else { close(); commit(); } });
}
$('versions').insertAdjacentHTML('beforeend', Object.entries(VERSIONS).map(([k, v]) => `<label><input type="radio" name="v" id="v-${k}" value="${k}"><span><b>${v.name}</b><small>${v.sub}</small></span></label>`).join(''));
$('versions').addEventListener('change', e => { const old = VERSIONS[st.v].max, wasMax = st.level === old; st.v = e.target.value; st.level = wasMax ? VERSIONS[st.v].max : Math.min(st.level, VERSIONS[st.v].max); st.mount = defaultMount(st.v, st.level); run(); });
document.querySelectorAll('[name=side]').forEach(i => i.addEventListener('change', () => { st.side = i.value; run(); }));
$('level').addEventListener('change', e => { st.level = Math.max(1, Math.min(VERSIONS[st.v].max, Math.round(+e.target.value) || 1)); e.target.value = st.level; st.mount = defaultMount(st.v, st.level); run(); });
for (const k of ['mount', 'cls', 'pref']) $(k).addEventListener('change', e => { st[k] = e.target.value; run(); });
$('nofp').addEventListener('change', e => { st.nofp = e.target.checked; run(); });
$('tome').addEventListener('change', e => { st.tome = e.target.checked; run(); });
$('dala').addEventListener('change', e => { st.dala = e.target.checked; run(); });
$('swap').addEventListener('click', () => { [st.from, st.to] = [st.to, st.from]; [pick.from, pick.to] = [pick.to, pick.from]; run(); });
$('form').addEventListener('submit', e => { e.preventDefault(); run().then(() => { if (innerWidth < 960) $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }); });
['from', 'to', 'hearth'].forEach(combo);
const copy = async (b, t) => { const old = b.textContent; try { await navigator.clipboard.writeText(t); b.textContent = 'Copied'; } catch { b.textContent = 'Copying was blocked'; } setTimeout(() => b.textContent = old, 1600); };
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.look) {
    const s = routes[sel].steps[b.dataset.look], M = live.find(q => q.g.m === s.from.m && q.g.k === key2(s.from)) || live.find(q => q.g.m === s.from.m); if (!M) return;
    document.querySelectorAll('.ways .on').forEach(q => q.classList.remove('on')); if (b.dataset.leg) b.classList.add('on');
    M.look(s, b.dataset.leg); if (innerWidth < 960) M.el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  }
  if (b.dataset.tab) { sel = +b.dataset.tab; show(); $('tabs').children[sel]?.focus(); }
  if (b.dataset.no) { const x = routes.ts[b.dataset.no]; st.avoid.push({ v: st.v, id: x[2], name: x[3] }); run(); }
  if (b.dataset.un) { st.avoid = st.avoid.filter(x => !(x.v === st.v && x.id === b.dataset.un)); run(); }
  if (b.id === 'forwow') copy(b, Journey.forAddon(W, routes[sel], routes.ts, { from: routes.a.name, to: (routes[sel].door || routes.b).name, side: st.side, level: st.level }));
  if (b.id === 'fortt') copy(b, Journey.forTomTom(W, routes[sel], routes.ts, st.level));
  if (b.id === 'share') { const q = new URLSearchParams({ v: st.v, side: st.side, level: st.level, mount: st.mount, from: W.ref(routes.a), to: W.ref(routes.b), pref: st.pref }); if (st.cls) q.set('cls', st.cls); if (st.nofp) q.set('nofp', '1'); if (st.tome) q.set('tome', '1'); copy(b, location.href.split('#')[0] + '#' + q); }
  if (b.id === 'steps') copy(b, `${routes.a.name} to ${(routes[sel].door || routes.b).name}, about ${mins(routes[sel].time)}\n` + routes[sel].steps.map((s, i) => `${i + 1}. ${routes.ts[i][0]} (${mins(s.t)})` + (s.real && s.real.steps.length > 1 ? s.real.steps.map(d => `\n   - ${d.text}${d.at ? ` (${d.at})` : ''}`).join('') : '')).join('\n'));
});
addEventListener('hashchange', () => { if (location.hash.length > 3) { pick.from = pick.to = pick.hearth = null; load(); run(); } });
load(); controls(); run();
}
