// Dungeons with several doors: every door found by name and reachable, and "Safest roads" never slower for nothing.
// node tools/test-doors.js <version> [trips]
const R = __dirname + '/../', fs = require('fs'), z = require('zlib'), P = require(R + 'engine.js'), Ground = require(R + 'paths.js'), v = process.argv[2] || 'forever', N = +process.argv[3] || 60;
const W = new P.World(v, JSON.parse(fs.readFileSync(R + `data/${v}.json`))), c = {}, V = P.VERSIONS[v]; W.ground = {};
for (const f of P.LANDS[v]) if (fs.existsSync(R + `ground/${f}.bin`)) Object.defineProperty(W.ground, f, { get: () => c[f] ??= new Ground(z.gunzipSync(fs.readFileSync(R + `ground/${f}.bin`))).as(v) });
let bad = 0; const ok = (q, m) => { if (!q) { bad++; console.log('BAD', v, m); } };
const plan = (a, b, o) => { const rs = W.plan(a, b, { side: 'h', level: V.max, mount: P.defaultMount(v, o.level || V.max), pref: 'fast', avoid: new Set(), ...o }); if (rs.length) Ground.refine(W, rs, W.ground, { level: o.level || V.max, speed: P.MOUNTS[P.defaultMount(v, o.level || V.max)][1], pref: o.pref || 'fast' }); return rs; };
for (const [q, name] of [['dme', 'Dire Maul East'], ['dm west', 'Dire Maul West'], ['dire maul north', 'Dire Maul North'], ['dm tribute', 'Dire Maul North'], ['gordok commons', 'Dire Maul North'], ['capital gardens', 'Dire Maul West'], ['dire maul back door', 'Dire Maul East, back door'], ['strat live', 'Stratholme Main Gate'], ['strat ud', 'Stratholme Service Entrance'], ['strat', 'Stratholme'], ['dire maul', 'Dire Maul']]) ok(W.search(q)[0]?.name === name, `${q} finds ${W.search(q)[0]?.name}, not ${name}`);
for (const [n, k] of [['dire maul', 5], ['stratholme', 2]]) { const l = W.entrances(W.search(n)[0]); ok(l?.length === k, `${n} has ${l?.length} doors`); for (const d of l || []) for (const side of 'ah') { const r = plan(W.search(side === 'a' ? 'stormwind' : 'orgrimmar')[0], d, { side })[0], e = r?.steps.at(-1).to; ok(e && Math.hypot(e.x - d.x, e.y - d.y) < 5, `no way to ${d.name} for ${side}`); ok(W.search(W.ref(d))[0] === d, 'link text for ' + d.name); } }
if (V.classic) { // random walks at low level
  let seed = 5, n = 0, slower = 0, safer = 0; const rnd = k => (seed = seed * 16807 % 2147483647) % k, ps = W.places.filter(p => p.m < 2 && 'td'.includes(p.k) && !p.doors), rate = r => Math.max(0, ...r.steps.map(s => s.foes ? 3 : s.d >= 2 ? s.d : 0)), risky = r => r.steps.reduce((t, s) => t + (s.foes || s.d >= 2 ? s.t : 0), 0);
  while (n < N) { const a = ps[rnd(ps.length)], b = ps[rnd(ps.length)]; if (a === b || a.m !== b.m || Math.hypot(a.x - b.x, a.y - b.y) > 4500) continue; n++;
    const o = { side: 'ah'[rnd(2)], level: 15 + rnd(21), noTaxi: true }, f = plan(a, b, o)[0], s = plan(a, b, { ...o, pref: 'safe' })[0]; if (!f || !s) continue; if (rate(s) < rate(f)) safer++;
    if (s.time > f.time + 5 && rate(s) >= rate(f)) { slower++; ok(rate(s) === rate(f) && risky(s) < risky(f) * .8, `${a.name} to ${b.name}, level ${o.level} ${o.side}: safe ${Math.round(s.time)}s rated ${rate(s)}, ${Math.round(risky(s))}s in danger; fast ${Math.round(f.time)}s rated ${rate(f)}, ${Math.round(risky(f))}s`); }
    ok(rate(s) <= rate(f), `${a.name} to ${b.name}, level ${o.level} ${o.side}: safe rated ${rate(s)}, fast ${rate(f)}`); }
  console.log(v, n, 'trips: safe has a lower rating on', safer, '| slower with the same rating but less danger on', slower);
}
console.log(v, bad ? bad + ' bad' : 'doors ok'); process.exitCode = bad ? 1 : 0;
