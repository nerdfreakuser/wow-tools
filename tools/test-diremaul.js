// node tools/test-diremaul.js : the way to each Dire Maul entrance keeps to the road and to the floors inside, in every version
const fs = require('fs'), z = require('zlib'), Ground = require('../paths.js'), P = require('../engine.js'); let n = 0, bad = 0;
const ok = (c, t) => { n++; if (!c) { bad++; console.log('BAD', t); } }, F = {}, px = p => [(5442 - p[1]) / 69.5, (-2367 - p[0]) / 46.33];
for (const v of Object.keys(P.LANDS)) {
  const d = JSON.parse(fs.readFileSync(`${__dirname}/../data/${v}.json`)), f = P.landOf(v, 1, -4000, 1100), g = F[f] ??= new Ground(z.gunzipSync(fs.readFileSync(`${__dirname}/../ground/${f}.bin`))), G = g.as(v), at = q => [q[3], q[4]];
  const door = s => d.pts.find(p => p[0] === s) || d.places?.find(p => p[0] === s), doors = { E: [-3760, 935], S: [-3984, 772], W: [-3823, 1250], N: [-3520, 1090] };
  const near = (p, x, y, r) => p.run.some(q => { const [a, b] = px([q.x, q.y]); return Math.hypot((a - x) * 69.5, (b - y) * 46.33) < r; });
  for (const k in doors) for (const [from, name, east] of [[[-4394, 217], 'Camp Mojache', 1], [[-4370, 3340], 'Feathermoon', 0]]) {
    const p = G.path([from, doors[k]]), t = `${v} ${name} to ${k}`; ok(p, t + ': no path'); if (!p) continue;
    const says = G.directions(p, { level: 60, from: name, to: 'the door', skip: '' }).map(q => q.text).join(' ');
    ok(p.short[1] < 25, t + ': stops short ' + p.short[1]); ok(near(p, 59.1, 44.6, 30), t + ': misses the big steps'); ok(/Climb the big steps/.test(says) && /to the door/.test(says), t + ': ' + says.slice(-200));
    if (east) { ok(near(p, 63.5, 51.7, 60), t + ': misses the bridge'); ok(near(p, 59.4, 53.2, 60), t + ': turns off the road early'); ok(p.run.filter(q => q.v === 3).length > p.run.length * .8, t + ': leaves the road'); }
    ok(!p.run.some(q => { const [a, b] = px([q.x, q.y]); return a > 59.8 && a < 63 && b > 45 && b < 51; }), t + ': over the hill');
    const back = G.path([doors[k], from]); ok(back && G.directions(back, { level: 60, from: 'the door', to: name, skip: '' }).some(q => /go down the big steps/.test(q.text)), t + ': no way back');
    for (const j in doors) if (j !== k && east) { const q = G.path([doors[k], doors[j]]); ok(q && q.yards < 1700 && !/Head|Leave/.test(G.directions(q, { level: 60, to: 'x', skip: '' }).map(e => e.text).join(' ')), `${v} ${k} to ${j}`); }
  }
}
console.log(n, 'checks,', bad, 'bad'); process.exit(bad ? 1 : 0);
