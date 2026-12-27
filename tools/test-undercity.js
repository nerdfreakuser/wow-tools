// node tools/test-undercity.js : Undercity lies below the ruins, so walks may only change level by the lifts or the sewers. All versions.
const R = __dirname + '/../', fs = require('fs'), z = require('zlib'), P = require(R + 'engine.js'), Ground = require(R + 'paths.js'), c = {}; let bad = 0, n = 0;
for (const v of process.argv[2] ? [process.argv[2]] : Object.keys(P.VERSIONS)) {
  const W = new P.World(v, JSON.parse(fs.readFileSync(R + `data/${v}.json`))), ok = (q, m) => { n++; if (!q) { bad++; console.log('BAD', v, m); } }, find = q => W.search(q)[0]; W.ground = {};
  for (const f of P.LANDS[v]) if (fs.existsSync(R + `ground/${f}.bin`)) Object.defineProperty(W.ground, f, { get: () => (c[f] ??= new Ground(z.gunzipSync(fs.readFileSync(R + `ground/${f}.bin`)))).as(v) });
  for (const q of ['undercity sewers', 'uc sewers', 'sewer entrance', 'undercity sewer entrance']) ok(find(q)?.name === 'Undercity sewer entrance', `"${q}" finds ${find(q)?.name}`);
  for (const q of ['uc', 'undercity']) ok(find(q)?.name === 'Undercity' && find(q).k === 'c', `"${q}" finds ${find(q)?.name}`);
  const uc = find('undercity'), pipe = find('undercity sewers'), g = W.groundAt(0, 1672, 731), brill = find('brill'), sep = find('the sepulcher'), yd = (a, b) => g.yards([a.x, a.y], [b.x, b.y]);
  ok(yd(sep, brill) < 2700, `Sepulcher to Brill is ${yd(sep, brill)} yards by road`); ok(yd(pipe, uc) == null && yd(brill, uc) == null, 'the ground map leaks into the city');
  for (const side of 'ah') for (const mount of ['foot', P.defaultMount(v, P.VERSIONS[v].max)]) for (const noTaxi of [false, true]) for (const [a, b] of [[brill, uc], [uc, brill], [sep, uc], [uc, sep], [pipe, uc], [uc, pipe], [brill, pipe], [find('southshore'), uc], [uc, find('light\'s hope chapel')], [uc, find('orgrimmar')]]) {
    const o = { side, level: P.VERSIONS[v].max, mount, pref: 'fast', noTaxi, avoid: new Set() }, rs = W.plan(a, b, o), t = `${side} ${mount} ${a.name} to ${b.name}`; ok(rs.length, t + ': no route'); if (!rs.length) continue;
    Ground.refine(W, rs, W.ground, { level: o.level, speed: P.MOUNTS[mount][1], pref: 'fast' });
    for (const r of rs) for (const s of r.steps) if (s.k === 'walk' || s.k === 'fly') ok(s.path.every(p => W.under(p.m, p.x, p.y) === W.under(s.from.m, s.from.x, s.from.y)), t + ': a walk goes through the ground');
    const first = W.route(pipe, uc, { ...o, noTaxi: true }); if (a === pipe) ok(first.steps.some(s => s.k === 'passage' || s.k === 'lift'), t + ': no way in');
  }
}
console.log(n, 'checks,', bad, 'bad'); process.exit(bad ? 1 : 0);
