// Herbalism advice for WoW Forever. Run with --help for the options.
const HELP = `node herbs.cjs --skill 120 --level 24 --faction horde    where to pick next, and when to train
node herbs.cjs --zone "Westfall" [--skill N --level N --faction F]
node herbs.cjs --herb "Mageroyal" [--skill N]
node herbs.cjs --trainers [--faction F]
node herbs.cjs --facts       release dates, changes from Classic, bonuses, known gaps

--skill is Herbalism skill (1-300); --level is character level (1-60).`;
const { DATA, ZONES, HERBS, MAXSKILL, MAXLEVEL, howMany, gives, herbsAt, fit, recommend, training, areasOf, dangersOf, difficulty } = require('./herb-logic.cjs');
const args = process.argv.slice(2), o = {}, stop = m => { console.error(m); process.exit(1); };
if (!args.length || args.includes('--help')) { console.log(HELP); process.exit(); }
for (let i = 0; i < args.length; i++) {
  const [k, ...eq] = args[i].replace(/^--/, '').split('=');
  if (args[i].startsWith('--') && (k === 'trainers' || k === 'facts')) o[k] = true;
  else if (args[i].startsWith('--') && ['skill', 'level', 'faction', 'zone', 'herb'].includes(k)) { if (o[k] != null) stop(`--${k} was given twice. Use it once.`); o[k] = eq.length ? eq.join('=') : args[++i]; if (o[k] == null) stop(`--${k} needs a value.`); }
  else stop(`Didn't understand "${args[i]}". Try --help.`);
}
const num = (k, max) => { if (o[k] == null) return null; const n = +o[k]; if (!Number.isInteger(n) || n < 1 || n > max) stop(`--${k} must be a whole number from 1 to ${max}.`); return n; };
const S = num('skill', MAXSKILL), L = num('level', MAXLEVEL), f0 = o.faction == null ? null : { a: 'a', ally: 'a', alliance: 'a', h: 'h', horde: 'h' }[o.faction.toLowerCase()];
if (f0 === undefined) stop('--faction is alliance or horde.');
const F = f0 === 'a' ? 'Alliance' : f0 === 'h' ? 'Horde' : null;
const P = require('./engine.cjs');
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const pick = (map, q, what) => {
  const n = norm(q), all = [...map.keys()], hit = all.find(k => norm(k) === n); if (hit) return map.get(hit);
  const some = n ? all.filter(k => norm(k).includes(n)) : []; if (some.length === 1) return map.get(some[0]);
  // a typing mistake: the closest name, if it is clearly the closest
  const near = n.length > 3 ? all.map(k => [P.lev(n, norm(k)), k]).sort((a, b) => a[0] - b[0]) : [];
  if (!some.length && near[0]?.[0] <= Math.max(1, n.length * .3) && near[0][0] < near[1][0]) { console.log(`"${q}" read as: ${near[0][1]}`); return map.get(near[0][1]); }
  stop(`No ${what} called "${q}". ${some.length ? 'Did you mean' : 'Choose from'}: ${(some.length ? some : all).join(', ')}`);
};
const trainer = t => `${t.name}, ${t.location}, ${t.zone}${t.x != null ? ` (${Math.round(t.x)}, ${Math.round(t.y)})` : ''} [${t.faction}] teaches ${t.teaches.join(', ')}`;
const trainers = F => DATA.trainers.filter(t => !F || t.faction === F || t.faction === 'Neutral');
const herbLine = x => `  - ${x.n}: ${x.d.label}${x.c != null ? ', ' + howMany(x.c) : ''}`;
const SAFE = { danger: 'DANGEROUS at this level', risky: 'a bit high for this level', good: 'fits this level', easy: 'easy at this level', none: '' };
const zoneHead = z => `${z.name} (${z.continent}, ${z.faction}, levels ${z.levelMin}-${z.levelMax})${L ? ': ' + SAFE[fit(z, L).k] : ''}`;
const loops = name => DATA.route.flatMap(b => b.loops.filter(l => l.zone === name).map(l => `  Loop (skill ${b.skillMin}-${b.skillMax}): ${l.path}`));

