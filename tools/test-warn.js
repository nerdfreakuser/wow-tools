// "Risky road" warnings on walks: real ones must show, and a stroll inside a friendly town must not. node tools/test-warn.js
const R = __dirname + '/../', fs = require('fs'), z = require('zlib'), P = require(R + 'engine.js'), Ground = require(R + 'paths.js'), J = require(R + 'journey.js');
const worlds = {}, get = v => { if (worlds[v]) return worlds[v]; const W = new P.World(v, JSON.parse(fs.readFileSync(R + `data/${v}.json`))), c = {}; W.ground = {}; for (const f of P.LANDS[v]) if (fs.existsSync(R + `ground/${f}.bin`)) Object.defineProperty(W.ground, f, { get: () => c[f] ??= new Ground(z.gunzipSync(fs.readFileSync(R + `ground/${f}.bin`))).as(v) }); return worlds[v] = W; };
let bad = 0;
// version, from, to, side, level, no flights, step number (or 0: the worst step), lowest and highest rating allowed
for (const [v, a, b, side, level, noTaxi, step, lo, hi] of [
  ['era', 'Tirisfal Glades', 'Scholomance', 'h', 40, true, 0, 2, 3], ['era', 'Blackrock Mountain', 'Redridge Mountains', 'h', 60, false, 0, 2, 3], ['era', 'Everlook', 'Moonglade', 'h', 9, true, 0, 2, 3],
  ['era', 'Stormwind City', 'Darnassus', 'a', 1, false, 0, 0, 1], ['wrath', 'Stormwind City', 'Darnassus', 'a', 1, false, 0, 2, 3], ['era', 'Goldshire', 'Stormwind City', 'a', 5, true, 0, 0, 1], ['forever', 'Razor Hill', 'Orgrimmar', 'h', 8, true, 0, 0, 1], ['forever', 'Brill', 'Undercity', 'h', 5, true, 0, 0, 1]]) {
  const W = get(v), A = W.search(a)[0], B = W.search(b)[0], rs = W.plan(A, B, { side, level, mount: 'foot', pref: 'fast', noTaxi, avoid: new Set() }); Ground.refine(W, rs, W.ground, { level, speed: P.MOUNTS.foot[1], pref: 'fast' });
  const r = rs[0], d = Math.max(0, ...r.steps.map(s => s.k === 'walk' && s.d || 0)), ts = r.steps.map((s, i) => W.describe(s, r.steps[i + 1], i === r.steps.length - 1, 'foot')), code = decodeURIComponent(J.forAddon(W, r, ts, { from: a, to: b, side, level })), tt = J.forTomTom(W, r, ts, level), ok = d >= lo && d <= hi && /road at level/.test(code) === d >= 2 && /road at level/.test(tt) === d >= 2;
  if (!ok) { bad++; console.log('FAIL', v, a, '>', b, side, level, 'rating', d, 'wanted', lo, 'to', hi, '|', r.steps.map(s => s.k + (s.d || 0)).join()); }
}
console.log(bad ? bad + ' bad' : 'warning checks passed'); process.exitCode = bad ? 1 : 0;
