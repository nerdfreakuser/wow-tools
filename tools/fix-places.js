// node tools/fix-places.js : last data step, after build.js and measure.js. Safe to run again.
// 1. Gives every place the zone the ground itself says it is in; zone boxes overlap, so the nearest box is often a neighbour.
// 2. Corrects dungeons and raids: the build reads Retail's list, which has modern names and leaves out places that moved.
const fs=require('fs'),z=require('zlib'),Ground=require('../paths.js'),P=require('../engine.js');
const file=v=>`${__dirname}/../data/${v}.json`,F={},ground=f=>{const p=`${__dirname}/../ground/${f}.bin`;return F[f]??=fs.existsSync(p)?new Ground(z.gunzipSync(fs.readFileSync(p))):null};
const OLD=['forever','era','tbc','wrath'],EARLY=['forever','era','tbc'],ALL=Object.keys(P.VERSIONS);
// What players call the zone of a door, where the ground under it belongs to the zone next door
const DOOR={'Uldaman back entrance':'Badlands','City of Dalaran':'Alterac Mountains','Blackfathom Deeps':'Ashenvale','Uldaman':'Badlands','The Rookery':'Dornogal','Ruins of Lordaeron':'Undercity','The Hall of Thanes':'Ironforge','Gate of the Setting Sun':'Vale of Eternal Blossoms','Operation: Mechagon':'Mechagon Island',"Ruins of Ahn'Qiraj":'Silithus',"Ahn'Qiraj Temple":'Silithus',"Temple of Ahn'Qiraj":'Silithus'};
const BC=['tbc','wrath','mop','retail'],PANDA=['mop','retail'];
// the game files' names on the left, what players and guides call them on the right
const RENAME=[['Lower Blackrock Spire','Blackrock Spire',[...OLD,'mop']],['Opening of the Dark Portal','The Black Morass',BC],['The Escape from Durnholde','Old Hillsbrad Foothills',BC],['The Battle for Mount Hyjal','Hyjal Summit',BC],['The Sunwell','Sunwell Plateau',BC],['The Eye','Tempest Keep (The Eye)',['retail']],["Ahn'Qiraj Temple","Temple of Ahn'Qiraj",['retail']]];
// the last five are Retail's groups of world bosses, not places with a door
const REMOVE=[['Scarlet Halls',OLD],...['Dire Maul - Capital Gardens','Dire Maul - Warpwood Quarter','Dire Maul - Gordok Commons','Stratholme - Main Gate','Stratholme - Service Entrance'].map(n=>[n,['retail']]),...['Broken Isles','Azeroth','Draenor','Pandaria','Invasion Points'].map(n=>[n,['retail']])];
// name, versions, map, x, y (world yards) or a zone with its map coordinates. Sources:
// the game's own Map and AreaTrigger tables for the first five; Forever's new ones are where at least two guides agree, December 2026;
// Outland and Pandaria from Retail's JournalInstanceEntrance table; Midnight and The War Within from method.gg's entrance guides
const ADD=[
  ['Scarlet Monastery','d',OLD,0,2892,-811],['Scarlet Monastery','d',['mop'],0,2924,-798],["Zul'Gurub",'d',OLD,0,-11916,-1225],
  ['Naxxramas','d',EARLY,0,3133,-3730],['Naxxramas','d',['wrath','mop'],571,3681,-1280],
  ["Nesingwary's Expedition",'t',ALL,0,-11633,-15],
  ['The Hall of Thanes','d',['forever'],'Ironforge',27.8,47.9],['Ruins of Lordaeron','d',['forever'],'Undercity',72.5,11.5],['Excavation Site: Wetlands','d',['forever'],'Wetlands',47.8,56.4],
  ['City of Dalaran','d',['forever'],'Alterac Mountains',8.4,60.4],['The Drowned City','d',['forever'],'Stranglethorn Vale',21.4,27.8],["Krol'dok Stronghold",'d',['forever'],'Riverglades',37.5,37.3],
  ['Alcaz Prison','d',['forever'],'Dustwallow Marsh',75.3,14.1],['Blackmaw Hold','d',['forever'],'Azshara',38.6,33.2],["The Shaper's Terrace",'d',['forever'],"Un'Goro Crater",48.1,6.1],
  ['The Barrow Deeps','d',['forever'],'Winterspring',49.8,47.2],['The Barrow Deeps, Hyjal entrance','d',['forever'],'Mount Hyjal',69.5,62.3],['Hyjal Summit','d',['forever'],'Mount Hyjal',89.5,32.4],
  ['The Arcatraz','d',BC,530,3315,1326],['The Botanica','d',BC,530,3419,1479],['The Mechanar','d',BC,530,2861,1545],['Tempest Keep (The Eye)','d',BC,530,3087,1365],["Zul'Aman",'d',['tbc','wrath'],530,6851,-7990],['Caverns of Time','t',BC,1,-8174,-4737],
  ['Shado-Pan Monastery','d',PANDA,870,3646,2546],['Terrace of Endless Spring','d',PANDA,870,960,-49],["Mogu'shan Palace",'d',PANDA,870,1402,427],['Heart of Fear','d',PANDA,870,165,4068],['Siege of Orgrimmar','d',PANDA,870,1245,599],['Baradin Hold','d',PANDA,732,-1274,1050],
  ['Gate of the Setting Sun','d',PANDA,'Vale of Eternal Blossoms',15.8,74.4],['Siege of Niuzao Temple','d',PANDA,'Townlong Steppes',34.7,81.7],
  ['Throne of Thunder','d',PANDA,'Townlong Steppes',49.7,68.7,[50.6,73.4]], // the portals to the Isle of Thunder: Alliance, Horde
  ['The MOTHERLODE!!','d',['retail'],'Zuldazar',39.3,71.5,[56.1,59.9]],['Operation: Mechagon','d',['retail'],'Mechagon Island',73.3,36.4],["Ny'alotha, the Waking City",'d',['retail'],870,1141,1466],
  ['Priory of the Sacred Flame','d',['retail'],'Hallowfall',41.2,49.6],["Eco-Dome Al'dani",'d',['retail'],'Tazavesh',43.8,4.5],['Manaforge Omega','d',['retail'],"K'aresh",42.2,21.7],
  ["Magisters' Terrace",'d',['retail'],2424,62.4,14.6],['Windrunner Spire','d',['retail'],2395,35.6,78.9],['Maisara Caverns','d',['retail'],2437,43.9,39.7],['Nexus-Point Xenas','d',['retail'],2405,64.7,61.8],['Den of Nalorakk','d',['retail'],2437,30,84.5],
  ['The Blinding Vale','d',['retail'],2413,27.4,78],['Voidscar Arena','d',['retail'],2405,53.6,35.5],['Murder Row','d',['retail'],2393,56.6,61.1],['Altar of Fangs','d',['retail'],2509,47.3,68.2],
  ['The Dreamrift','d',['retail'],2413,61.8,62.2],['The Voidspire','d',['retail'],2405,45.4,64],["March on Quel'Danas",'d',['retail'],2424,52.8,88.4],["The Unbinding of Kith'ix",'d',['retail'],2509,47.2,7.6],['Sporefall','d',['retail'],2413,73.4,66.4],['The Venomous Abyss','d',['retail'],2509,47.2,22.9],['The Tidebound Grotto','d',['retail'],2512,59.9,66.3],
  // each raid's own portal, from the dungeon journal; the Map table has both at the gate. Hellfire Citadel is listed on a copy of Tanaan Jungle that nothing leads to
  ["Ruins of Ahn'Qiraj",'d',ALL,1,-8424,1508],["Ahn'Qiraj Temple",'d',[...OLD,'mop'],1,-8230,2005],['Hellfire Citadel','d',['retail'],1116,4049,-666],
  ['Undercity sewer entrance','t',ALL,0,1672,731], // the mouth of the pipe in the game's own model
  ['The Dark Portal','t',ALL,0,-11875,-3204],['The Dark Portal (Outland side)','t',BC,530,-248,922],['Blackrock Mountain','t',ALL,0,-7352,-1108],
];
// Dungeons with several doors outside: [the dungeon, its doors as name, x, y]. The dungeon's own name stays, and asks for a route to every door.
// Dire Maul East, West and North: the game's JournalInstanceEntrance table, which agrees with bytetavern.com; its other two doors: bytetavern.com and mmonster.co.
// The Service Entrance: guides for the Classic and the redrawn Forever map give the same spot in the world
const DOORS=[['Dire Maul',['Dire Maul East',-3760,935],['Dire Maul East, south hall',-3984,772],['Dire Maul East, back door',-4077,84],['Dire Maul West',-3823,1250],['Dire Maul North',-3520,1090]],
  ['Stratholme',['Stratholme Main Gate',3392,-3378],['Stratholme Service Entrance',3237,-4059]]];
