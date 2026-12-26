// node tools/fix-places.js : last data step, after build.js and measure.js. Safe to run again.
// 1. Gives every place the zone the ground itself says it is in; zone boxes overlap, so the nearest box is often a neighbour.
// 2. Corrects dungeons and raids: the build reads Retail's list, which has modern names and leaves out places that moved.
const fs=require('fs'),z=require('zlib'),Ground=require('../paths.js'),P=require('../engine.js');
const file=v=>`${__dirname}/../data/${v}.json`,F={},ground=f=>{const p=`${__dirname}/../ground/${f}.bin`;return F[f]??=fs.existsSync(p)?new Ground(z.gunzipSync(fs.readFileSync(p))):null};
const OLD=['forever','era','tbc','wrath'],EARLY=['forever','era','tbc'],ALL=Object.keys(P.VERSIONS);
// What players call the zone of a door, where the ground under it belongs to the zone next door
const DOOR={'City of Dalaran':'Alterac Mountains','Blackfathom Deeps':'Ashenvale','Uldaman':'Badlands','The Rookery':'Dornogal','Ruins of Lordaeron':'Undercity','The Hall of Thanes':'Ironforge'};
const RENAME=[['Lower Blackrock Spire','Blackrock Spire',[...OLD,'mop']]],REMOVE=[['Scarlet Halls',OLD]];
// name, versions, map, x, y (world yards) or a zone with its map coordinates. Sources:
// the game's own Map and AreaTrigger tables for the first five; Forever's new ones are where at least two guides agree, December 2026
const ADD=[
  ['Scarlet Monastery','d',OLD,0,2892,-811],['Scarlet Monastery','d',['mop'],0,2924,-798],["Zul'Gurub",'d',OLD,0,-11916,-1225],
  ['Naxxramas','d',EARLY,0,3133,-3730],['Naxxramas','d',['wrath','mop'],571,3681,-1280],
  ["Nesingwary's Expedition",'t',ALL,0,-11633,-15],
  ['The Hall of Thanes','d',['forever'],'Ironforge',27.8,47.9],['Ruins of Lordaeron','d',['forever'],'Undercity',72.5,11.5],['Excavation Site: Wetlands','d',['forever'],'Wetlands',47.8,56.4],
  ['City of Dalaran','d',['forever'],'Alterac Mountains',8.4,60.4],['The Drowned City','d',['forever'],'Stranglethorn Vale',21.4,27.8],["Krol'dok Stronghold",'d',['forever'],'Riverglades',37.5,37.3],
  ['Alcaz Prison','d',['forever'],'Dustwallow Marsh',75.3,14.1],['Blackmaw Hold','d',['forever'],'Azshara',38.6,33.2],["The Shaper's Terrace",'d',['forever'],"Un'Goro Crater",48.1,6.1],
  ['The Barrow Deeps','d',['forever'],'Winterspring',49.8,47.2],['The Barrow Deeps, Hyjal entrance','d',['forever'],'Mount Hyjal',69.5,62.3],['Hyjal Summit','d',['forever'],'Mount Hyjal',89.5,32.4],
];
for(const v of ALL){const d=JSON.parse(fs.readFileSync(file(v))),n=d.pts.length;let moved=0,added=0;
  const box=(m,x,y,name)=>d.zones.findIndex(q=>q[1]===m&&q[0]===name&&x>=q[2]&&x<=q[4]&&y>=q[3]&&y<=q[5]);
  const cut=REMOVE.filter(r=>r[1].includes(v)).map(r=>r[0]);d.pts=d.pts.filter((p,i)=>i<d.nT||!(p[1]==='d'&&cut.includes(p[0])));
  for(const [a,b,vs] of RENAME)if(vs.includes(v))for(const p of d.pts)if(p[1]==='d'&&p[0]===a)p[0]=b;
  for(const [name,k,vs,a,b,c] of ADD){if(!vs.includes(v))continue;let m=a,x=b,y=c;if(typeof a==='string'){const q=d.zones.find(q=>q[0]===a);if(!q)throw Error(v+' has no '+a);m=q[1];x=q[4]-c/100*(q[4]-q[2]);y=q[5]-b/100*(q[5]-q[3])}
    const now=[name,k,m,Math.round(x),Math.round(y),'n',-1],i=d.pts.findIndex((p,i)=>i>=d.nT&&p[0]===name);if(i<0){d.pts.push(now);added++}else if(d.pts[i][1]===k)now[6]=d.pts[i][6],d.pts[i]=now}
  for(const p of d.pts){if(p[1]==='z')continue;const cur=d.zones[p[6]],g=ground(P.landOf(v,p[2],p[3],p[4])),split=!OLD.includes(v)&&p[6]<0?['Northern Stranglethorn','The Cape of Stranglethorn'].find(n=>box(p[2],p[3],p[4],n)>=0):0,home=!'dtc'.includes(p[1])&&d.zones.find((q,i)=>p[0].length>8&&q[0].startsWith(p[0])&&d.pts.some(c=>c[1]==='c'&&c[0]===q[0])&&box(p[2],p[3],p[4],q[0])===i)?.[0],want=home||split||(DOOR[p[0]]&&p[1]==='d'?DOOR[p[0]]:g&&g.as(v).zoneAt(p[3],p[4])); // home: a city's own flight master reads best on the city map
    // city maps cover ground that belongs to the zone around them; Retail and Mists split Stranglethorn into two maps
    const city=cur&&d.pts.some(q=>q[1]==='c'&&q[0]===cur[0]);if(!want||cur&&cur[0]===want||p[1]!=='d'&&city&&!/tower|airship/.test(p[0])||cur&&/Stranglethorn/.test(cur[0])&&want==='Stranglethorn Vale')continue;
    const i=box(p[2],p[3],p[4],want);if(i>=0){p[6]=i;moved++}else if(p[6]<0)console.log('no zone for',v,p[0],want)}
  // the housing areas have a way in but none out, though the portal works both ways
  if(v==='retail')for(const l of d.links.slice()){const [a,b]=l;if([2735,2736].includes(d.pts[b][2])&&!d.links.some(q=>q[0]===b&&q[1]===a))d.links.push([b,a,l[2],l[3],l[4],l[5],d.pts[a][0]||'',''])}
  fs.writeFileSync(file(v),JSON.stringify(d));console.log(v,'zones corrected',moved,'places added',added,'total',n,'→',d.pts.length)}