if (o.facts) {
  const m = DATA.meta;
  console.log(`${m.game || 'WoW Forever'}: level cap ${m.levelCap}, Herbalism cap ${m.professionSkillCap}. Release ${m.releaseDate}, raids ${m.raidsUnlocked}. Facts checked ${m.dateChecked}.\nTool needed: ${m.toolRequired}\n${m.trackingNote}\n${m.racial}`);
  for (const [t, l] of [['Changes from Classic', m.differencesFromClassic], ['Sources disagree on', m.conflicts], ['Not known', m.gaps]]) console.log(`\n${t}\n` + l.map(x => '- ' + x).join('\n'));
  console.log('\nRanks\n' + DATA.ranks.map(r => `- ${r.name}: up to skill ${r.skillCap}${r.skillRequired ? `, from skill ${r.skillRequired}` : ''}, ${r.cost}`).join('\n'));
  console.log('\nSkill bonuses\n' + DATA.skillBonuses.map(b => `- ${b.name}: +${b.bonus}, ${b.source}. ${b.note || ''}`).join('\n'));
} else if (o.trainers) console.log(trainers(F).map(trainer).join('\n'));
else if (o.zone) {
  const z = pick(ZONES, o.zone, 'zone'); console.log(zoneHead(z)); if (z.notes) console.log(z.notes);
  if (F && z.faction !== F && ['Alliance', 'Horde'].includes(z.faction)) console.log(`WARNING: ${z.faction} territory.`);
  console.log('Herbs:\n' + (S ? herbsAt(z, S).map(herbLine) : z.herbs.map(n => `  - ${n}: skill ${HERBS.get(n).skillRequired ?? 'n/a (rare extra drop)'}${z.herbNodeCounts?.[n] != null ? ', ' + howMany(z.herbNodeCounts[n]) : ''}`)).join('\n'));
  const l = loops(z.name); if (l.length) console.log(l.join('\n'));
  const d = dangersOf(z); if (d.length) console.log('Dangers:\n' + d.map(x => '  - ' + x).join('\n'));
  const ar = areasOf(z, L, F); if (ar.length) console.log('Areas:\n' + ar.map(({ a, v, you, enemy }) => `  - ${a.name}${v.lo != null ? `: level ${v.lo === v.hi ? v.lo : v.lo + '-' + v.hi}${v.k === 'classic' ? ' (Classic figure)' : ''}` : ''}${you ? `, ${you === 'high' ? 'TOO HIGH' : 'tough'} at this level` : ''}${enemy ? ', enemy town' : ''}${a.note ? '. ' + a.note : ''}`).join('\n'));
} else if (o.herb) {
  const h = pick(HERBS, o.herb, 'herb');
  console.log(`${h.name}${h.isNewInForever ? ' (new in Forever)' : ''}: ${h.skillRequired == null ? 'a rare extra drop, not a node' : `needs skill ${h.skillRequired}`}${h.skillYellow != null && h.skillGreen != null && h.skillGrey != null ? `; yellow ${h.skillYellow}, green ${h.skillGreen}, grey ${h.skillGrey}` : ''}${S ? `. At ${S}: ${difficulty(h, S).label}` : ''}`);
  if (h.habitat) console.log('Grows: ' + h.habitat); if (h.scarceBonus) console.log('Bonus drop: ' + (typeof h.scarceBonus === 'string' ? h.scarceBonus : JSON.stringify(h.scarceBonus)));
  console.log('Zones:\n' + h.zones.map(n => { const z = ZONES.get(n), c = (h.nodeCounts || {})[n]; return `  - ${n}${z ? ` (${z.faction}, levels ${z.levelMin}-${z.levelMax})` : ''}${c != null ? ': ' + howMany(c) : ''}`; }).join('\n'));
} else {
  if (S == null && L == null) stop('Give --skill, --level or both.');
  if (!F) stop('Give --faction: the zones differ.');
  const R = recommend(S, L, F), top = R.top;
  if (S != null) {
    const t = training(S);
    if (t.state === 'stuck') console.log(`STOP AND TRAIN: ${S} is the ${t.prev.name} limit. Learn ${t.next.name} (${t.next.cost}) to gain more points.`);
    else if (t.state === 'now') console.log(`Can train ${t.next.name} now (${t.next.cost}); points stop at ${t.prev.skillCap} without it.`);
    else if (t.state === 'later') console.log(`Next rank: ${t.next.name}, from skill ${t.next.skillRequired} (${t.next.cost}).`);
    if (t.state === 'stuck' || t.state === 'now') console.log(`Trainers in or near the suggested zones:\n` + (l => l.length ? l : trainers(F).filter(x => x.teaches.includes(t.next.name)))(trainers(F).filter(x => x.teaches.includes(t.next.name) && R.options.some(q => q.name === x.zone))).slice(0, 5).map(x => '  - ' + trainer(x)).join('\n'));
  }
  if (R.mode === 'max') console.log(`Skill is capped at ${MAXSKILL}. These zones have the top herbs.`);
  if (R.unsafe) console.log('WARNING: the usual zones for this skill are above this character level.' + (R.elsewhere.length ? ' Safer zones that still give points: ' + R.elsewhere.map(x => x.name).join(', ') + '.' : ''));
  const danger = top.fit.k === 'danger', easy = danger ? R.elsewhere.filter(x => x.useful) : [], now = easy[0];
  const detail = (x, say) => {
    console.log(`\n${say}: ${zoneHead(x.zone)}`);
    console.log((S != null ? herbsAt(x.zone, S).map(herbLine) : x.zone.herbs.map(n => `  - ${n}: skill ${HERBS.get(n).skillRequired ?? 'n/a'}`)).join('\n'));
    const l = R.bracket && R.bracket.loops.filter(q => q.zone === x.name).map(q => '  Loop: ' + q.path), ls = l && l.length ? l : loops(x.name); if (ls.length) console.log(ls.join('\n'));
    const d = dangersOf(x.zone); if (d.length) console.log('  Dangers: ' + d.join(' | '));
  };
  // a zone that is too dangerous now never leads while a safe one still gives points
  if (now) detail(now, 'Best zone for now, though points come slowly');
  else if (danger) console.log('\nNo safe zone gives points yet. Gain some character levels first.');
  if (easy.length > 1) console.log('\nAlso safe now:\n' + easy.slice(1).map(x => `  - ${zoneHead(x.zone)}${S != null ? ', ' + herbsAt(x.zone, S).filter(q => gives(q.d.k)).slice(0, 4).map(q => q.n).join(', ') : ''}`).join('\n'));
  detail(top, danger ? `Next zone, from about level ${top.zone.levelMin}` : 'Best zone');
  const rest = [...R.options, ...R.elsewhere].filter(x => x !== top && !easy.includes(x)).slice(0, 6);
  if (rest.length) console.log('\nOther zones:\n' + rest.map(x => `  - ${zoneHead(x.zone)}${S != null && R.mode !== 'max' ? `, ${x.useful ? herbsAt(x.zone, S).filter(q => gives(q.d.k)).slice(0, 4).map(q => q.n).join(', ') : 'no herbs that give points now'}` : ''}`).join('\n'));
  if (R.bracket) console.log(`\nWhy: ${R.bracket.reason}`);
}
