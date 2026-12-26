// node tools/addon-routes.js <out.txt> [how many] [part/parts] [version] : real routes for tools/test-addon.lua, and checks on both exports.
// Each line: from|to|side|notes|code
const fs = require('fs'), path = require('path'), zlib = require('zlib'), root = path.join(__dirname, '..'), P = require('../engine.js'), Ground = require('../paths.js'), J = require('../journey.js');
const V = process.argv[5] || 'forever', W = new P.World(V, JSON.parse(fs.readFileSync(`${root}/data/${V}.json`))), G = {}; W.ground = {};
for (const f of P.LANDS[V]) Object.defineProperty(W.ground, f, { get: () => G[f] ??= new Ground(zlib.gunzipSync(fs.readFileSync(`${root}/ground/${f}.bin`))).as(V) });
let seed = 11; const rnd = n => (seed = seed * 16807 % 2147483647) % n, places = W.places.filter(p => 'ctd'.includes(p.k));
const [part, parts] = (process.argv[4] || '0/1').split('/').map(Number), out = []; let bad = 0, longest = 0, lines = 0; const fail = m => { bad++; console.log('FAIL ' + m); };
const fixed = [['Thelsamar', 'Menethil Harbor', 'a', 24, true], ['Orgrimmar', 'Booty Bay', 'h', 35], ['Stormwind', 'Darnassus', 'a', 12], ['Thunder Bluff', 'Undercity', 'h', 20], ['Ironforge', 'Stormwind', 'a', 10], ['Darkshire', 'Blackrock Depths', 'a', 52]];
for (let i = 0; i < +(process.argv[3] || 150); i++) {
  const f = fixed[i], a = f ? W.search(f[0])[0] : places[rnd(places.length)], b = f ? W.search(f[1])[0] : places[rnd(places.length)], side = f ? f[2] : 'ah'[rnd(2)], level = f ? f[3] : P.VERSIONS[V].max, mount = f || rnd(2) ? 'foot' : P.defaultMount(V, level), noTaxi = f ? !!f[4] : rnd(3) === 0, hearth = !f && rnd(5) === 0 ? places[rnd(places.length)] : null; if (a === b || i && i % parts !== part) continue; // every part starts with the same first route
  const rs = W.plan(a, b, { side, level, mount, pref: 'fast', noTaxi, avoid: new Set(), hearth }); if (!rs[0]?.steps.length) continue;
  Ground.refine(W, rs, W.ground, { level, speed: P.MOUNTS[mount][1], pref: 'fast' }); const r = rs[0], ts = r.steps.map((s, i) => W.describe(s, r.steps[i + 1], i === r.steps.length - 1, mount)), name = `${a.name} to ${b.name}`;
  const code = J.forAddon(W, r, ts, { from: a.name, to: b.name, side }), tt = J.forTomTom(W, r, ts); longest = Math.max(longest, code.length);
  if (/[^\x20-\x7e]|\|/.test(code)) fail(name + ': characters the game would change');
  if (r.steps.some(s => s.k === 'walk') && !tt) fail(name + ': nothing for TomTom');
  for (const l of tt ? tt.split('\n') : []) { lines++; const m = l.match(/^\/way #(\d+) (\d+\.\d\d) (\d+\.\d\d) \d+\. \S/); if (!m || +m[2] > 100 || +m[3] > 100 || !W.zones.some(z => z[6] === +m[1])) fail(name + ': ' + l); }
  out.push([a.name, b.name, side, noTaxi ? 'no flights' : '', code].join('|'));
}
fs.writeFileSync(process.argv[2], out.join('\n')); console.log(`${out.length} routes, longest code ${longest} characters, ${lines} TomTom lines, ${bad} bad`); process.exitCode = bad ? 1 : 0;
