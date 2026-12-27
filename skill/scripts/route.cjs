// Finds the quickest way between two places. Run with --help for the options.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), P = require('./engine.cjs'), Ground = require('./paths.cjs'), Journey = require('./journey.cjs');
const HELP = `node route.cjs "<from>" "<to>" --version V [options]
node route.cjs --find "<place>" --version V      list places that match a name

  --version   ${Object.keys(P.VERSIONS).join(' | ')}   (era also covers Hardcore and Season of Discovery)
  --faction   alliance | horde            left out: both are worked out
  --level     character level             left out: the level cap
  --mount     ${Object.keys(P.MOUNTS).map(k => k + ' = ' + P.MOUNTS[k][0]).join('\n              ')}
                                         left out: a usual one for that version and level
  --class     mage | druid | dk | shaman | monk ...   adds that class's teleports
  --hearth    "<inn's town>"             only if the hearthstone is ready to use
  --dalaran                              has the Dalaran Hearthstone (retail)
  --prefer    fast | simple | safe       simple = fewer changes; safe = safer roads (old world only)
  --no-flights                           has no flight paths yet
  --can-fly                              has the account-wide tome: flies in Northrend from 68 (wrath) or Pandaria from 85 (mop)
  --brief                                leave out the walking directions
  --code      addon | tomtom             also print the best route as text to paste into the game;
                                         needs --faction. addon = our Route Planner addon
  --save      file                       write that text to a file as well, so it can be handed over unchanged
  --without   ids                        steps the player can't use, from the [brackets], comma separated

Places: names, nicknames ("org", "brd"), typos, or map coordinates ("Durotar 45, 60").`;
const FLAGS = ['version', 'faction', 'level', 'mount', 'class', 'hearth', 'prefer', 'without', 'find', 'code', 'save'];
const args = process.argv.slice(2), o = {}, pos = [], used = new Set();
const stop = m => { console.error(m); process.exit(1); };
if (!args.length || args.includes('--help')) { console.log(HELP); process.exit(); }
for (let i = 0; i < args.length; i++) {
  if (!args[i].startsWith('--')) { pos.push(args[i]); continue; }
  const [k, ...eq] = args[i].slice(2).split('=');
  if (used.has(k)) stop(`--${k} was given twice. Use it once.`); used.add(k);
  if (k === 'dalaran') o.dalaran = true;
  else if (k === 'no-flights') o.noTaxi = true;
  else if (k === 'brief') o.brief = true;
  else if (k === 'can-fly') o.tome = true;
  else if (FLAGS.includes(k)) { o[k] = eq.length ? eq.join('=') : args[++i]; if (o[k] == null) stop(`--${k} needs a value.`); }
  else stop(`No option --${k}. Try --help.`);
}
const v = (o.version || '').toLowerCase(), V = Object.hasOwn(P.VERSIONS, v) && P.VERSIONS[v];
if (!V) stop('Give --version: ' + Object.keys(P.VERSIONS).join(', '));
const W = new P.World(v, JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', v + '.json'), 'utf8')));
// each land's ground is read the first time a route touches it
W.ground = {}; for (const f of P.LANDS[v]) { const file = path.join(__dirname, '..', 'ground', f + '.bin'); let g; if (fs.existsSync(file)) Object.defineProperty(W.ground, f, { get: () => g ??= new Ground(zlib.gunzipSync(fs.readFileSync(file))).as(v) }); }
const KIND = { c: 'city', z: 'zone', t: 'place', d: 'dungeon or raid', x: 'map coordinates' };
const show = p => `${p.name} (${KIND[p.k]}, ${W.where(p)})`;
const maybe = q => { const s = W.suggest(q); return s.length ? ` Did you mean: ${s.map(show).join('; ')}?` : ''; };
if (o.find) { const r = W.search(o.find); console.log(r.length ? r.map(show).join('\n') : `Nothing in ${V.name} matches "${o.find}".${maybe(o.find)}`); process.exit(); }
if (pos.length !== 2) stop('Give two places, each in quotes. Try --help.');

const level = o.level == null ? V.max : +o.level;
if (!Number.isInteger(level) || level < 1 || level > V.max) stop(`--level must be a whole number from 1 to ${V.max} in ${V.name}.`);
const mount = o.mount || P.defaultMount(v, level), can = P.mountsFor(v, level);
if (!can.includes(mount)) stop(`Mount "${mount}" isn't available at level ${level} in ${V.name}. Choose from: ${can.join(', ')}`);
const pref = o.prefer || 'fast'; if (!['fast', 'simple', 'safe'].includes(pref)) stop('--prefer is fast, simple or safe.');
if (pref === 'safe' && !V.classic) stop(`--prefer safe only works for ${Object.values(P.VERSIONS).filter(x => x.classic).map(x => x.name).join(', ')}.`);
const cls = (o.class || '').toLowerCase().replace(/^death ?knight$/, 'dk');
if (cls && !['mage', 'druid', 'dk', 'shaman', 'monk', 'warrior', 'paladin', 'hunter', 'rogue', 'priest', 'warlock', 'demonhunter', 'evoker'].includes(cls.replace(/ /g, ''))) stop(`Unknown class "${o.class}".`);
const f = o.faction == null ? null : { a: 'a', ally: 'a', alliance: 'a', h: 'h', horde: 'h' }[o.faction.toLowerCase()]; if (f === undefined) stop('--faction is alliance or horde.');
const code = (o.code || '').toLowerCase(); if (code && !['addon', 'tomtom'].includes(code)) stop('--code is addon or tomtom.');
if (code && !f) stop('--code needs --faction, because the two sides get different routes.');
if (o.save != null && !o.save.trim()) stop('--save needs a file name.');
if (o.save && !code) stop('--save goes with --code.');
const find = q => {
  const r = W.search(q), p = r[0]; if (!p) stop(`Nothing in ${V.name} matches "${q}".${maybe(q) || ' Try the zone, or another version.'}`);
  const rest = r.slice(1, W.exact(q, p) ? 8 : 4).filter(x => W.exact(q, p) ? x.name === p.name && (x.m !== p.m || Math.hypot(x.x - p.x, x.y - p.y) > 900) : x.name !== p.name || x.m !== p.m);
  const wing = W.wingless(q, p);
  console.log(`"${q}" read as: ${show(p)}` + (rest.length ? `\n    also matching: ${rest.map(show).join('; ')}` : '') + (wing.length ? `\n    (I have no separate entrance for "${wing.join(' ')}")` : '')); return p;
};
const a = find(pos[0]), b = find(pos[1]), hearth = o.hearth ? find(o.hearth) : null, avoid = (o.without || '').split(',').map(s => s.trim()).filter(Boolean);
const bad = avoid.filter(x => !/^([fl]\d+|t[a-z]+\d?)$/.test(x)); if (bad.length) stop(`--without takes ids like f12, l3 or tsw, not "${bad[0]}".`);
const none = avoid.filter(x => !W.known(x)); if (none.length) stop(`${V.name} has no step with the id "${none[0]}". Copy it from the [brackets] in an earlier answer.`);
console.log(`${V.name}, level ${level}, ${P.MOUNTS[mount][0]}${cls ? ', ' + cls : ''}`);
const doors = W.entrances(b), target = b;
if (W.note(b)) console.log('NOTE: ' + W.note(b));
if (doors) console.log(`NOTE: ${b.name} has ${doors.length} entrances. Below is the best way to each one; give an entrance by name for other ways there.`);

for (const side of f ? [f] : ['a', 'h']) {
  console.log(`\n=== ${side === 'a' ? 'Alliance' : 'Horde'} ===`);
  if (a.name === b.name && a.m === b.m) { console.log('Already there.'); continue; }
  let found = false;
  for (const b of doors || [target]) {
  if (doors) { console.log(`\n--- ${b.name} ---`); if (W.note(b)) console.log('NOTE: ' + W.note(b)); }
  const rs = W.plan(a, b, { side, level, tome: !!o.tome, mount, cls, pref, dala: !!o.dalaran, noTaxi: !!o.noTaxi, hearth, avoid: new Set(avoid) });
  if (!rs.length) { const air = W.needsWings(a, b, { side, level, tome: !!o.tome, mount, avoid: new Set(avoid) }); console.log(W.why(a, b, side) ? 'No way found. ' + W.why(a, b, side) : air ? (air.own ? 'No way found. You need to fly there.' : 'No way found without a flying mount' + (o.noTaxi ? ' or a flight path.' : '.')) + (air.when ? ` ${air.when}.` : '') : 'No way found. It may need a quest, a class teleport, or a step that was ruled out.'); continue; }
  found = true; const main = rs[0]; Ground.refine(W, rs, W.ground, { level, speed: P.MOUNTS[mount][1], pref }); if (rs[0] !== main) main.label = 'another way';
  if (!rs[0].steps.length) { console.log('Already there.'); continue; }
  const low = W.grounded(rs[0], { level, mount, tome: !!o.tome }); if (low) console.log('NOTE: ' + low);
  (doors ? rs.slice(0, 1) : rs).forEach((r, i) => {
    const wait = r.steps.reduce((t, s) => t + (s.wait || 0), 0);
    console.log(`\n${i ? 'Another way (' + r.label.toLowerCase() + ')' : 'Best route'}, about ${P.mins(r.time)}${wait > 45 ? ` (${P.mins(wait)} of it average waiting)` : ''}`);
    if (!i && (r.brave || W.hostile(b, side))) console.log(`  WARNING: enemy territory, guards will attack${r.brave ? '; there is no friendly way in' : ''}.`);
    r.steps.forEach((s, n) => {
      const [what, more, id] = W.describe(s, r.steps[n + 1], n === r.steps.length - 1, mount);
      console.log(`  ${n + 1}. ${what}, ${P.mins(s.t)}${s.wait ? ` (about ${P.mins(s.wait)} wait)` : ''}${id ? ` [${id}]` : ''}${more ? `\n     ${more}` : ''}${s.d >= 2 ? `\n     WARNING: ${s.d === 3 ? 'very dangerous' : 'risky'} road at level ${level}` : ''}${s.foes ? `\n     WARNING: ${W.guards(s)}` : ''}${W.timbermaw(s) ? `\n     WARNING: ${W.furbolgs(s)}` : ''}`);
      if (s.real && !i && !o.brief && s.real.yards > 250) for (const d of s.real.steps) console.log(`     - ${d.text}${d.at ? ` (to ${d.at})` : ''}${d.warn ? ` WARNING: ${d.warn}` : ''}`);
    });
  });
  if (code && !doors) {
    const ts = rs[0].steps.map((s, n) => W.describe(s, rs[0].steps[n + 1], n === rs[0].steps.length - 1, mount));
    const text = code === 'addon' ? Journey.forAddon(W, rs[0], ts, { from: a.name, to: b.name, side, level }) : Journey.forTomTom(W, rs[0], ts, level);
    if (!text) console.log('\nNo TomTom list: this route has no point on a map to aim for.');
    else {
      console.log(`\n${code === 'addon' ? 'ADDON CODE (one line; type /route in the game and paste)' : 'TOMTOM LIST (type /ttpaste in the game, paste, press Paste)'}, best route only:\n${text}`);
      if (o.save) {
        const to = path.resolve(o.save), why = { ENOENT: 'that folder does not exist', EISDIR: 'that is a folder, not a file', EACCES: 'no permission to write there', EPERM: 'no permission to write there', EROFS: 'that place is read-only' };
        try { fs.writeFileSync(to, text); console.log(`(also saved to ${to})`); } catch (e) { console.log(`(NOT saved to ${to}: ${why[e.code] || e.code}. The code above is complete.)`); }
      }
    }
  }
  }
  if (!found) continue;
  if (code && doors) console.log(`\nNO CODE: a code leads to one entrance. Run this again with one of: ${doors.map(d => d.name).join('; ')}`);
  // The part after # stays in the browser; it is not sent to the site.
  const q = new URLSearchParams({ v, side, level, mount, from: W.ref(a), to: W.ref(b), pref }); if (cls) q.set('cls', cls); if (o.noTaxi) q.set('nofp', '1'); if (o.tome) q.set('tome', '1');
  console.log(`\nMap: https://nerdfreakuser.github.io/wow-tools/#${q}` + (hearth || avoid.length || o.dalaran ? '\n  (the link leaves out the hearthstones and ruled-out steps, so it may show a different route)' : ''));
}
