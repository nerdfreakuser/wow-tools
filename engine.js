// Route engine: place search + shortest path over walking, flying, taxis, boats, zeppelins, portals and teleports.
(function (root) {
'use strict';
const VERSIONS = {
  forever: { name: 'Forever', sub: 'Classic+ · level 60', max: 60, classic: true },
  retail: { name: 'Retail', sub: 'Midnight · level 90', max: 90 },
  era: { name: 'Classic Era', sub: 'Also Hardcore, SoD', max: 60, classic: true },
  tbc: { name: 'Burning Crusade', sub: 'Anniversary · level 70', max: 70, classic: true },
  wrath: { name: 'Wrath', sub: 'Lich King · level 80', max: 80, classic: true },
  mop: { name: 'Mists Classic', sub: 'Pandaria · level 90', max: 90 }
};
// label, ground yd/s, flying yd/s (0 = cannot fly), minimum level by version
const MOUNTS = {
  foot: ['On foot', 7, 0, {}],
  g60: ['Ground mount, 60%', 11.2, 0, { forever: 40, era: 40, tbc: 30, wrath: 20, mop: 20, retail: 10 }],
  g100: ['Ground mount, 100%', 14, 0, { forever: 60, era: 60, tbc: 60, wrath: 40, mop: 40, retail: 20 }],
  f60: ['Flying, slow', 14, 11.2, { tbc: 70 }],
  f150: ['Flying, 150%', 14, 17.5, { wrath: 60, mop: 60, retail: 30 }],
  f280: ['Flying, 280%', 14, 26.6, { tbc: 70, wrath: 70, mop: 70 }],
  f310: ['Flying, 310%', 14, 28.7, { tbc: 70, wrath: 70, mop: 80, retail: 40 }],
  sky: ['Skyriding', 14, 60, { retail: 10 }]
};
const mountsFor = (v, lvl) => Object.keys(MOUNTS).filter(k => k === 'foot' || (MOUNTS[k][3][v] && lvl >= MOUNTS[k][3][v]));
const defaultMount = (v, lvl) => {
  const m = mountsFor(v, lvl);
  const order = v === 'retail' ? ['sky', 'g60'] : v === 'era' || v === 'forever' ? ['g60'] : ['f280', 'f150', 'f60', 'g100', 'g60'];
  return order.find(k => m.includes(k)) || 'foot';
};
// Lands where flying has to be learned separately: [level, level with the account-wide tome, name]
const WINGS = { wrath: { 571: [77, 68, 'Northrend'] }, mop: { 571: [68, 68, 'Northrend'], 870: [90, 85, 'Pandaria'] } };
// guarded towns without a flight master in some versions
const HOMES = { a: ['Goldshire', 'Kharanos', 'Dolanaar', 'Azure Watch'], h: ['Razor Hill', 'Brill', 'Bloodhoof Village', "Sen'jin Village", 'Falconwing Square', 'Fairbreeze Village'] };
// Places without a flight master that guards hold, on the old continents: [name, side, versions; all if left out]. Silverwind Refuge is a Horde flight master from Mists on.
const HELD = [['Silverwing Outpost', 'a'], ['Silverwing Grove', 'a'], ['Northshire Abbey', 'a'], ['Warsong Labor Camp', 'h'], ['Silverwind Refuge', 'a', ['era', 'forever', 'tbc', 'wrath']]];
const GUARDS = 240; // seconds worth spending to keep out of an enemy town
const TAXI = 30; // measured yards per second
const CITY = {
  sw: ['Stormwind', 0, -9004, 870], if: ['Ironforge', 0, -4613, -915], da: ['Darnassus', 1, 9655, 2510], ex: ['The Exodar', 530, -4031, -11569],
  th: ['Theramore', 1, -3748, -4440], og: ['Orgrimmar', 1, 1552, -4420], og2: ['Orgrimmar', 1, 1445, -4499], uc: ['Undercity', 0, 1780, 55], tb: ['Thunder Bluff', 1, -967, 284],
  sm: ['Silvermoon City', 530, 9998, -7106], st: ['Stonard', 0, -10469, -3331], sh: ['Shattrath City', 530, -1824, 5417], dn: ['Dalaran (Northrend)', 571, 5807, 588],
  va: ['Shrine of Seven Stars', 870, 917, 294], vh: ['Shrine of Two Moons', 870, 1579, 897], ss: ['Stormshield', 1116, 3744, -4055], ws: ['Warspear', 1116, 5267, -4060],
  db: ['Dalaran (Broken Isles)', 1220, -828, 4371], bo: ['Boralus', 1643, 1137, -538], dz: ["Dazar'alor", 1642, -1129, 774], or: ['Oribos', 2222, -1834, 1542],
  vk: ['Valdrakken', 2444, 266, -1048], dg: ['Dornogal', 2552, 2915, -2400], tba: ['Tol Barad', 732, -369, 1058], tbh: ['Tol Barad', 732, -603, 1387],
  uc2: ['Tirisfal Glades', 0, 1947, -98], da2: ['Darkshore', 1, 7415, 46]
};
const MAGE = {
  forever: { a: 'sw if da', h: 'og uc tb' }, era: { a: 'sw if da', h: 'og uc tb' },
  tbc: { a: 'sw if da ex th sh', h: 'og uc tb sm st sh' }, wrath: { a: 'sw if da ex th sh dn', h: 'og uc tb sm st sh dn' },
  mop: { a: 'sw if da ex th sh dn tba va', h: 'og2 uc tb sm st sh dn tbh vh' },
  retail: { a: 'sw if da2 ex th sh dn tba va ss db bo or vk dg', h: 'og2 uc2 tb sm st sh dn tbh vh ws db dz or vk dg' }
};
// The level each teleport is learned at, from the game's SpellLevels table; two numbers = other spells, that one
const TELE = { forever: [20, { da: 30, tb: 30, moon: 10 }], era: [20, { da: 30, tb: 30, moon: 10 }], tbc: [20, { da: 30, tb: 30, th: 35, st: 35, sh: 60, moon: 10 }],
  wrath: [20, { da: 30, tb: 30, th: 35, st: 35, sh: 60, dn: 71, moon: 10, dk: 55 }], mop: [17, { st: 52, sh: 62, dn: 71, tba: 85, tbh: 85, va: 90, vh: 90, moon: 14, dk: 55 }],
  retail: [21, { db: 11, bo: 11, dz: 11, or: 52, vk: 62, dg: 62, moon: 22, dk: 10 }] };
const canTele = (v, id, level) => level >= (TELE[v][1][id] ?? TELE[v][0]);
// Things a traveller should know about a place before setting off
const SHUT = "isn't open in Forever yet (as of December 2026). This goes to where its entrance has always been.";
const NOTE = {
  forever: { 'Molten Core': SHUT, 'Blackwing Lair': SHUT, "Zul'Gurub": SHUT, "Ruins of Ahn'Qiraj": SHUT, "Ahn'Qiraj Temple": SHUT, Naxxramas: SHUT, 'City of Dalaran': 'needs the Dalaran Sewer Key: someone in the group must have done the quests for it.',
    'The Drowned City': 'has its entrance under water, in a cave off the coast.', 'The Barrow Deeps': 'can also be entered from Mount Hyjal.' },
  era: { Naxxramas: 'needs the Argent Dawn attunement before its portal in Plaguewood will take you in.' }, tbc: { Naxxramas: 'needs the Argent Dawn attunement before its portal in Plaguewood will take you in.' },
  wrath: { Naxxramas: 'floats high above the ground. You need to fly up to it or be summoned.' }, mop: { Naxxramas: 'floats high above the ground. You need to fly up to it or be summoned.' },
  retail: { "Ny'alotha, the Waking City": 'opens in the Vale of Eternal Blossoms or in Uldum, whichever is under attack that week. This goes to the one in the Vale.', "The Unbinding of Kith'ix": "is entered from the Underbelly, below the back of the Vaults of Atal'Utek. This goes to the way down.", "Altar of Fangs": "is inside the Vaults of Atal'Utek.", 'The Venomous Abyss': "is inside the Vaults of Atal'Utek." }
};
for (const v of ['tbc', 'wrath', 'mop', 'retail']) for (const n of ['The Arcatraz', 'The Botanica', 'The Mechanar', 'Tempest Keep (The Eye)']) NOTE[v][n] = 'floats in the void off Netherstorm. You need to fly up to it or be summoned.';
for (const v of ['mop', 'retail']) for (const n of ['The Vortex Pinnacle', 'Throne of the Four Winds', 'Blackwing Descent', 'The Bastion of Twilight', 'The Stonecore', 'Firelands']) NOTE[v][n] = 'has its entrance high up. You need to fly there or be summoned.';
for (const v of ['wrath', 'mop']) for (const n of ['Halls of Stone', 'Halls of Lightning']) NOTE[v][n] = 'is high up in the Storm Peaks. You need to fly there, or already have the flight path to Ulduar.';
for (const v of ['forever', 'era', 'tbc', 'wrath']) {
  for (const n of ['Dire Maul West', 'Dire Maul North', 'Dire Maul East, back door']) NOTE[v][n] = 'needs the Crescent Key, which drops from Pusillin inside Dire Maul East, or a rogue with 300 Lockpicking.';
  NOTE[v]['Stratholme Service Entrance'] = 'needs the Key to the City, which drops from Magistrate Barthilas inside Stratholme, or a rogue who can pick the lock.';
  NOTE[v].Uldaman = 'also has a back entrance in the east of the Badlands. Search for “Uldaman back entrance” to go there.';
}
for (const v in NOTE) { NOTE[v]['Dire Maul East, south hall'] = 'is down a side passage. Guides differ a little on the exact spot, so look around when you get there.'; NOTE[v].Maraudon = 'has one way in from outside. Inside the cave, the orange and the purple crystals lead to its two entrances.'; NOTE[v]["Ruins of Ahn'Qiraj"] = 'is past the Scarab Wall: keep left. The Temple is to the right.'; }
for (const n of ['Undercity', 'Undercity sewer entrance']) NOTE.retail[n] = 'was destroyed in Battle for Azeroth. If you find it in ruins, talk to Zidormi in Tirisfal Glades to go back to how it was.';
NOTE.retail['The Tidebound Grotto'] = "has its entrance under water, at the Wreck of Gral's Belly.";
for (const v of ['mop', 'retail']) NOTE[v]['Throne of Thunder'] = 'is on the Isle of Thunder. This goes to your faction’s portal to the island, outside Shado-Pan Garrison.';
const ALIAS = {
  sw: 'Stormwind City', stormwind: 'Stormwind City', org: 'Orgrimmar', orgri: 'Orgrimmar', if: 'Ironforge', uc: 'Undercity', tb: 'Thunder Bluff', darn: 'Darnassus', dar: 'Darnassus', exo: 'The Exodar',
  smc: 'Silvermoon City', sm: 'Scarlet Monastery', shat: 'Shattrath City', shatt: 'Shattrath City', dala: 'Dalaran', bb: 'Booty Bay', xr: 'The Crossroads', xroads: 'The Crossroads', crossroads: 'The Crossroads', stv: 'Stranglethorn Vale',
  gadget: 'Gadgetzan', gadg: 'Gadgetzan', theramore: 'Theramore Isle', brd: 'Blackrock Depths', brs: 'Blackrock Spire', lbrs: ['Lower Blackrock Spire', 'Blackrock Spire'], ubrs: ['Upper Blackrock Spire', 'Blackrock Spire'], mc: 'Molten Core', bwl: 'Blackwing Lair', ony: "Onyxia's Lair", zg: "Zul'Gurub",
  aq20: "Ruins of Ahn'Qiraj", aq40: ["Ahn'Qiraj Temple", "Temple of Ahn'Qiraj"], aq: ["Ahn'Qiraj Temple", "Temple of Ahn'Qiraj"], naxx: 'Naxxramas', dm: 'Deadmines', vc: 'Deadmines', wc: 'Wailing Caverns', sfk: 'Shadowfang Keep', bfd: 'Blackfathom Deeps', stocks: 'Stormwind Stockade', gnomer: 'Gnomeregan',
  rfk: 'Razorfen Kraul', rfd: 'Razorfen Downs', rfc: 'Ragefire Chasm', ulda: 'Uldaman', zf: "Zul'Farrak", mara: 'Maraudon', st: 'Sunken Temple', scholo: 'Scholomance', strat: 'Stratholme', dme: 'Dire Maul East',
  epl: 'Eastern Plaguelands', wpl: 'Western Plaguelands', ungoro: "Un'Goro Crater", kara: 'Karazhan', bt: 'Black Temple', ssc: 'Serpentshrine Cavern', za: "Zul'Aman", mgt: "Magisters' Terrace", swp: 'Sunwell Plateau', sunwell: 'Sunwell Plateau',
  tk: 'Tempest Keep (The Eye)', eye: 'Tempest Keep (The Eye)', bm: ['The Black Morass', 'Blackrock Mountain'], ohb: 'Old Hillsbrad Foothills', durnholde: 'Old Hillsbrad Foothills', ramps: 'Hellfire Ramparts', bf: 'The Blood Furnace', shh: 'The Shattered Halls', mag: "Magtheridon's Lair",
  togc: 'Trial of the Crusader', toc: 'Trial of the Champion', voa: 'Vault of Archavon', os: 'The Obsidian Sanctum', eoe: 'The Eye of Eternity', uk: 'Utgarde Keep', up: 'Utgarde Pinnacle', dtk: "Drak'Tharon Keep",
  soo: 'Siege of Orgrimmar', tot: 'Throne of Thunder', hof: 'Heart of Fear', toes: 'Terrace of Endless Spring', msv: "Mogu'shan Vaults", msp: "Mogu'shan Palace", spm: 'Shado-Pan Monastery', gss: 'Gate of the Setting Sun', snt: 'Siege of Niuzao Temple', tjs: 'Temple of the Jade Serpent',
  dmn: 'Dire Maul North', dmw: 'Dire Maul West', dmt: 'Dire Maul North', dmeast: 'Dire Maul East', dmnorth: 'Dire Maul North', dmwest: 'Dire Maul West', dmtribute: 'Dire Maul North', diremaultribute: 'Dire Maul North', diremaullibrary: 'Dire Maul West',
  warpwoodquarter: 'Dire Maul East', capitalgardens: 'Dire Maul West', gordokcommons: 'Dire Maul North', diremaulwarpwoodquarter: 'Dire Maul East', diremaulcapitalgardens: 'Dire Maul West', diremaulgordokcommons: 'Dire Maul North', dmback: 'Dire Maul East, back door', dmeback: 'Dire Maul East, back door', diremaulback: 'Dire Maul East, back door', diremaulbackdoor: 'Dire Maul East, back door', dmebackdoor: 'Dire Maul East, back door', lariss: 'Lariss Pavillion',
  ...Object.fromEntries(['strat', 'stratholme'].flatMap(s => [...['live', 'living', 'scarlet', 'main', 'maingate', 'mainentrance', 'front'].map(w => [s + w, 'Stratholme Main Gate']), ...['ud', 'undead', 'dead', 'service', 'serviceentrance', 'servicegate', 'side', 'back', 'baron', 'eastwallgate'].map(w => [s + w, 'Stratholme Service Entrance'])])),
  uldaback: 'Uldaman back entrance', uldamanbackdoor: 'Uldaman back entrance',
  sp: 'The Slave Pens', ub: 'The Underbog', sv: ['The Steamvault', 'The Stonevault'], mt: ['Mana-Tombs', "Magisters' Terrace"], ac: 'Auchenai Crypts', sl: 'Shadow Labyrinth', slabs: 'Shadow Labyrinth', shadowlabs: 'Shadow Labyrinth', seth: 'Sethekk Halls', mags: "Magtheridon's Lair", mech: 'The Mechanar', arc: 'The Arcatraz',
  hos: 'Halls of Stone', hol: 'Halls of Lightning', hor: 'Halls of Reflection', pos: 'Pit of Saron', fos: 'The Forge of Souls', cos: ['The Culling of Stratholme', 'Court of Stars'], occ: 'The Oculus', rs: 'The Ruby Sanctum', wg: 'Wintergrasp', vh: ['Violet Hold', 'The Violet Hold'], gd: 'Gundrak', ok: "Ahn'kahet: The Old Kingdom", an: 'Azjol-Nerub', nex: 'The Nexus', malygos: 'The Eye of Eternity', sarth: 'The Obsidian Sanctum',
  hoo: 'Halls of Origination', fl: 'Firelands', bot: ['The Botanica', 'The Bastion of Twilight'], bwd: 'Blackwing Descent', ds: 'Dragon Soul', tott: 'Throne of the Tides', tofw: 'Throne of the Four Winds', totfw: 'Throne of the Four Winds', vp: 'The Vortex Pinnacle', gb: 'Grim Batol', brc: 'Blackrock Caverns', lct: "Lost City of the Tol'vir", sc: 'The Stonecore', isleofthunder: 'Throne of Thunder', thunderisle: 'Throne of Thunder',
  hfc: 'Hellfire Citadel', hoa: 'Halls of Atonement', top: 'Theater of Pain', dfc: 'Darkflame Cleft', mots: 'Mists of Tirna Scithe', nw: 'The Necrotic Wake', soa: 'Spires of Ascension', dos: 'De Other Side', eoa: 'Eye of Azshara', nl: "Neltharion's Lair", sob: 'Siege of Boralus', dht: 'Darkheart Thicket', brh: 'Black Rook Hold', hov: 'Halls of Valor', wm: 'Waycrest Manor', td: 'Tol Dagor', np: 'Nerub-ar Palace', ml: 'The MOTHERLODE!!',
  openingofthedarkportal: 'The Black Morass', escapefromdurnholde: 'Old Hillsbrad Foothills', battleformounthyjal: 'Hyjal Summit', // names from the game files, kept for old links
  icc: 'Icecrown Citadel', hfp: 'Hellfire Peninsula',
  sewer: 'Undercity sewer entrance', sewers: 'Undercity sewer entrance', ucsewer: 'Undercity sewer entrance', ucsewers: 'Undercity sewer entrance', undercitysewers: 'Undercity sewer entrance', undercitybackdoor: 'Undercity sewer entrance', undercitybackentrance: 'Undercity sewer entrance', ucback: 'Undercity sewer entrance', ucbackdoor: 'Undercity sewer entrance',
  dorn: 'Dornogal', bora: 'Boralus', valdra: 'Valdrakken', cot: ['Caverns of Time', 'City of Threads'], lhc: "Light's Hope Chapel", brm: 'Blackrock Mountain', hyjal: ['Mount Hyjal', 'Hyjal Summit'], mounthyjal: ['Mount Hyjal', 'Hyjal Summit'], mh: 'Hyjal Summit', chillwind: 'Chillwind Camp'
};
// nicknames that mean something else in one version
const ALIAS_IN = { retail: {
  rlp: 'Ruby Life Pools', aof: 'Altar of Fangs', don: 'Den of Nalorakk', mr: 'Murder Row', bv: 'The Blinding Vale', tbv: 'The Blinding Vale', vsa: 'Voidscar Arena', tos: ['Temple of Sethraliss', 'Tomb of Sargeras'], kr: "Kings' Rest",
  ws: 'Windrunner Spire', wrs: 'Windrunner Spire', npx: 'Nexus-Point Xenas', sott: 'Seat of the Triumvirate', brf: 'Blackrock Foundry', hm: 'Highmaul', nh: 'The Nighthold', tov: 'Trial of Valor', bod: "Battle of Dazar'alor", ep: 'The Eternal Palace', cn: 'Castle Nathria', sod: 'Sanctum of Domination', sfo: 'Sepulcher of the First Ones',
  voti: 'Vault of the Incarnates', ats: 'Aberrus, the Shadowed Crucible', hoi: 'Halls of Infusion', doti: 'Dawn of the Infinite', psf: 'Priory of the Sacred Flame', cm: 'Cinderbrew Meadery', db: 'The Dawnbreaker', bh: 'Brackenhide Hollow', lou: 'Liberation of Undermine', mfo: 'Manaforge Omega', id: 'Iron Docks', sbg: 'Shadowmoon Burial Grounds',
  aa: "Algeth'ar Academy", ak: 'Ara-Kara, City of Echoes', en: 'The Emerald Nightmare', av: 'The Azure Vault',
  cos: ['Court of Stars', 'The Culling of Stratholme'], mt: ["Magisters' Terrace", 'Mana-Tombs'], sv: ['The Stonevault', 'The Steamvault'] } };
// words added to a dungeon's name that don't change where it is: wings, sizes, difficulty
const WING = new Set('east west north south lib library cath cathedral arm armory armoury gy graveyard live living ud undead side service back purple orange'.split(' '));
const EXTRA = new Set('back purple orange east west north south lib library cath cathedral arm arms armory armoury gy graveyard live living ud undead dead main side service entrance raid dungeon instance heroic hc mythic 10 25 40  10man 25man 40man man gate gates plus m'.split(' '));
const DIGIT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const SHIP = [[500, 1470], [4727, 9862], [-2636, 8699]];
const VERB = { walk: 'Ride', fly: 'Fly', taxi: 'Flight path', boat: 'Boat', zeppelin: 'Zeppelin', airship: 'Airship', portal: 'Portal', tele: 'Teleport', passage: 'Passage', tram: 'Tram', lift: 'Lift' };
const clean = s => s.replace(/^(\w)/, c => c.toUpperCase()).replace(/ dock$| zeppelin tower$/, '');
const mins = s => s < 55 ? Math.max(5, Math.round(s / 5) * 5) + ' sec' : Math.round(s / 60) + ' min';
const bare = s => s.replace(/^The | City$/g, '');
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^the /, '');
function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = p[0]; p[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return p[b.length];
}
// How many letters a typo may cost, by word length. Short, so one place never turns into another
const room = w => w.length < 4 ? 0 : w.length < 6 ? 1 : w.length < 11 ? 2 : 3;
// Letters wrong between what was typed (n) and a name (t), word by word; Infinity when it is not the same name
// two neighbouring letters swapped, "bya" for "bay", are one slip
const swapped = (w, q) => { if (w.length !== q.length || w.length < 3) return false; let i = 0; while (i < w.length && w[i] === q[i]) i++; return w[i] === q[i + 1] && w[i + 1] === q[i] && w.slice(i + 2) === q.slice(i + 2); };
function typo(n, t) {
  const a = n.split(' '), b = t.split(' ');
  if (a.length === 1 || b.length === 1) { const x = a.join(''), y = b.join(''), e = x !== y && swapped(x, y) ? 1 : lev(x, y); if (e <= room(x)) return e; }
  let sum = 0; const left = b.slice();
  for (const w of a) {
    let best = Infinity, at = -1;
    left.forEach((q, i) => { if (q !== w && swapped(w, q)) { if (1 < best) { best = 1; at = i; } return; } const e = q === w ? 0 : w.length > 2 && q.startsWith(w) ? .2 : Math.min(lev(w, q), w.length > 5 ? lev(w, q.slice(0, w.length)) + .5 : Infinity); if (e <= room(w) + (e % 1 ? .5 : 0) && e < best) { best = e; at = i; } });
    if (at < 0) return Infinity; sum += best; left.splice(at, 1);
  }
  return sum <= 3.5 ? sum + left.length * .1 : Infinity;
}
const REG = { 2222: [['oribos', -1834, 1400], ['maw', 4400, 6600], ['rev', -3391, 5462], ['mal', 2579, -2517], ['ard', -6608, 682], ['bas', -4000, -4600]], 1669: [['kro', 700, 1500], ['ere', 4900, 9900], ['ant', -2635, 8698]] };

// Lands with real ground and a real map, by version: ground/<id>.bin and maps/<id>/. The id is the game's map number, except:
// 100, 101 = the old continents as Mists has them, 200, 201 = as Retail has them; 531 Quel'Thalas, 532 Azuremyst Isles, 533 Vashj'ir's sea floor.
const LANDS = { forever: [0, 1, 2991], era: [0, 1], tbc: [0, 1, 530, 531, 532], wrath: [0, 1, 530, 531, 532, 571], mop: [100, 101, 530, 531, 532, 533, 571, 646, 732, 870],
  retail: [200, 201, 530, 531, 532, 533, 571, 646, 732, 870, 1116, 1220, 1464, 1642, 1643, 1669, 1718, 2127, 2222, 2374, 2444, 2454, 2548, 2552, 2601, 2694, 2706, 2735, 2736, 2738, 2771, 2916, 3047, 3075] };
const landOf = (v, m, x, y) => {
  if (m === 530) return x > 4600 && y < -4500 ? 531 : y < -9000 ? 532 : 530;
  if (m > 1 || v !== 'mop' && v !== 'retail') return m;
  return m === 0 && y > 2800 && x < -2500 ? 533 : m + (v === 'mop' ? 100 : 200);
};
class World {
  constructor(v, d) {
    const { land, ...rest } = d; Object.assign(this, rest); this.grids = land || {}; this.v = v; this.classic = !!VERSIONS[v].classic;
    // quest-only flights, such as "Nagrand - PvP - Attack Run", are no use to a traveller
    const quest = p => (v === 'tbc' || v === 'wrath') && p[0].includes(' - '); this.quest = quest; this.taxi = d.taxi.filter(t => !quest(d.pts[t[0]]) && !quest(d.pts[t[1]]));
    this.places = [];
    for (let i = d.nT; i < d.pts.length; i++) { const p = d.pts[i]; if (quest(p)) continue; this.places.push({ name: p[0], k: p[1], m: p[2], x: p[3], y: p[4], z: p[6] < 0 && p[1] !== 'z' ? this.zoneAt(p[2], p[3], p[4]) : p[6], n: norm(p[0]), ...p[7] }); } // p[7]: in, h and foot, see tools/fix-places.js
    // map notes about vendors: "Halfhill Cooking" is just Halfhill, and quartermasters stand in towns that are listed anyway
    const job = v === 'mop' || v === 'retail' ? / (Alchemy|Archaeology|Blacksmith|Cooking|Enchanting|Engineering|Fishing|Herbalism|Inscription|Jewelcrafting|Leatherworking|Mining|Skinning|Tailoring|Flight Trainer|\S+ Quartermaster)$/ : / (Archaeology|Blacksmith|Cooking|Fishing|Mining|Tailoring|Flight Trainer|\S+ Quartermaster)$/, known = new Set(this.places.map(p => p.name));
    this.places = this.places.filter(p => { if (p.name.startsWith('Steward of the Day')) return false; if (p.k !== 't' || !job.test(p.name)) return true; if (/Quartermaster$/.test(p.name)) return false; const n = p.name.replace(job, ''); if (known.has(n)) return false; known.add(n); p.name = n; p.n = norm(n); return true; });
    this.region_ = d.pts.slice(0, d.nT).map(p => this.region(p[2], p[3], p[4]));
    this.byRegion = {}; this.region_.forEach((r, i) => (this.byRegion[r] ||= []).push(i));
    this.byMap = {}; for (let i = 0; i < d.nT; i++) (this.byMap[d.pts[i][2]] ||= []).push(i);
  }
  region(m, x, y) {
    if (m === 530) return x > 11000 && y < -5000 ? '530q' : y < -9000 ? '530a' : x > 5000 && y < -4000 ? '530s' : '530o';
    if (REG[m]) return m + REG[m].reduce((b, r) => { const e = Math.hypot(r[1] - x, r[2] - y); return e < b[1] ? [r[0], e] : b; }, ['', 1e9])[0];
    return String(m);
  }
  land(m, x, y) {
    const q = this.grids[m]; if (!q) return '0';
    const c = Math.floor((x - q[0]) / q[2]), r = Math.floor((y - q[1]) / q[2]);
    return c < 0 || r < 0 || c >= q[3] || r >= q[4] ? '0' : q[5][c * q[4] + r] || '0';
  }
  // Dalaran floats: nothing walks between it and the forest below
  sky(m, x, y) { return m === 571 && Math.hypot(x - 5807, y - 588) < 430; }
  // lands where walking follows measured links (this.graphs, from tools/measure.js) instead of straight lines
  graphed(m, x, y) { return m < 2 && this.classic || !!this.graphs?.includes(this.landOf(m, x, y)) && !this.sky(m, x, y); }
  landOf(m, x, y) { return landOf(this.v, m, x, y); }
  groundAt(m, x, y) { return this.ground?.[this.landOf(m, x, y)]; }
  // which drawing a place belongs on
  sheet(m, x, y) { return this.region(m, x, y) + (this.landOf(m, x, y) === 533 ? 'v' : ''); }
  // the ground files a route between S and G could need to start with; the rest are only needed for the steps it ends up using
  needs(S, G, o) {
    const p = [S, G, o.hearth].filter(Boolean).map(q => [q.m, q.x, q.y]); if (o.cls === 'mage') for (const c of MAGE[this.v][o.side].split(' ')) p.push(CITY[c].slice(1));
    return this.lands(p);
  }
  lands(p) { return [...new Set(p.map(q => this.landOf(...q)))].filter(f => LANDS[this.v].includes(f)); }
  // Argus: the Vindicaar hangs above the ground; only its console and the beacons join the two
  aboard(m, x, y) { return m === 1669 && SHIP.some(s => Math.hypot(s[0] - x, s[1] - y) < 200); }
  // Undercity's streets lie below the ruins: only the lifts and the sewers join the two. Also in tools/terrain/sewers.py
  under(m, x, y) { return m === 0 && (x > 1380 && x < 1765 && y > -60 && y < 435 || x >= 1765 && x < 1800 && y > 20 && y < 110); }
  sameLand(a, b) { if (a[0] !== b[0] || this.aboard(...a) !== this.aboard(...b) || this.under(...a) !== this.under(...b)) return false; const p = this.land(...a), q = this.land(...b); return p === '0' || q === '0' || p === q; }
  // o: level and tome (the account-wide tome is known); without a level, anyone who can fly there at all
  canFly(m, x, y, o = {}) {
    const w = WINGS[this.v]?.[m]; if (w && o.level != null && o.level < w[o.tome ? 1 : 0]) return false;
    if (this.v === 'era' || this.v === 'forever') return false;
    const r = this.region(m, x, y);
    if (m === 530) return r === '530o';
    if (this.v === 'tbc') return false; if (this.v === 'wrath') return m === 571;
    return ![1064, 1669, 2706, 2916].includes(m) && r !== '2222maw' && r !== '2222oribos';
  }
  // when flying starts on world map m, if this character is below that level
  wings(m, o) { const w = WINGS[this.v]?.[m]; return w && o.level < w[o.tome ? 1 : 0] ? `Flying in ${w[2]} starts at level ${w[0]}${w[1] < w[0] ? `, or ${w[1]} with the account-wide tome` : ''}` : ''; }
  // for a trip with no route: is flying what's missing? { own: has a flying mount already, when: the level it starts at }
  needsWings(a, b, o) {
    if (this.v === 'era' || this.v === 'forever') return null;
    const own = !!MOUNTS[o.mount]?.[2], x = { side: o.side, level: VERSIONS[this.v].max, mount: this.v === 'retail' ? 'sky' : 'f280', pref: 'fast', avoid: o.avoid }, r = this.route(a, b, x) || this.route(a, b, { ...x, brave: true });
    const air = r?.steps.filter(s => s.k === 'fly') || [], when = air.map(s => this.wings(s.to.m, o)).find(Boolean) || '';
    return air.length && (!own || when) ? { own, when } : null;
  }
  // why a flying mount stays on the ground on this route
  grounded(r, o) {
    if (!MOUNTS[o.mount]?.[2]) return ''; for (const s of r?.steps || []) { const w = s.k === 'walk' && s.y > 150 && this.wings(s.to.m, o); if (w) return `${w}, so this route rides there.`; }
    return '';
  }
  zoneName(m, x, y, z) { if (z >= 0 && this.zones[z]) return this.zones[z][0]; return this.maps[m]; }
  zoneAt(m, x, y) { let b = -1, s = 9; this.zones.forEach((z, i) => { if (z[1] !== m || x < z[2] || x > z[4] || y < z[3] || y > z[5]) return; const e = Math.max(Math.abs(x - (z[2] + z[4]) / 2) / (z[4] - z[2]), Math.abs(y - (z[3] + z[5]) / 2) / (z[5] - z[3])); if (e < s) { s = e; b = i; } }); return b; }
  coords(m, x, y, z) { const q = this.zones[z]; if (!q || q[1] !== m) return ''; const a = (q[5] - y) / (q[5] - q[3]) * 100, b = (q[4] - x) / (q[4] - q[2]) * 100; return a < 0 || b < 0 || a > 100 || b > 100 ? '' : a.toFixed(0) + ', ' + b.toFixed(0); }
  continent(p) {
    const m = p.m;
    if (this.v === 'retail' && m === 0 && (p.x > 4600 || this.zones[p.z]?.[0] === "Zul'Aman")) return "Quel'Thalas (Midnight)";
    if (m === 530) { const r = this.region(m, p.x, p.y); if (r !== '530o') return r === '530a' ? 'Azuremyst Isles' : "Quel'Thalas" + (this.v === 'retail' ? ' (old)' : ''); }
    if (this.landOf(m, p.x, p.y) === 533) return "Vashj'ir";
    return this.maps[m];
  }
  where(p) { const z = this.zones[p.z], c = this.continent(p); return z && z[0] !== p.name && z[0] !== c ? z[0] + ', ' + c : c; }
  // the place a nickname stands for, or undefined
  aliases(n) { const key = norm(n).replace(/ /g, ''), own = ALIAS_IN[this.v] || {}; return [Object.hasOwn(own, key) ? own[key] : Object.hasOwn(ALIAS, key) ? ALIAS[key] : []].flat().map(norm); }
  alias(n) { const l = this.aliases(n), has = (a, f) => this.places.some(p => f(p.n, a)); return l.find(a => has(a, (t, a) => t === a)) || l.find(a => has(a, (t, a) => t.startsWith(a))) || l.find(a => has(a, (t, a) => (' ' + t + ' ').includes(' ' + a + ' '))); }
  // the player named this place outright, so near misses are only noise
  exact(q, p) { const n = norm(q), a = this.alias(q); if (a && n !== p.n && this.aliases(q).filter(x => this.places.some(y => y.n === x)).length > 1) return false; return n === p.n || !!a && (p.n === a || p.n.startsWith(a)); }
  // words that find this very place again: names can repeat, as Dalaran does
  ref(p) {
    if (!p || p.k === 'x') return p?.name; const same = q => q && (q === p || q.name === p.name && q.m === p.m && Math.hypot(q.x - p.x, q.y - p.y) < 60), z = this.zones[p.z]?.[0];
    for (const t of [p.name, z && `${p.name} ${z}`, `${p.name} ${this.continent(p)}`]) if (t && same(this.search(t)[0])) return t;
    const at = z && this.coords(p.m, p.x, p.y, p.z); return at ? `${z} ${at}` : p.name;
  }
  // a dungeon with several doors, named without saying which: all of them, else null
  entrances(p) { return p?.doors ? p.doors.map(n => this.places.find(q => q.k === 'd' && q.name === n)).filter(Boolean) : null; }
  // wing names in q that the place found doesn't have a door of its own for
  wingless(q, p) { return p.k !== 'd' || this.aliases(q).length ? [] : norm(q).split(' ').filter(w => WING.has(w) && !(' ' + p.n + ' ').includes(' ' + w + ' ')); }
  note(p) { const t = 'dct'.includes(p?.k || '-') && Object.hasOwn(NOTE[this.v], p.name) && NOTE[this.v][p.name]; return t ? `${p.name} ${t}` : ''; }
  // why there is no route, where the reason is known
  why(a, b, side) {
    if (this.v === 'retail' && side === 'h') for (const p of [b, a]) if (p?.m === 530 && this.region(530, p.x, p.y) === '530a') return 'I know of no way for Horde players to get to or from the Azuremyst Isles.';
    for (const p of [b, a]) { const own = { 2735: 'a', 2736: 'h' }[p?.m]; if (own && own !== side) return `${this.maps[p.m]} is ${own === 'a' ? 'an Alliance' : 'a Horde'} housing area, so ${side === 'a' ? 'Alliance' : 'Horde'} players can't travel there.`; }
    return '';
  }
  search(q, lim = 8, again) {
    q = q.trim(); if (!q) return [];
    const cm = q.match(/^(.+?)[\s,(]+(\d{1,2}(?:\.\d+)?)[\s,/]+(\d{1,2}(?:\.\d+)?)\)?$/);
    if (cm) {
      const zs = this.search(cm[1], 12).filter(p => p.k === 'z' || p.k === 'c').slice(0, 3);
      const r = zs.map(p => { const z = this.zones.findIndex(q => q[0] === p.name && q[1] === p.m && Math.abs((q[2] + q[4]) / 2 - p.x) < 4000); if (z < 0) return null; const Z = this.zones[z]; return { name: `${p.name} ${cm[2]}, ${cm[3]}`, k: 'x', m: p.m, z, y: Z[5] - cm[2] / 100 * (Z[5] - Z[3]), x: Z[4] - cm[3] / 100 * (Z[4] - Z[2]), n: '' }; }).filter(Boolean);
      if (r.length) return r;
    }
    const n = norm(q); if (!n) return [];
    const an = this.alias(n), more = this.aliases(n), KB = { c: 9, z: 5, d: 4, t: 3 }, out = [];
    for (const p of this.places) {
      let s = 0; const t = p.n;
      if (an && (t === an || t.startsWith(an) || (' ' + t + ' ').includes(' ' + an + ' '))) s = 120;
      else if (more.includes(t)) s = 115; // the nickname's other meaning
      else if (t === n) s = 110;
      else if (t.startsWith(n)) s = 80 - (t.length - n.length) * .3;
      else if (n.length > 1 && (' ' + t).includes(' ' + n)) s = 62 - (t.length - n.length) * .3;
      else if (n.startsWith(t + ' ') && n.slice(t.length + 1).split(' ').every(a => (' ' + norm(this.where(p))).includes(' ' + a))) s = 61; // "dalaran broken isles"
      else if (n.replace(/ /g, '').length > 3 && t.replace(/ /g, '').includes(n.replace(/ /g, ''))) s = 46;
      else if (n.length > 3) {
        const e = typo(n, t);
        if (e < 9) s = 40 - e * 5;
        else { const w = n.split(' '), z = norm(this.where(p)); if (w.length > 1 && w.every(a => (' ' + t + ' ' + z).includes(' ' + a))) s = 38; }
      }
      if (s) out.push([s + KB[p.k] + (this.v === 'retail' && p.m === 0 && p.x > 4600 ? 2 : 0), p]);
    }
    if (!out.length && !again) { // "sm cath", "naxx 25", "valley of 4 winds"
      const cut = n.replace(/([a-z])(10|20|25|40)(?= |$)/g, '$1 $2'); if (cut !== n) return this.search(cut, lim); // "icc25"
      const w = n.split(' '), base = w.filter(x => !EXTRA.has(x)); let l = [];
      if (base.length && base.length < w.length) l = this.search(base.join(' '), lim, true).filter(p => p.k === 'd');
      return l.length || !/(^| )\d( |$)/.test(n) ? l : this.search(w.map(x => /^\d$/.test(x) ? DIGIT[x] : x).join(' '), lim, true);
    }
    if (/^\S+ \S/.test(n)) for (const o of out) if (norm(this.where(o[1])).includes(n.split(' ').pop())) o[0] += 2;
    return out.sort((a, b) => b[0] - a[0] || a[1].name.length - b[1].name.length).slice(0, lim).map(o => o[1]);
  }
  // names that look a little like q, to ask about when nothing matches
  suggest(q) {
    const n = norm(q), big = n.split(' ').filter(w => w.length > 4); if (n.length < 4) return [];
    return this.places.map(p => [lev(n, p.n) / Math.max(n.length, p.n.length) - (big.some(w => (' ' + p.n + ' ').includes(' ' + w + ' ')) ? .25 : 0), p]).filter(x => x[0] < .42).sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => x[1]);
  }
  // the side a town belongs to, going by its flight masters
  townOf(p) { if (p.f === undefined) { const l = this.pts.filter((q, i) => i < this.nT && q[2] === p.m && (q[1] === 'f' || q[1] === 'w') && q[0] === p.name && Math.hypot(q[3] - p.x, q[4] - p.y) < 400 && q[5]); p.f = l.length && l.every(q => q[5] === l[0][5]) ? l[0][5] : 'n'; } return p.f; }
  // towns whose guards attack this side: flight masters of the other side with none of ours beside them, home towns that have none, and capitals.
  // r: this close is worth a warning, R: walking paths start to bend away
  foes(side) {
    const c = (this.foe_ ||= {}); if (c[side]) return c[side]; const fm = this.pts.slice(0, this.nT).filter(p => p[1] === 'f' && !this.quest(p)), own = fm.filter(p => p[5] === side || p[5] === 'n'), l = c[side] = [], who = side === 'a' ? 'Horde' : 'Alliance';
    const add = (name, m, x, y, r) => { if (/Garrison|Lunarfall|Thunder Bluff/.test(name) || this.sky(m, x, y) || this.aboard(m, x, y) || own.some(p => p[2] === m && Math.hypot(p[3] - x, p[4] - y) < 400)) return; l.push({ name: name.replace(/ \((Alliance|Horde)\)/, ''), who, m, x, y, r, R: r === 100 ? 220 : 420, land: this.landOf(m, x, y) }); };
    for (const p of fm) if (p[5] !== side && p[5] !== 'n' && !this.hostile({ k: 'c', name: p[0], m: p[2] }, side)) add(p[0], p[2], p[3], p[4], 100);
    for (const p of this.places) if (this.hostile(p, side)) add(p.name, p.m, p.x, p.y, 300); else if (p.k === 't' && (HOMES[side === 'a' ? 'h' : 'a'].includes(p.name) || p.m < 2 && HELD.some(q => q[0] === p.name && q[1] !== side && (!q[2] || q[2].includes(this.v)))) && !l.some(q => q.name === p.name)) add(p.name, p.m, p.x, p.y, 100);
    return l;
  }
  // (the Plaguelands' towers have a flight master but no guards)
  // ground our own or neutral guards hold: round a flight master, or in or just outside a city that isn't the other side's
  homeOn(land, side) {
    const c = (this.homeL ||= {}), k = land + side; if (c[k]) return c[k];
    const fm = this.pts.slice(0, this.nT).filter(p => p[1] === 'f' && !this.quest(p) && (p[5] === side || p[5] === 'n' && !/ Tower$|^Acherus/.test(p[0])) && this.landOf(p[2], p[3], p[4]) === land), cs = this.places.filter(p => p.k === 'c' && !this.hostile(p, side)), city = new Set(cs.map(p => p.name)), out = cs.filter(p => this.landOf(p.m, p.x, p.y) === land);
    return c[k] = q => !!q.a && city.has(q.a[1]) || fm.some(p => Math.hypot(p[3] - q.x, p[4] - q.y) < 250) || out.some(p => Math.hypot(p.x - q.x, p.y - q.y) < 500);
  }
  foesOn(land, side) { const c = (this.foeL ||= {}); return c[land + side] ||= this.foes(side).filter(f => f.land === land); }
  nameOf(i, city, side) {
    const p = this.pts[i]; if (this.aboard(p[2], p[3], p[4])) return 'the Vindicaar'; if (!city && p[1] === 'f') return p[0]; if (p[1] === 'l' && /^Undercity sewer|^Ruins of Lordaeron$/.test(p[0])) return p[0];
    let b = null, d = 900; for (const q of this.places) if (q.m === p[2] && (q.k === 'c' || (!city && q.k === 't' && p[1] !== 'l'))) { const e = Math.hypot(q.x - p[3], q.y - p[4]); if (e < d && !(e > 250 && side && !'n'.includes(this.townOf(q)) && this.townOf(q) !== side)) { d = e; b = q; } }
    return b ? b.name : this.zoneName(p[2], p[3], p[4], p[6]);
  }
  label(o, city) { return o.goal || (o.i < this.nT ? this.nameOf(o.i, city, o.side) : o.name); }
  base(side, brave) {
    const key = 'g' + side + (brave ? 'b' : ''), c = this[key]; if (c) return c;
    const n = this.nT, g = { taxi: Array.from({ length: n }, () => []), link: Array.from({ length: n }, () => []), walk: Array.from({ length: n }, () => []) }, ok = f => f === 'n' || f === side;
    for (const [a, b, l] of this.taxi) if (ok(this.pts[a][5]) && ok(this.pts[b][5])) g.taxi[a].push([b, l]);
    this.links.forEach((l, i) => { if (ok(l[3]) || (brave && (l[2] !== 'portal' || /Rut'theran/.test(this.pts[l[0]][0] + l[6])))) g.link[l[0]].push([l[1], i]); });
    for (const [a, b, y, da, dh] of this.walk || []) { let d = side === 'a' ? da : dh; if (d < 0) { if (!brave) continue; d = 63; } g.walk[a].push([b, y, d]); g.walk[b].push([a, y, d]); }
    // docks, portals and orphans on the old continents join their nearest neighbours
    if (this.classic && !this.measured) for (let i = 0; i < n; i++) if (this.pts[i][2] < 2 && (this.pts[i][1] === 'l' || !g.walk[i].length)) for (const [j, y] of this.near(this.pts[i], 6, 2200)) if (j !== i) { g.walk[i].push([j, y, 0]); g.walk[j].push([i, y, 0]); }
    return this[key] = g;
  }
  // how risky the stored roads along this path are, at each level band: both ends of the road lie by the path, or one end and most of the way between them
  // returns [those with both ends by the path, those matched only by the way between]
  roads(path, m, side) {
    const by = new Set(), run = path.run.filter((q, i) => i % 6 === 0 || i === path.run.length - 1), close = (x, y) => run.some(q => Math.hypot(q.x - x, q.y - y) < 350); let sure = 0, maybe = 0; const top = (out, d) => { for (const k of [1, 4, 16]) out += Math.max(0, (Math.floor(d / k) % 4) - (Math.floor(out / k) % 4)) * k; return out; };
    for (const j of this.byMap[m] || []) { const p = this.pts[j]; if (j < this.nT && close(p[3], p[4])) by.add(j); }
    const along = (a, b) => { const A = this.pts[a], B = this.pts[b]; let n = 0; for (const t of [.17, .33, .5, .67, .83]) if (close(A[3] + (B[3] - A[3]) * t, A[4] + (B[4] - A[4]) * t)) n++; return n >= 4; };
    for (const [a, b, , da, dh] of this.walk || []) { const d = side === 'a' ? da : dh; if (d <= 0) continue; if (by.has(a) && by.has(b)) sure = top(sure, d); else if ((by.has(a) || by.has(b)) && along(a, b)) maybe = top(maybe, d); }
    return [sure, top(sure, maybe)];
  }
  // [true walking distance where the ground is loaded (this.ground: map id -> Ground), else the estimate; whether it passes an enemy town; the risk of its roads]
  walked(a, b, est, side, level) {
    const f = this.landOf(a[2], a[3], a[4]), g = this.ground?.[f]; if (!g?.yards || f !== this.landOf(b[2], b[3], b[4])) return [est, 0, 0]; const k = `${side},${a[2]},${a[3]},${a[4]},${b[3]},${b[4]}`, M = this.memo ||= new Map();
    if (!M.has(k)) { const y = g.yards([a[3], a[4]], [b[3], b[4]], this.foesOn(f, side)); M.set(k, [y, y == null ? 0 : g.hits, y == null || !this.classic ? [0, 0] : this.roads(g.last, a[2], side), y == null || !this.classic ? 0 : g.peak(g.last, this.homeOn(f, side))]); }
    // a road matched only by the way between its ends counts when the path itself enters areas above this level, or the hard ones near the cap
    const [y, hit, d, peak] = M.get(k); return [y ?? (est != null && g.apart?.([a[3], a[4]], [b[3], b[4]]) ? null : est), hit, d[peak >= Math.min(level + 4, 50) ? 1 : 0]];
  }
  near(p, k, max) {
    const a = [p[2], p[3], p[4]], l = [], f = this.landOf(...a);
    for (const j of this.byMap[p[2]] || []) { const q = this.pts[j], d = Math.hypot(q[3] - p[3], q[4] - p[4]); if (d <= max && f === this.landOf(q[2], q[3], q[4]) && this.sameLand(a, [q[2], q[3], q[4]])) l.push([j, d * 1.35]); }
    return l.sort((x, y) => x[1] - y[1]).slice(0, k);
  }
  // o: side, level, mount, cls, hearth (place), dala, pref, avoid:Set, noTele, noShip, noTaxi
  route(S, G, o) {
    // some dungeons are entered elsewhere by the Horde, or on foot
    const M = MOUNTS[o.mount] || MOUNTS.foot, spot = p => { if (p.h && o.side === 'h') p = { ...p, x: p.h[0], y: p.h[1] }; if (p.foot && !(M[2] && this.canFly(p.m, p.x, p.y, o))) p = { ...p, x: p.foot[0], y: p.foot[1], in: [p.x, p.y] }; return p; }; S = spot(S); G = spot(G);
    if (G.air && !(M[2] && this.canFly(G.m, G.x, G.y, o))) return null; // its door is in the air
    const n = this.nT, side = o.side, g = this.base(side, o.brave), avoid = new Set(o.avoid);
    for (const id of [...avoid]) { const l = id[0] === 'l' && this.links[id.slice(1)], p = l && this.pts[l[0]]; if (p && this.aboard(p[2], p[3], p[4])) this.links.forEach((q, i) => { const s = this.pts[q[0]]; if (q[1] === l[1] && this.aboard(s[2], s[3], s[4])) avoid.add('l' + i); }); } // the Vindicaar's console is the same one wherever the ship is
    const pts = this.pts, band = o.level <= 20 ? 16 : o.level <= 40 ? 4 : 1, DF = [1, 1.15, 1.6, 4], hop = o.pref === 'simple' ? 150 : 0;
    const extra = [[S.name, 's', S.m, S.x, S.y, 'n', S.z], [G.name, 'g', G.m, G.x, G.y, 'n', G.z]], tele = [];
    const addTele = (p, label, t, id) => { if (id && (avoid.has('t' + id) || id !== 'dala' && !canTele(this.v, id, o.level))) return; extra.push([p[0], 'x', p[1], p[2], p[3], 'n', this.zoneAt(p[1], p[2], p[3])]); tele.push([n + extra.length - 1, label, t, id]); };
    if (!o.noTele) {
      if (o.hearth) addTele([o.hearth.name, o.hearth.m, o.hearth.x, o.hearth.y], o.cls === 'shaman' && o.level >= 34 ? 'Hearthstone or Astral Recall' : 'Hearthstone', 18);
      if (o.dala && this.v === 'retail') addTele(CITY.db, 'Dalaran Hearthstone', 18, 'dala');
      if (o.cls === 'mage') for (const c of MAGE[this.v][side].split(' ')) addTele(CITY[c], 'Mage teleport', 18, c);
      if (o.cls === 'druid') addTele(['Moonglade', 1, 7794, -2404], 'Teleport: Moonglade', 18, 'moon');
      if (o.cls === 'dk' && !['forever', 'era', 'tbc'].includes(this.v)) addTele(['Ebon Hold', 0, 2352, -5665], 'Death Gate', 18, 'dk');
    }
    const N = n + extra.length, P = i => i < n ? pts[i] : extra[i - n];
    const reg = i => i < n ? this.region_[i] : this.region(P(i)[2], P(i)[3], P(i)[4]);
    const graphed = p => this.graphed(p[2], p[3], p[4]), sky = p => this.sky(p[2], p[3], p[4]);
    const ground = M[1], free = [];
    for (let i = n; i < N; i++) free.push(i);
    const more = []; // longer links from the start and to the goal, measured only if they could beat the route found without them
    const xw = {}; // walking edges touching extra nodes on graphed continents
    const put = (a, b, y, hit, d = 0) => { (xw[a] ||= []).push([b, y, d, hit]); (xw[b] ||= []).push([a, y, d, hit]); };
    for (const i of free) if (graphed(P(i))) {
      let l = this.near(P(i), this.groundAt(...P(i).slice(2, 5)) ? 12 : 7, 1800); if (l.length < 3) l = this.near(P(i), 5, 5000).map(([j, y]) => [j, y * (y > 2400 ? 1.2 : 1)]); if (!l.length) l = this.near(P(i), 3, 1e5);
      // on the old continents a small gap in the ground map falls back to an estimate; a wide one, or any elsewhere, usually means a cliff or the void
      const join = (j, est) => { const [y, hit, d] = this.walked(P(i), P(j), (P(i)[2] > 1 || est > 550) && this.groundAt(...P(i).slice(2, 5)) ? null : est, side, o.level); if (y != null) put(i, j, y, hit, d); };
      for (const [j, y] of l) if (graphed(P(j))) join(j, y);
      if (i < n + 2 && this.groundAt(...P(i).slice(2, 5))) for (const [j, y] of this.near(P(i), 20, 3000)) if (graphed(P(j)) && !l.some(q => q[0] === j)) more.push([i, j, y / 1.35 / ground, () => join(j, y)]);
      // a spot the old map can't reach, such as a cave or a ledge: estimate from the nearest stop that it can
      if (this.classic && P(i)[2] < 2 && !xw[i]) { const G0 = this.groundAt(...P(i).slice(2, 5)), l = this.near(P(i), 12, 5000).filter(([j]) => graphed(P(j))); const q = l.find(([j]) => G0?.piece?.(P(j)[3], P(j)[4])?.[1] > 2000) || l[0]; if (q) put(i, ...q); }
      // a dungeon door inside a cliff, with no real path from anywhere: estimate from the nearest stop
      if (!this.classic && P(i)[2] < 2 && !xw[i] && (i === n ? S : i === n + 1 ? G : {}).k === 'd') for (const [j, y] of this.near(P(i), 1, 1700)) if (graphed(P(j))) put(i, j, y);
      // Argus is broken ground that the map can't follow everywhere, and a zone's pin is only its middle: estimate those too
      if (this.v === 'retail' && !xw[i] && (P(i)[2] === 1669 || (i === n ? S : i === n + 1 ? G : {}).k === 'z')) for (const [j, y] of this.near(P(i), 1, 1700)) if (graphed(P(j))) put(i, j, y);
      for (const j of free) if (j > i && P(j)[2] === P(i)[2] && graphed(P(j)) && this.landOf(...P(j).slice(2, 5)) === this.landOf(...P(i).slice(2, 5)) && this.sameLand(P(i).slice(2, 5), P(j).slice(2, 5))) { const d = Math.hypot(P(i)[3] - P(j)[3], P(i)[4] - P(j)[4]); if (d < 2200) join(j, d * (d < 1000 ? 1.3 : 1.7)); }
    }
    const zoneGoal = G.k === 'z', gz = G.z, inZone = i => { if (!zoneGoal || i >= n) return false; const p = pts[i]; if (p[6] !== gz || p[2] !== G.m || this.aboard(p[2], p[3], p[4])) return false; const zn = this.groundAt(p[2], p[3], p[4])?.zoneAt?.(p[3], p[4]); if (zn && zn !== this.zones[gz][0] && this.zones.some(q => q[0] === zn)) return false; if (p[1] === 'f') return true; const z = this.zones[gz]; return Math.abs(p[3] - (z[2] + z[4]) / 2) < (z[4] - z[2]) * .4 && Math.abs(p[4] - (z[3] + z[5]) / 2) < (z[5] - z[3]) * .4; };
    let cost, prev, via, done;
    // states: 0..N-1 on the ground, N..2N-1 in the air on a taxi
    for (let pass = 0; ; pass++) {
    cost = new Float64Array(2 * N).fill(Infinity); prev = new Int32Array(2 * N).fill(-1); via = new Array(2 * N); done = new Uint8Array(2 * N);
    cost[n] = 0;
    for (;;) {
      let u = -1, c = Infinity; for (let i = 0; i < 2 * N; i++) if (!done[i] && cost[i] < c) { c = cost[i]; u = i; }
      if (u < 0 || u === n + 1) break; done[u] = 1;
      const go = (v, w, e) => { if (!done[v] && c + w < cost[v]) { cost[v] = c + w; prev[v] = u; via[v] = e; } };
      if (u >= N) { const i = u - N; if (i < n) for (const [j, l] of g.taxi[i]) go(N + j, l / TAXI + (avoid.has('f' + j) && 1e5), { k: 'taxi', t: l / TAXI }); if (!avoid.has('f' + i)) go(i, 3, { k: 'land', t: 3 }); continue; }
      const p = P(u), a = [p[2], p[3], p[4]];
      const walkTo = (j, y, d, hit) => { if (G.air && j === n + 1) return; const r = Math.floor(d / band) % 4; go(j, y / ground * (o.pref === 'safe' ? DF[r] : 1) + (hit || 0) * GUARDS, { k: 'walk', t: y / ground, y, d: r }); };
      if (u === n) for (const [j, label, t, id] of tele) go(j, t + hop, { k: 'tele', t, label, id });
      if (inZone(u)) go(n + 1, 0, { k: 'in', t: 0 });
      if (u < n) {
        if (!o.noTaxi && g.taxi[u].length && !avoid.has('f' + u)) go(N + u, 9 + hop, { k: 'board', t: 9 });
        // nobody goes through Deepholm just to come out at the other end of Orgrimmar
        if (p[2] !== 646 || S.m === 646 || o.hearth?.m === 646) for (const [j, i] of g.link[u]) { const l = this.links[i]; if (avoid.has('l' + i) || (o.noShip && l[5]) || (o.noPortal && l[2] === 'portal')) continue; go(j, l[4] + l[5] + hop, { k: 'link', t: l[4] + l[5], i }); }
        for (const [j, y, d] of g.walk[u]) walkTo(j, y, d);
      }
      for (const [j, y, d, hit] of xw[u] || []) walkTo(j, y, d, hit);
      const onGraph = graphed(p), fly = M[2] && this.canFly(...a, o);
      if (!onGraph || fly) {
        const r = reg(u), F = fly ? M[2] : ground, f = fly ? 1.05 : 1.35, take = fly ? 4 : 0;
        const each = j => { if (j === u) return; const q = P(j), d = Math.hypot(q[3] - p[3], q[4] - p[4]), up = fly && (d > 150 || G.air && j === n + 1 || S.air && u === n); if (G.air && j === n + 1 && !up || this.aboard(...a) !== this.aboard(q[2], q[3], q[4]) || this.under(...a) !== this.under(q[2], q[3], q[4])) return; if (!fly && p[2] < 2 && !this.sameLand(a, q.slice(2, 5))) return; if (!up && (onGraph || graphed(q) || sky(p) !== sky(q))) return; const t = d * f / F + (up || d > 150 ? take : 0); go(j, t, { k: up ? 'fly' : 'walk', t, y: d * f, d: 0 }); };
        for (const j of this.byRegion[r] || []) each(j);
        for (const j of free) if (reg(j) === r) each(j);
      }
    }
    const T = cost[n + 1], use = pass ? [] : more.filter(([i, j, t]) => i === n ? t * 1.25 + 20 < Math.min(cost[j], T) : cost[j] + t * 1.25 + 20 < T); if (!use.length) break;
    for (const q of use) q[3]();
    }
    if (!isFinite(cost[n + 1]) || cost[n + 1] >= 1e5) return null;
    const chain = []; for (let u = n + 1; u !== n; u = prev[u]) chain.push([prev[u], u, via[u]]); chain.reverse();
    const pos = u => { const p = P(u % N); return { m: p[2], x: p[3], y: p[4], z: p[6], name: p[0], kind: p[1], i: u % N, side, ...(u === n + 1 && G.in ? { in: G.in } : {}) }; };
    const steps = []; let cur = null;
    for (const [a, b, e] of chain) {
      const A = pos(a), B = pos(b);
      if (e.k === 'in') continue;
      if (e.k === 'board') { cur = { k: 'taxi', from: A, to: A, t: e.t, path: [A], via: [] }; steps.push(cur); continue; }
      if (e.k === 'taxi') { if (cur.path.length > 1) cur.via.push(cur.to); cur.to = B; cur.path.push(B); cur.t += e.t; continue; }
      if (e.k === 'land') { cur.t += e.t; cur = null; continue; }
      const last = steps[steps.length - 1];
      if ((e.k === 'walk' || e.k === 'fly') && last && last.k === e.k) { last.via.push(last.to); last.to = B; last.path.push(B); last.t += e.t; last.y += e.y; last.d = Math.max(last.d, e.d); continue; }
      const s = { k: e.k, from: A, to: B, t: e.t, path: [A, B], via: [], y: e.y || 0, d: e.d || 0 };
      if (e.k === 'link') { const l = this.links[e.i]; Object.assign(s, { k: l[2], li: e.i, wait: l[5], bn: l[6], hint: l[7] }); }
      if (e.k === 'tele') { s.label = e.label; s.tid = e.id; }
      steps.push(s);
    }
    const end = steps[steps.length - 1]; if (zoneGoal && end && (end.k === 'walk' || end.k === 'fly') && end.to.kind !== 'g') end.to.goal = G.name; // anywhere in the zone will do
    const kept = steps.filter(s => !((s.k === 'walk' || s.k === 'fly') && s.y < 25));
    return { steps: kept, time: steps.reduce((t, s) => t + s.t, 0) };
  }
  hostile(p, side) { return !!(p && p.k === 'c' && (side === 'a' ? /Orgrimmar|Undercity|Thunder Bluff|Silvermoon|Two Moons|Dazar|Warspear/ : /Stormwind|Ironforge|Darnassus|Exodar|Seven Stars|Boralus|Stormshield|Bel'ameth/).test(p.name) && !(this.v === 'retail' && p.m === 0 && /Silvermoon/.test(p.name))); }
  // the furbolg tunnel that joins Felwood, Moonglade and Winterspring. From Cataclysm on (Mists, Retail) everyone starts Unfriendly, and they leave you alone
  timbermaw(s) { return this.classic && s.k === 'walk' && s.from.m === 1 && !!s.real?.run.some(q => Math.hypot(q.x - 7010, q.y + 2130) < 100); }
  furbolgs(s) { return this.timbermaw(s) ? 'Goes through Timbermaw Hold. The furbolgs in the tunnel attack you until you are Unfriendly with them, and new characters start out Hostile. You can fight your way through, run it with protective spells up, or raise your reputation first by killing Deadwood furbolgs in Felwood or Winterfall furbolgs in Winterspring.' : ''; }
  // why a step is dangerous, for the addon: [headline, reason, reason...] or null
  dangers(s, level) {
    const out = [], low = []; if (s.d >= 2 && level) {
      const by = {}, home = this.homeOn(this.landOf(s.from.m, s.from.x, s.from.y), s.from.side);
      s.real?.run.forEach((q, i, run) => { if (!i || !q.a || q.a[2] < level + 4 || home(q)) return; const e = by[q.a[0]] ||= [q.a[0], q.a[2], 0]; e[2] += q.d - run[i - 1].d; });
      low.push(...Object.values(by).filter(e => e[2] >= 40).sort((a, b) => b[1] - a[1]).slice(0, 3));
      if (low.length) out.push(`You are level ${level}, and this road crosses areas meant for higher levels: ${low.map(e => `${e[0]} (level ${e[1]})`).join(', ')}. Creatures there notice you from further away and hit much harder. Stay on the road, don't stop, and go around anything close to it.`);
    }
    const t = this.furbolgs(s), g = this.guards(s); if (t) out.push(t); if (g) out.push(g + ' Keep well away from the town, and ride past without stopping.');
    if (s.d >= 2 && level && !out.length) out.push('The road data we use marks this way as risky even at your level. Expect hostile creatures close to the road.');
    return out.length ? [s.d === 3 ? 'Very dangerous road' : s.d === 2 ? 'Risky road' : t ? 'Dangerous tunnel' : 'Enemy guards', ...out] : null;
  }
  guards(s) { return s.foes ? `Goes close to ${s.foes.map(f => f.name).join(' and ')}, ${s.foes.length > 1 ? 'enemy towns' : `${s.foes[0].who === 'Horde' ? 'a Horde' : 'an Alliance'} town`}. Guards there will attack you.` : ''; }
  describe(s, next, last, mount) {
    // [what to do, detail, id to pass in `avoid`, short name]
    const tz = s.to.z >= 0 ? s.to.z : this.zoneAt(s.to.m, s.to.x, s.to.y), to = this.label(s.to), at = this.coords(s.to.m, s.to.x, s.to.y, tz), zn = this.zoneName(s.to.m, s.to.x, s.to.y, tz), spot = at ? `${zn} ${at}` : zn, V = s.k === 'walk' ? (MOUNTS[mount][1] > 7 ? 'Ride' : 'Run') : VERB[s.k];
    if (s.k === 'taxi') return [`Take the flight path to ${to}`, `Flight master in ${this.label(s.from)}` + (s.via.length ? `. Passes ${s.via.map(v => this.label(v)).join(', ')}` : ''), 'f' + s.to.i, 'Flight: ' + to];
    if (s.k === 'walk' || s.k === 'fly') {
      const nx = next && { taxi: 'the flight master', boat: 'the dock', zeppelin: 'the zeppelin tower', airship: 'the airship', portal: 'the portal', passage: 'the passage', tram: 'the Deeprun Tram', lift: 'the lift' }[next.k], ship = nx && this.aboard(s.to.m, s.to.x, s.to.y);
      const via = [...new Set(s.via.filter(v => !s.real || s.real.pts.some((p, i, a) => { const q = a[i + 1] || p, X = q[0] - p[0], Y = q[1] - p[1], L = X * X + Y * Y, t = L ? Math.max(0, Math.min(1, ((v.x - p[0]) * X + (v.y - p[1]) * Y) / L)) : 0; return Math.hypot(v.x - p[0] - t * X, v.y - p[1] - t * Y) < 160; })).map(v => this.label(v)))].filter(n => ![to, this.label(s.from)].some(o => bare(o) === bare(n))).slice(0, 4);
      return [last && s.to.kind === 'g' ? `${V} to ${s.to.name}` : ship ? `${V} to the ${/Console/.test(next.hint) ? 'Navigation Console' : 'portal'} on the Vindicaar` : nx && /^Use the Lightforged Beacon at/.test(next.hint || '') ? `${V} to the Lightforged Beacon at ${this.pts[s.to.i][0]}` : nx && /sewer/.test(this.pts[s.to.i]?.[0]) ? `${V} to the ${this.pts[s.to.i][0]}` : nx ? `${V} to ${nx} ${s.to.kind === 'x' ? '' : 'in ' + this.nameOf(s.to.i, s.to.kind === 'l', s.to.side)}`.trim() : `${V} to ${to}`, (at ? `${spot} on the map` : spot) + (via.length ? `, by way of ${via.join(', ')}` : '') + (last && s.to.in ? `. That is the way in; the dungeon’s portal is about ${Math.max(10, Math.round(Math.hypot(s.to.in[0] - s.to.x, s.to.in[1] - s.to.y) / 10) * 10)} yards further inside` : ''), null];
    }
    if (s.k === 'tele') return [`Use ${s.label === 'Mage teleport' ? 'Teleport: ' + s.to.name : s.label}`, `Takes you to ${s.to.name}`, s.tid ? 't' + s.tid : null, s.label === 'Mage teleport' ? 'Teleport: ' + s.to.name : s.label];
    const dest = s.bn && !/dock|within|travel to|^enter|^exit|^leave|captain|tunnel to|traverse|teleport to|sanctum|earthshrine/i.test(s.bn) ? clean(s.bn) : this.nameOf(s.to.i, true, s.to.side);
    const hint = s.hint && !/\[/.test(s.hint) ? s.hint.replace(/^Traverse/, 'Go through') : s.wait ? `Runs from ${clean(this.pts[s.from.i][0])}` : '';
    return [s.k === 'portal' || s.k === 'passage' ? `${VERB[s.k]} to ${dest}` : `Take the ${VERB[s.k].toLowerCase()} to ${dest}`, hint, s.k === 'lift' ? null : 'l' + s.li, `${VERB[s.k]}: ${dest}`];
  }
  // ids from describe() that exist here; anything else is a typing mistake
  known(id) { const n = +id.slice(1); return id[0] === 'f' ? this.pts[n]?.[1] === 'f' && n < this.nT : id[0] === 'l' ? !!this.links[n] : ['dala', 'moon', 'dk', ...'ah'.split('').flatMap(s => MAGE[this.v][s].split(' '))].includes(id.slice(1)); }
  plan(S, G, o) {
    // the Vindicaar can be docked over three zones, and is boarded from Dalaran at a fourth spot: aim for whichever is quickest
    if (G.ship) return [[390, 1417], ...SHIP].map(([x, y]) => this.plan(S, { ...G, x, y, z: this.zoneAt(G.m, x, y), ship: 0 }, o)).filter(r => r.length).sort((a, b) => a[0].time - b[0].time)[0] || [];
    let best = this.route(S, G, o); if (!best && !o.brave) { o = { ...o, brave: true }; best = this.route(S, G, o); if (best) best.brave = true; } if (!best) return [];
    // down from the Vindicaar and straight back up again is never another way
    const loop = r => { const i = r.steps.findIndex(s => s.k === 'portal' && this.aboard(s.from.m, s.from.x, s.from.y) && s.to.m === 1669); return i >= 0 && r.steps.slice(i + 1).some(s => this.aboard(s.to.m, s.to.x, s.to.y)); };
    const sig = r => r.steps.map(s => s.k + (s.k === 'walk' || s.k === 'fly' ? '' : s.to.i)).join('|'), res = [best], seen = new Set([sig(best)]);
    const trail = r => r.steps.map(s => s.k + s.path.map(p => p.i)).join('|'); // tells two walks apart by the places they pass
    const tryIt = (x, label) => { const r = this.route(S, G, { ...o, ...x }); if (r && !loop(r) && (!seen.has(sig(r)) || o.pref === 'safe' && x.pref === 'fast' && trail(r) !== trail(best)) && r.time < Math.max(best.time * 2.6, best.time + 300)) { seen.add(sig(r)); r.label = label; res.push(r); } };
    if (best.steps.some(s => s.k === 'tele')) tryIt({ noTele: true }, 'No teleports');
    if (best.steps.some(s => s.wait)) tryIt({ noShip: true }, 'No boats or zeppelins');
    const major = best.steps.filter(s => s.k !== 'walk' && s.k !== 'fly' && s.k !== 'tele').sort((a, b) => b.t - a.t)[0];
    if (major) { const av = new Set(o.avoid); av.add(major.k === 'taxi' ? 'f' + major.to.i : 'l' + major.li); tryIt({ avoid: av }, 'Different way'); }
    if (o.pref !== 'simple') tryIt({ pref: 'simple' }, 'Fewer changes');
    if (this.classic) o.pref === 'safe' ? tryIt({ pref: 'fast' }, 'Fastest') : tryIt({ pref: 'safe' }, 'Safer roads');
    const [f, ...rest] = res; return [f, ...rest.sort((a, b) => a.time - b.time).slice(0, 3)];
  }
}
root.Planner = { LANDS, landOf, VERSIONS, MOUNTS, mountsFor, defaultMount, mins, World, norm, lev };
if (typeof module !== 'undefined') module.exports = root.Planner;
})(typeof window !== 'undefined' ? window : globalThis);