for(const [n,...l] of DOORS)for(const [name,x,y] of l)ADD.push([name,'d',ALL,n==='Stratholme'?0:1,x,y]);
ADD.push(['Uldaman back entrance','d',OLD,0,-6603,-3696]); // Badlands 65, 43: Wowhead, Zockify and Warcraft Tavern
// Dungeons whose portal is far inside: where the way in is, so that routes end at a door and not on the hill above. The data keeps the portal too.
// Uldaman, Wailing Caverns, Sunken Temple, Blackrock and Gnomeregan: almostgaming.com and Wowhead's Forever guides; The Hall of Thanes: gamingcy.com
const ENTRY=[['Uldaman',ALL,0,-6092,-3139],['Wailing Caverns',ALL,1,-786,-1988],['Sunken Temple',OLD,0,-10434,-3820],['Blackrock Depths',ALL,0,-7352,-1108],['Gnomeregan',ALL,0,-5069,300],['The Hall of Thanes',['forever'],'Ironforge',43.5,52],
  ["Ruins of Ahn'Qiraj",OLD,1,-8114,1526]]; // its portal is off the edge of the older Silithus map, so this stops at the gate
// Where someone without a flying mount can get to, when the portal itself is cut off on the ground map
const ONFOOT=[['Hellfire Ramparts',BC,-379,3104],['The Nexus',['wrath','mop','retail'],3938,7079]];
// Doors in the air: only a flying mount gets there
const AIR=['The Vortex Pinnacle','Throne of the Four Winds','Blackwing Descent','The Bastion of Twilight','The Stonecore','Firelands'];
// Argus: the Lightforged beacons, from the game's TaxiNodes and TaxiPath tables. Two in the Antoran Wastes are not there every day, so they are left out. The wiki says they open during the Argus quests
const BEACON=[['Krokul Hovel',986,1712,'Krokuun'],['Shattered Fields',1081,2276,'Krokuun'],['Destiny Point',1437,1444,'Krokuun'],['Conservatory of the Arcane',5765,9494,'Eredath'],['Shadowguard Incursion',5546,10563,'Eredath'],["Triumvirate's End",4983,9823,'Eredath'],["Prophet's Reflection",6307,10117,'Eredath'],['City Center',5417,10013,'Eredath'],["Hope's Landing",-2935,8798,'Antoran Wastes']],SHIPS={Krokuun:[500,1470],Eredath:[4727,9862],'Antoran Wastes':[-2636,8699]};
for(const v of ALL){const d=JSON.parse(fs.readFileSync(file(v))),n=d.pts.length;let moved=0,added=0;
  const box=(m,x,y,name)=>d.zones.findIndex(q=>q[1]===m&&q[0]===name&&x>=q[2]&&x<=q[4]&&y>=q[3]&&y<=q[5]);
  const cut=REMOVE.filter(r=>r[1].includes(v)).map(r=>r[0]);d.pts=d.pts.filter((p,i)=>i<d.nT||!(p[1]==='d'&&cut.includes(p[0])));
  const all=n=>d.pts.some((p,i)=>i>=d.nT&&p[1]==='d'&&p[0]===n);
  for(const [a,b,vs] of RENAME)if(vs.includes(v)&&all(b))d.pts=d.pts.filter((p,i)=>i<d.nT||!(p[1]==='d'&&p[0]===a)); // Retail lists some twice
  for(const [a,b,vs] of RENAME)if(vs.includes(v))for(const p of d.pts)if(p[1]==='d'&&p[0]===a)p[0]=b;
  // a spot given as a zone (its name, or its in-game map number) with map coordinates, or as a world map with yards
  const spot=(a,b,c)=>{if(typeof a==='number'&&a<2300||a===2706)return[a,b,c,-1];const z=d.zones.findIndex(q=>q[typeof a==='string'?0:6]===a),q=d.zones[z];if(!q)throw Error(v+' has no '+a);return[q[1],Math.round(q[4]-c/100*(q[4]-q[2])),Math.round(q[5]-b/100*(q[5]-q[3])),z]};
  for(const [name,k,vs,a,b,c,horde] of ADD){if(!vs.includes(v))continue;const [m,x,y,z]=spot(a,b,c)
    const now=[name,k,m,Math.round(x),Math.round(y),'n',z],same=d.pts.findIndex((p,i)=>i>=d.nT&&p[0]===name&&p[1]===k),i=same>=0?same:d.pts.findIndex((p,i)=>i>=d.nT&&p[0]===name&&(k!=='d'||p[2]===m&&Math.hypot(p[3]-x,p[4]-y)<900));if(horde)now[7]={h:spot(a,...horde).slice(1,3)};if(i<0){d.pts.push(now);added++}else if(d.pts[i][1]===k||k==='d')now[6]=d.pts[i][3]===now[3]&&d.pts[i][4]===now[4]&&d.pts[i][6]>=0?d.pts[i][6]:z,d.pts[i]=now}
  if(v==='retail')for(const [n,x,y] of [...BEACON,['The Vindicaar',...SHIPS.Krokuun]])if(!d.pts.some((p,i)=>i>=d.nT&&p[0]===n&&p[2]===1669)){d.pts.push([n,'t',1669,x,y,'n',-1,...(n==='The Vindicaar'?[{ship:1}]:[])]);added++}
  if(v==='retail')for(const p of d.pts.slice(d.nT))if(p[0]==='Argus'&&p[2]===1669)p[7]={ship:1}; // this pin is the ship too
  const dungeon=n=>{const p=d.pts.find((p,i)=>i>=d.nT&&p[1]==='d'&&p[0]===n);if(!p)throw Error(v+' has no '+n);return p};
  for(const [n,vs,a,b,c] of ENTRY)if(vs.includes(v)){const p=dungeon(n),[,x,y]=spot(a,b,c);p[7]={in:p[7]?.in||[p[3],p[4]]};p[3]=x;p[4]=y}
  for(const [n,...l] of DOORS)dungeon(n)[7]={doors:l.map(q=>q[0])};
  for(const [n,vs,x,y] of ONFOOT)if(vs.includes(v))dungeon(n)[7]={foot:[x,y]};
  if(PANDA.includes(v))for(const n of AIR)dungeon(n)[7]={air:1};
  for(const p of d.pts){if(p[1]==='z')continue;const cur=d.zones[p[6]],g=ground(P.landOf(v,p[2],p[3],p[4])),split=!OLD.includes(v)&&p[6]<0?['Northern Stranglethorn','The Cape of Stranglethorn'].find(n=>box(p[2],p[3],p[4],n)>=0):0,home=!'dtc'.includes(p[1])&&d.zones.find((q,i)=>p[0].length>8&&q[0].startsWith(p[0])&&d.pts.some(c=>c[1]==='c'&&c[0]===q[0])&&box(p[2],p[3],p[4],q[0])===i)?.[0],want=home||split||(DOOR[p[0]]&&p[1]==='d'?DOOR[p[0]]:g&&g.as(v).zoneAt(p[3],p[4])); // home: a city's own flight master reads best on the city map
    // city maps cover ground that belongs to the zone around them; Retail and Mists split Stranglethorn into two maps
    const city=cur&&d.pts.some(q=>q[1]==='c'&&q[0]===cur[0]);if(!want||cur&&cur[0]===want||p[1]!=='d'&&city&&!/tower|airship/.test(p[0])||cur&&/Stranglethorn/.test(cur[0])&&want==='Stranglethorn Vale')continue;
    const i=box(p[2],p[3],p[4],want);if(i>=0){p[6]=i;moved++}else if(p[6]<0)console.log('no zone for',v,p[0],want)}
  // the housing areas have a way in but none out, though the portal works both ways
  if(v==='retail')for(const l of d.links.slice()){const [a,b]=l;if([2735,2736].includes(d.pts[b][2])&&!d.links.some(q=>q[0]===b&&q[1]===a))d.links.push([b,a,l[2],l[3],l[4],l[5],d.pts[a][0]||'',''])}
  // travel points sit before the places, and only travel points are referred to by number
  const stop=(m,x,y,name,z)=>{let i=d.pts.findIndex((p,i)=>i<d.nT&&p[1]==='l'&&p[2]===m&&Math.hypot(p[3]-x,p[4]-y)<30);if(i<0){i=d.nT++;d.pts.splice(i,0,[name,'l',m,x,y,'n',z])}return i};
  const link=(a,b,f,to,hint)=>{const l=d.links.find(l=>l[0]===a&&l[1]===b&&l[3]===f);if(l){l[6]=to;l[7]=hint}else d.links.push([a,b,'portal',f,12,0,to,hint])};
  // ways back that the build misses: the game's WaypointNode table names both, but gives no usable far end
  if(PANDA.includes(v))link(stop(732,-604,1388),stop(1,2043,-4396),'h','Orgrimmar',"Take the portal from Hellscream's Grasp to Orgrimmar");
  // Undercity is a level of its own, below the ruins: the lifts and the sewers are the ways in
  {const W=new P.World(v,JSON.parse(JSON.stringify(d))),low=i=>W.under(...d.pts[i].slice(2,5)),tir=d.zones.findIndex(q=>q[0]==='Tirisfal Glades'&&q[1]===0),uc=d.zones.findIndex(q=>q[0]==='Undercity');
    d.walk=d.walk.filter(([a,b])=>low(a)===low(b));
    const pipe=stop(0,1672,731,'Undercity sewer entrance',tir),end=stop(0,1604,412,'Undercity sewers',uc),top=stop(0,1780,240,'Ruins of Lordaeron',tir),foot=stop(0,1569,262,'Undercity',uc);
    const way=(k,a,b,t,w,to,hint)=>{const l=d.links.find(l=>l[0]===a&&l[1]===b&&l[2]===k),q=[a,b,k,'n',t,w,to,hint];if(l)l.splice(0,8,...q);else d.links.push(q)};
    way('passage',pipe,end,70,0,'Undercity','Go in through the sewer pipe and follow the tunnel down. You come out on the west side of the city');way('passage',end,pipe,75,0,'Ruins of Lordaeron','Follow the sewer tunnel up from the west side of the city. You come out in the hills west of the ruins');
    way('lift',top,foot,40,10,'Undercity','Go through the throne room to the lifts behind it, and ride one down');way('lift',foot,top,40,10,'Ruins of Lordaeron','Ride a lift up from the middle of the city, then go out through the throne room');
    const g=ground(P.landOf(v,0,1672,731)).as(v),yd=(a,b)=>g.yards(d.pts[a].slice(3,5),d.pts[b].slice(3,5)),same=(a,b)=>P.landOf(v,...d.pts[a].slice(2,5))===P.landOf(v,...d.pts[b].slice(2,5));
    for(const w of d.walk)if([w[0],w[1]].every(i=>d.pts[i][2]===0&&d.pts[i][3]>-1300&&d.pts[i][3]<3000&&Math.abs(d.pts[i][4])<1800)){const y=yd(w[0],w[1]);if(y!=null)w[2]=Math.round(y)}
    for(const i of [pipe,end,top,foot])for(let j=0;j<d.nT;j++){if(j===i||d.pts[j][2]!==0||low(i)!==low(j)||!same(i,j)||/^travel to|quest/.test(d.pts[j][0])&&v!=='retail'||d.walk.some(w=>w[0]===i&&w[1]===j||w[0]===j&&w[1]===i))continue;const L=Math.hypot(d.pts[i][3]-d.pts[j][3],d.pts[i][4]-d.pts[j][4]);if(L>2300)continue;const y=yd(i,j);if(y!=null&&y<L*2+300)d.walk.push([i,j,Math.round(y),0,0])}}
  if(v==='retail'){
    link(stop(2374,-4358,800),stop(2222,-1723,1283),'n','Oribos','Take the Waystone in the Geometric Cavern to Oribos. It opens with the quest This Old Waystone');
    const zi=n=>d.zones.findIndex(q=>q[0]===n&&q[1]===1669),ship=Object.fromEntries(Object.entries(SHIPS).map(([z,[x,y]])=>[z,stop(1669,x,y,'Vindicaar',zi(z))])),at=BEACON.map(([n,x,y,z])=>[stop(1669,x,y,n,zi(z)),n,z]),g=ground(1669).as(v),on=i=>Object.values(SHIPS).some(s=>Math.hypot(s[0]-d.pts[i][3],s[1]-d.pts[i][4])<200);
    for(const [i,n,z] of at){d.pts[i][0]=n;for(const s of Object.values(ship))link(s,i,'n',n,`Use the Navigation Console on the Vindicaar to go down to ${n}. Its beacon opens during the Argus quests`);link(i,ship[z],'n','the Vindicaar',`Use the Lightforged Beacon at ${n} to go up to the Vindicaar`)}
    link(stop(1220,-829,4372),stop(1669,390,1417),'n','the Vindicaar',"Use the Lightforged Beacon on Krasus' Landing in Dalaran to go up to the Vindicaar. It appears during the Argus quests");
    for(const l of d.links)if([l[0],l[1]].every(i=>d.pts[i][2]===1669&&on(i)))l[3]='-'; // the same ship docked elsewhere is not a trip; kept so that the other links keep their numbers
    d.walk=d.walk.filter(([a,b])=>d.pts[a][2]!==1669||on(a)===on(b));
    for(const [i,,z] of at)for(const [j,,y] of at)if(i<j&&z===y&&!d.walk.some(w=>w[0]===i&&w[1]===j)){const q=g.yards(d.pts[i].slice(3,5),d.pts[j].slice(3,5));if(q!=null)d.walk.push([i,j,Math.round(q),0,0])}}
  fs.writeFileSync(file(v),JSON.stringify(d));console.log(v,'zones corrected',moved,'places added',added,'total',n,'→',d.pts.length)}
