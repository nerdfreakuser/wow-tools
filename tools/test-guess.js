// node tools/test-guess.js [version] : on the old continents a walk may not be guessed across land the ground map knows. All four older versions.
const R = __dirname + '/../', fs = require('fs'), z = require('zlib'), P = require(R + 'engine.js'), Ground = require(R + 'paths.js'), c = {}; let bad = 0, n = 0;
for (const v of process.argv[2] ? [process.argv[2]] : ['forever', 'era', 'tbc', 'wrath']) {
  const W = new P.World(v, JSON.parse(fs.readFileSync(R + `data/${v}.json`))), find = q => W.search(q)[0], ok = (q, m) => { n++; if (!q) { bad++; console.log('BAD', v, m); } }; W.ground = {};
  for (const f of P.LANDS[v]) if (fs.existsSync(R + `ground/${f}.bin`)) Object.defineProperty(W.ground, f, { get: () => (c[f] ??= new Ground(z.gunzipSync(fs.readFileSync(R + `ground/${f}.bin`)))).as(v) });
  const trip = (a, b, o) => { const rs = W.plan(a, b, { level: P.VERSIONS[v].max, mount: 'g60', pref: 'fast', avoid: new Set(), ...o }); if (rs.length) Ground.refine(W, rs, W.ground, { level: P.VERSIONS[v].max, speed: P.MOUNTS.g60[1], pref: 'fast' }); return rs; };
  const check = (a, b, o) => { const rs = trip(a, b, o), t = `${o.side} ${a.name} to ${b.name}${o.noTaxi ? ' on foot' : ''}`; ok(rs.length, t + ': no route');
    for (const r of rs) for (const s of r.steps) if (s.k === 'walk' && s.from.m < 2) { const L = s.path, G = W.groundAt(s.from.m, s.from.x, s.from.y), far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), txt = s.real?.steps || [];
      const guess = !s.real ? [L[0], L[L.length - 1]] : /yards further/.test(txt[txt.length - 1]?.text) ? L.slice(-2) : /^Make your way/.test(txt[0]?.text) ? L.slice(0, 2) : null;
      if (guess && !L.every(p => W.label(p).includes('Thunder Bluff'))) ok(!(far(...guess) > 300 && G.apart([guess[0].x, guess[0].y], [guess[1].x, guess[1].y])), `${t}: guessed ${far(...guess) | 0} yards from ${W.label(guess[0])} to ${W.label(guess[1])}`); }
    return rs; };
  // nothing on the ground joins Azshara to Winterspring: the way is Ashenvale, Felwood and Timbermaw Hold
  for (const [a, b] of [['orgrimmar', 'everlook'], ['everlook', 'orgrimmar'], ['azshara', 'everlook'], ['everlook', 'azshara']]) for (const side of 'ah') { const w = check(find(a), find(b), { side, noTaxi: true })[0], s = w.steps.reduce((m, q) => q.k === 'walk' && (!m || q.y > m.y) ? q : m, null);
    ok(s.real?.run.some(q => q.a?.[1] === 'Felwood'), `${side} ${a} to ${b} does not go through Felwood`); ok(/Unfriendly/.test(W.furbolgs(s)) && W.dangers(s, 60)?.some(t => /Unfriendly/.test(t)), `${side} ${a} to ${b}: no word about the furbolgs`); check(find(a), find(b), { side }); }
  for (const r of trip(find('orgrimmar'), find('gadgetzan'), { side: 'h', noTaxi: true })) for (const s of r.steps) ok(!W.furbolgs(s), 'furbolgs on the way to Gadgetzan');
  let seed = 31; const rnd = k => (seed = seed * 16807 % 2147483647) % k, ps = W.places.filter(p => p.m < 2);
  for (let i = 0; i < 40; i++) { const a = ps[rnd(ps.length)], b = ps[rnd(ps.length)]; if (a !== b && a.m === b.m) check(a, b, { side: 'ah'[i & 1], noTaxi: true }); }
}
console.log(n, 'checks,', bad, 'bad'); process.exit(bad ? 1 : 0);
