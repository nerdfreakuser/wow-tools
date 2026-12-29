// node tools/remeasure.js <folder with the previous engine.js, paths.js, data/ and ground/> <version>
// After changing ground/ or the walking costs: updates the walking distances that were measured, and leaves the ones set by hand or estimated.
const fs = require('fs'), z = require('zlib'), path = require('path'), [old, v] = process.argv.slice(2), here = path.join(__dirname, '..');
const side = root => { const G = require(path.resolve(root, 'paths.js')), P = require(path.resolve(root, 'engine.js')), F = {}; return { P, yd: (a, b) => { const l = P.landOf(v, a[2], a[3], a[4]); if (l !== P.landOf(v, b[2], b[3], b[4])) return null; const f = path.join(root, 'ground', l + '.bin'); F[l] ??= fs.existsSync(f) ? new G(z.gunzipSync(fs.readFileSync(f))).as(v) : 0; return F[l] ? F[l].yards(a.slice(3, 5), b.slice(3, 5)) : null; } }; };
const A = side(old), B = side(here), file = path.join(here, 'data', v + '.json'), d = JSON.parse(fs.readFileSync(file)), big = []; let n = 0, kept = 0, lost = [];
for (const w of d.walk) {
  const a = d.pts[w[0]], b = d.pts[w[1]], l = A.P.landOf(v, a[2], a[3], a[4]); if (![0, 1, 100, 101, 200, 201].includes(l)) continue;
  const was = A.yd(a, b); if (was == null || Math.abs(was - w[2]) > 2) { kept++; continue; }
  const y = B.yd(a, b); if (y == null) { lost.push(a[0] + '>' + b[0]); continue; }
  if (Math.abs(y - w[2]) > Math.max(250, w[2] * .15)) big.push(`${a[0]}>${b[0]} ${w[2]}→${Math.round(y)}`); if (Math.round(y) !== w[2]) n++; w[2] = Math.round(y);
}
fs.writeFileSync(file, JSON.stringify(d)); console.log(v, 'updated', n, 'left alone', kept, 'no path now', lost.join('; ') || 'none', '| big changes', big.length, big.join('; '));
