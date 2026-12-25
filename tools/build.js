// Builds data/<version>.json from DB2 CSV exports (wago.tools) plus HerbPath's walking graph (ForeverDB.net, GPL-3.0).
// usage: node build.js <csvReaderPath> <Travel.lua> <outDir>
const fs=require('fs'),path=require('path');
const L=require(path.resolve(process.argv[2])),lua=fs.readFileSync(process.argv[3],'utf8'),out=process.argv[4];
const R=Math.round,dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sec=n=>{const i=lua.indexOf('HP.travel.'+n+' = {');return lua.slice(i,lua.indexOf('\n}',i))};
const hubs=[...sec('hubs').matchAll(/\{ (\d+), (-?\d+), (-?\d+), (\d+), "(\w)", "(\w)", "([^"]*)"(?:, (\d+))? \}/g)].map(m=>({m:+m[1],x:+m[2],y:+m[3],z:+m[4],f:m[5],k:m[6],n:m[7],id:+m[8]||0}));
const nums=s=>s.slice(s.indexOf('{')+1).match(/-?\d+/g).map(Number);
const W=nums(sec('walk')),FL=nums(sec('flights'));
const hlinks=[...sec('links').matchAll(/\{ (\d+), (\d+), (\d+), "(\w+)", "(\w)" \}/g)].map(m=>[m[1]-1,m[2]-1,+m[3],m[4],m[5]]);
const land=Object.fromEntries([...sec('land').matchAll(/\[(\d+)\] = \{ north = (-?\d+), west = (-?\d+), cell = (\d+), cols = (\d+), rows = (\d+), ids = "(\w+)"/g)].map(m=>[m[1],[+m[2],+m[3],+m[4],+m[5],+m[6],m[7]]]));
const cities=/^(Stormwind( City)?|Ironforge|Darnassus|Orgrimmar|Thunder Bluff|(The )?Undercity|The Exodar|Silvermoon( City)?|Shattrath( City)?|Dalaran|Boralus( Harbor)?|Dazar'alor|Oribos|Valdrakken|Dornogal|Undermine|Bel'ameth|Shrine of (Seven Stars|Two Moons)|Gilneas City|Stormshield|Warspear|Valanaar)$/;
const V={forever:{exp:0,maps:[0,1,2991]},era:{exp:0,maps:[0,1]},tbc:{exp:1,maps:[0,1,530]},wrath:{exp:2,maps:[0,1,530,571]},mop:{exp:4,maps:[0,1,530,571,646,732,870]},
retail:{exp:99,maps:[0,1,530,571,646,732,870,1116,1464,1220,1669,1642,1643,1718,2222,2374,2444,2454,2548,2552,2601,2706,2127,2738,2694,2771,2735,2736,2916,3047,3075]}};
const mapName={0:'Eastern Kingdoms',1:'Kalimdor',530:'Outland',571:'Northrend',646:'Deepholm',732:'Tol Barad',870:'Pandaria',1064:'Isle of Thunder',1116:'Draenor',1464:'Tanaan Jungle',1220:'Broken Isles',1669:'Argus',1642:'Zandalar',1643:'Kul Tiras',1718:'Nazjatar',2222:'Shadowlands',2374:'Zereth Mortis',2444:'Dragon Isles',2454:'Zaralek Cavern',2548:'Emerald Dream',2552:'Isle of Dorn',2601:'Khaz Algar underground',2706:'Undermine',2127:'Siren Isle',2738:"K'aresh",2694:'Harandar',2771:'Voidstorm',2735:"Founder's Point",2736:'Razorwind Shores',2916:"Vaults of Atal'Utek",2991:'Zephras Isle',3047:'Val',3075:'Naigtal'};
const C={SW:[0,-9004,870],SWe:[0,-8209,428],IF:[0,-4613,-915],DA:[1,9655,2510],EX:[530,-4031,-11569],OG:[1,1552,-4420],OGc:[1,1445,-4499],OGe:[1,2047,-4378],UC:[0,1780,55],TB:[1,-967,284],SM:[530,9998,-7106],SHs:[530,-1850,5430],SH:[530,-1824,5417],DLa:[571,5718,719],DLh:[571,5925,593],DL:[571,5807,588],BL:[0,-11706,-3168],SSS:[870,828,176],STM:[870,1735,873]};
const N={SW:'Stormwind',SWe:'Stormwind',IF:'Ironforge',DA:'Darnassus',EX:'The Exodar',OG:'Orgrimmar',OGc:'Orgrimmar',OGe:'Orgrimmar',UC:'Undercity',TB:'Thunder Bluff',SM:'Silvermoon City',SHs:'Shattrath City',SH:'Shattrath City',DLa:'The Silver Enclave, Dalaran',DLh:"Sunreaver's Sanctuary, Dalaran",DL:'Dalaran',BL:'the Blasted Lands',SSS:'Shrine of Seven Stars',STM:'Shrine of Two Moons'};
const P=(a,b,f)=>({k:'portal',f,a:C[a],b:C[b],an:N[a],bn:N[b],t:12,one:1});
const report=[];
for(const v in V){const c=V[v],ms=new Set(c.maps),classic=['forever','era','tbc','wrath'].includes(v);
 // zones
 const ui=Object.fromEntries(L(v,'UiMap').map(u=>[u.ID,u]));const zones=[];
 for(const a of L(v,'UiMapAssignment').sort((a,b)=>a.UiMapID-b.UiMapID||a.OrderIndex-b.OrderIndex)){const u=ui[a.UiMapID];if(!u||u.Type!=3||!ms.has(a.MapID)||a.UiMin_0!=0||a.UiMin_1!=0||a.UiMax_0!=1||a.UiMax_1!=1||!a.Region_3)continue;
  const z=[u.Name_lang,a.MapID,R(a.Region_0),R(a.Region_1),R(a.Region_3),R(a.Region_4),a.UiMapID];if(/^zz|test|\(/i.test(z[0])||z[4]-z[2]<150||z[4]-z[2]>16000)continue;const cx=(z[2]+z[4])/2,cy=(z[3]+z[5])/2;
  if(zones.some(q=>q[0]==z[0]&&q[1]==z[1]&&Math.hypot((q[2]+q[4])/2-cx,(q[3]+q[5])/2-cy)<4000))continue;zones.push(z)}
 const zoneAt=(m,x,y,hint)=>{let b=-1,bs=9e9;zones.forEach((z,i)=>{if(z[1]!=m||x<z[2]||x>z[4]||y<z[3]||y>z[5])return;const s=Math.max(Math.abs(x-(z[2]+z[4])/2)/(z[4]-z[2]),Math.abs(y-(z[3]+z[5])/2)/(z[5]-z[3]))+(hint&&z[0].includes(hint)?-9:0)+(cities.test(z[0])?-.4:0);if(s<bs){bs=s;b=i}});return b};
 const pts=[],add=(n,k,m,x,y,f,hint)=>{pts.push([n,k,m,R(x),R(y),f||'n',zoneAt(m,x,y,hint)]);return pts.length-1};
 // flights
 const T=L(v,'TaxiNodes'),ti={},pn={};
 for(const n of T){let f=n.Flags&3;if(v=='forever'){if(n.ID==3274)f=2;if(n.ID==3275)f=1}
  if(!f||!ms.has(n.ContinentID)||/^\d|quest|transport|\[|zzOLD|test|SMART|HCR|One-way|Druids|Trueshot|Naxxramas|Nighthaven|Programmer|Generic|Skyhold|unused|DNT|^Filming$/i.test(n.Name_lang))continue;
  if(['era','forever'].includes(v)&&n.ID>=84&&n.ID<=87)continue;
  const s=n.Name_lang.split(', ');ti[n.ID]={n,f:f==3?'n':f==1?'a':'h',s}}
 for(const p of L(v,'TaxiPathNode'))(pn[p.PathID]??=[]).push(p);
 const E=[],used=new Set();
 for(const p of L(v,'TaxiPath')){if(!ti[p.FromTaxiNode]||!ti[p.ToTaxiNode]||p.FromTaxiNode==p.ToTaxiNode||!pn[p.ID])continue;const a=pn[p.ID].sort((x,y)=>x.NodeIndex-y.NodeIndex);let len=0;for(let i=1;i<a.length;i++)if(a[i].ContinentID==a[i-1].ContinentID)len+=Math.hypot(a[i].Loc_0-a[i-1].Loc_0,a[i].Loc_1-a[i-1].Loc_1,a[i].Loc_2-a[i-1].Loc_2);
  const A=ti[p.FromTaxiNode],B=ti[p.ToTaxiNode];if(A.f!='n'&&B.f!='n'&&A.f!=B.f)continue;
  E.push([p.FromTaxiNode,p.ToTaxiNode,R(len)]);used.add(p.FromTaxiNode).add(p.ToTaxiNode)}
 for(const id of used){const o=ti[id],n=o.n;o.i=add(o.s[0],'f',n.ContinentID,n.Pos_0,n.Pos_1,o.f,o.s[1])}
 const best={};for(const [a,b,l] of E){const k=ti[a].i+','+ti[b].i;if(!best[k]||l<best[k])best[k]=l}
 const taxi=Object.entries(best).map(([k,l])=>[...k.split(',').map(Number),l]);
 // links
 const lk=[];
 const stop=id=>pn[id].slice().sort((a,b)=>a.NodeIndex-b.NodeIndex);
 const ship=(id,k,f,names)=>{const a=stop(id);let t=[0],tot=0;for(let i=1;i<=a.length;i++){const q=a[i%a.length],p=a[i-1];const d=q.ContinentID==p.ContinentID?Math.hypot(q.Loc_0-p.Loc_0,q.Loc_1-p.Loc_1,q.Loc_2-p.Loc_2)/30:0;tot+=d+(p.Delay||0);t.push(tot)}
  const st=a.map((q,i)=>({q,i})).filter(o=>o.q.Delay>=20);st.forEach((s,i)=>{for(let j=0;j<st.length;j++){if(i==j||names[i]==names[j])continue;let ride=t[st[j].i]-t[s.i]-s.q.Delay;if(ride<0)ride+=tot;lk.push({k,f,a:[s.q.ContinentID,s.q.Loc_0,s.q.Loc_1],b:[st[j].q.ContinentID,st[j].q.Loc_0,st[j].q.Loc_1],an:names[i],bn:names[j],t:R(ride),w:R(tot/2),one:1})}})};
 const O='Orgrimmar',G="Grom'gol",U='Undercity',MH='Menethil Harbor',AU='Auberdine',RV="Rut'theran Village";
 if(v!='retail'){ship(241,'boat','n',['Ratchet','Booty Bay']);ship(285,'zeppelin','h',[G,O]);ship(292,'boat','a',[MH,'Theramore']);ship(301,'zeppelin','h',[G,U]);ship(302,'zeppelin','h',[O,U])}
 if(classic){ship(293,'boat','a',[RV,AU]);ship(303,'boat','a',['Feathermoon Stronghold','the Feralas coast','Feathermoon Stronghold']);if(v=='era'||v=='tbc'||v=='forever')ship(295,'boat','a',[MH,AU])}
 if(v=='forever'){ship(11167,'boat','a',[MH,'Southshore',AU]);ship(11391,'boat','n',['Steamwheedle Port','Powderfuse Port']);ship(11398,'airship','a',['Dalaran airship landing','Valanaar']);ship(11457,'airship','h',['Skywatcher Plateau','Valanaar']);ship(11616,'boat','a',[AU,'Stormwind Harbor'])}
 if(v=='tbc'||v=='wrath')ship(503,'boat','a',['Azuremyst Isle',AU]);
 if(v=='mop')ship(503,'boat','a',['Azuremyst Isle',RV]);
 if(v=='wrath'||v=='mop'){ship(712,'zeppelin','h',['Warsong Hold',O]);ship(737,'zeppelin','h',['Vengeance Landing',U]);ship(799,'boat','n',["Moa'ki Harbor","Unu'pe"]);ship(1079,'boat','n',["Moa'ki Harbor",'Kamagua']);ship(964,'boat','a',[MH,'Valgarde']);ship(965,'boat','a',['Stormwind Harbor','Valiance Keep']);ship(967,'boat','a',['Stormwind Harbor',v=='mop'?RV:AU])}
 if(v!='forever'&&v!='era'&&v!='tbc')ship(1221,'zeppelin','h',['Thunder Bluff',O]);
 const two=(k,f,a,b,an,bn,t)=>{lk.push({k,f,a,b,an,bn,t,one:1},{k,f,a:b,b:a,an:bn,bn:an,t,one:1})};
 two('tram','a',[0,-8347,518],[0,-4840,-1326],'Stormwind (Deeprun Tram)','Ironforge (Deeprun Tram)',110);
 two('portal','a',[1,8799,970],[1,9947,2630],RV,'Darnassus',8);
 if(v!='era'&&v!='forever'){two('portal','n',[0,-11896,-3206],[530,-248,922],'the Dark Portal, Blasted Lands','the Dark Portal, Hellfire Peninsula',12);two('portal',v=='retail'?'n':'n',[0,3475,-4463],[530,6109,-6997],'Thalassian Pass, Eastern Plaguelands','Thalassian Pass, Ghostlands',12)}
 if(v=='tbc'||v=='wrath'||v=='mop')two('portal','h',[0,1805,330],[530,10032,-7000],'Undercity (Orb of Translocation)','Silvermoon City (Orb of Translocation)',8);
 if(v=='tbc'||v=='wrath'){for(const d of['SW','IF','DA','EX'])lk.push(P('SHs',d,'a'));for(const d of['OG','UC','TB','SM'])lk.push(P('SHs',d,'h'));lk.push({k:'portal',f:'n',a:[530,-1839,5500],b:[530,12803,-6907],an:'Shattrath City',bn:"Isle of Quel'Danas",t:12})}
 if(v=='wrath'){for(const d of['SW','IF','DA','EX','SH'])lk.push(P('DLa',d,'a'));for(const d of['OG','UC','TB','SM','SH'])lk.push(P('DLh',d,'h'))}
 if(v=='mop'){for(const d of['SW','IF','DA','EX','SH','DL'])lk.push(P('SSS',d,'a'));for(const d of['OGc','UC','TB','SM','SH','DL'])lk.push(P('STM',d,'h'))}
 if(v=='wrath'||v=='mop'){for(const d of['SW','IF','DA','EX'])lk.push(P(d,'BL','a'));for(const d of[v=='mop'?'OGc':'OG','UC','TB','SM'])lk.push(P(d,'BL','h'))}
 if(v=='mop'||v=='retail'){} 
 const WN=Object.fromEntries(L('retail','WaypointNode').map(x=>[x.ID,x])),SL=Object.fromEntries(L('retail','WaypointSafeLocs').map(x=>[x.ID,x]));
 const ends=s=>{s=s.replace(/\((Burning Crusade)\)/,'(old)');let m=s.match(/ from (?:the )?(.+?) (?:to|into) (?:the )?(.+)$/i);return m?[m[1],m[2]]:null};
 const mopE=[5,4,6,7,8,9,10,12,13,14,74,76,77,78,79,80,81,82,83,100,101,47,48];
 for(const e of L('retail','WaypointEdge')){
  if(v=='mop'){if(!mopE.includes(e.ID)||e.ID==47||e.ID==48)continue}else if(v!='retail')continue;
  const a=WN[e.Start],b=WN[e.End];if(!a||!b)continue;const s=SL[a.SafeLocID],t=SL[b.SafeLocID];if(!s||!t||!ms.has(s.MapID)||!ms.has(t.MapID))continue;
  const nm=a.Name_lang;
  if(v=='retail'){if([15,20,54,55,56,57,58,59,60,73,83,109,114,115,116,117,138,139,140,141,142,143,159,192,193,196,197,205,206,208,223,224,241,242,243,240,239,238,27,285,286,289,294,313,316,317,318,319,314,315,321,322,307,308,370,371,257,31337,161,162,157,90,92,271,272,273,335,230,231,232,233].includes(e.ID))continue;
   if(!(a.Type==1||a.Type==0)||/^(Exit the W|Enter the W|Exit to|Board|Entrance|Create|Teleport to your|Exit From|Portal from|Hallow|Azj|Jump|Leap|Enter the Deep)/.test(nm)||/garrison|Gala|Heart of Az|Skyhold|Fel Hammer/i.test(nm))continue}
  const A=[s.MapID,s.Pos_0,s.Pos_1],B=[t.MapID,t.Pos_0,t.Pos_1];
  const f=/^(924|123820|20068|130568|147614|120900|103379)$/.test(e.PlayerConditionID)||/Stormwind|Boralus/.test(nm)&&e.PlayerConditionID!=923?'a':/^(923|123821|20069|130567|147610|120899|103380)$/.test(e.PlayerConditionID)||/Orgrimmar/.test(nm)?'h':'n';
  let an,bn;const m=ends(nm);if(m)[an,bn]=m;bn??=(nm.match(/ to (?:the )?(.+?)\.?$/)||[])[1]||b.Name_lang;an??='';
  let k=/zeppelin/i.test(nm)?'zeppelin':/boat|dockmaster|sub from/i.test(nm)?'boat':/portal|teleport|beacon|console|waygate|Rift|Gate of|rootway/i.test(nm)?'portal':'passage';
  const o={k,f,a:A,b:B,an,bn,t:k=='portal'?12:k=='passage'?10:/Dockmaster|sub from/.test(nm)?25:80,one:1,h:nm};if(k!='portal'&&k!='passage'&&!/Dockmaster|sub from/.test(nm))o.w=120;
  if(v=='mop')o.h='';lk.push(o);if(v=='retail'&&[46,47,48,43,45,44,106,107,42,342,343,344,346].includes(e.ID))lk.push({...o,a:B,b:A,an:bn,bn:an,h:''})}
 if(v=='retail'){two('portal','n',[2222,-1723,1283],[2222,4538,6713],'Oribos',"Ve'nari's Refuge",12);two('portal','a',C.IF&&[0,-9005,965],[530,-4031,-11569],'Stormwind','The Exodar',12)}
 // classic walking graph
 let walk=null;const hi={};
 if(classic){const skip=v=='forever'?[]:[2482,2548,2652,2521];const ok=h=>ms.has(h.m)&&!skip.includes(h.z);
  hubs.forEach((h,i)=>{if(!ok(h))return;if(h.id&&ti[h.id]?.i!=null){hi[i]=ti[h.id].i;return}if(h.id&&/Everlook|Nighthaven/.test(h.n)&&!ti[h.id])return;const y=add(h.n,'w',h.m,h.x,h.y,h.f);hi[i]=y});
  walk=[];for(let i=0;i<W.length;i+=5){const a=hi[W[i]-1],b=hi[W[i+1]-1];if(a!=null&&b!=null)walk.push([a,b,W[i+2],W[i+3],W[i+4]])}
  for(const [a,b,t,k,f] of hlinks)if(k=='lift'&&hi[a]!=null&&hi[b]!=null){const x=pts[hi[a]],y=pts[hi[b]];two('lift',f,x.slice(2,5),y.slice(2,5),x[0],y[0],t)}}
 const near=(p)=>{let b=-1,d=120;pts.forEach((q,i)=>{if((q[1]=='w'||q[1]=='l')&&q[2]==p[0]){const e=Math.hypot(q[3]-p[1],q[4]-p[2]);if(e<d){d=e;b=i}}});return b};
 const links=lk.map(l=>{const f=(p,n)=>{const q=[p[0],R(p[1]),R(p[2])];let i=near(q);if(i<0)i=add(n||'','l',q[0],q[1],q[2],'n');else if(n&&!pts[i][0])pts[i][0]=n;return i};return[f(l.a,l.an),f(l.b,l.bn),l.k,l.f,l.t,l.w||0,l.bn,(l.h||'').slice(0,110)]});
 // places people can type
 const nT=pts.length;const seen=(n,m,x,y,d)=>pts.some((p,i)=>'ctzd'.includes(p[1])&&p[0]==n&&p[2]==m&&Math.hypot(p[3]-x,p[4]-y)<d);
 for(const z of zones){const x=(z[2]+z[4])/2,y=(z[3]+z[5])/2;let cx=x,cy=y;const city=cities.test(z[0]);const fm=pts.filter(p=>p[1]=='f'&&p[2]==z[1]&&(p[0]==z[0]||z[0].startsWith(p[0])));if(city&&fm[0]){cx=fm[0][3];cy=fm[0][4]}add(z[0],city?'c':'z',z[1],cx,cy)}
 for(const p of L(v,'AreaPOI')){if(!p.Name_lang||!ms.has(p.ContinentID)||p.WorldStateID||p.PlayerConditionID||![4,5,6,7,15].includes(p.Icon)||/under attack|test| - |^zz|alliance|horde|\d/i.test(p.Name_lang)||(!p.Pos_0&&!p.Pos_1))continue;const n=p.Name_lang.trim(),k=cities.test(n)?'c':'t';if(k=='c'&&pts.some(q=>q[1]=='c'&&q[2]==p.ContinentID&&(q[0]==n||q[0].startsWith(n)||n.endsWith(q[0]))))continue;if(seen(n,p.ContinentID,p.Pos_0,p.Pos_1,900))continue;add(n,k,p.ContinentID,p.Pos_0,p.Pos_1)}
 for(let i=0;i<nT;i++){const p=pts[i];if(p[1]=='f'&&!pts.some(q=>'ctz'.includes(q[1])&&q[2]==p[2]&&(q[0]==p[0]||q[0]=='The '+p[0]||q[0].startsWith(p[0]+' '))&&Math.hypot(q[3]-p[3],q[4]-p[4])<900))pts.push([p[0],cities.test(p[0])?'c':'t',p[2],p[3],p[4],'n',p[6]])}
 for(const m of v=='mop'?[...L('mop','Map'),...L('retail','Map')]:L('retail','Map')){if(![1,2].includes(m.InstanceType)||!ms.has(m.CorpseMapID)||(!m.Corpse_0&&!m.Corpse_1)||m.ExpansionID>c.exp||/unused|^zz|test|of Old|Ancient Zul|Legendary|Scenario/i.test(m.MapName_lang))continue;const n=m.MapName_lang.replace(/^(Hellfire Citadel|Coilfang|Auchindoun|The Escape from|Opening of the): ?/,'').replace('Ramparts','Hellfire Ramparts');if(pts.some(p=>p[1]=='d'&&p[0]==n))continue;for(let i=pts.length-1;i>=nT;i--)if(pts[i][0]==n&&pts[i][1]=='t')pts.splice(i,1);add(n,'d',m.CorpseMapID,m.Corpse_0,m.Corpse_1)}
 if(v=='retail'){const J=Object.fromEntries(L(v,'JournalInstance').map(x=>[x.ID,x]));for(const e of L(v,'JournalInstanceEntrance')){const j=J[e.JournalInstanceID];if(!j||!ms.has(e.MapID)||pts.some(p=>p[1]=='d'&&p[0]==j.Name_lang))continue;for(let i=pts.length-1;i>=nT;i--)if(pts[i][0]==j.Name_lang&&pts[i][1]=='t')pts.splice(i,1);add(j.Name_lang,'d',e.MapID,e.Position_0,e.Position_1)}}
 for(let i=0;i<nT;i++){const p=pts[i];if(p[1]=='w'&&p[0]&&!/dock|tower|landing|airship|lift|portal|Tram|Skydocks/.test(p[0])&&!pts.some(q=>'ctzd'.includes(q[1])&&q[0]==p[0]))pts.push([p[0],'t',p[2],p[3],p[4],'n',p[6]])}
 for(const m of c.maps){if(m<2||pts.some(p=>'ctzd'.includes(p[1])&&p[0]==mapName[m]))continue;const p=pts.slice(0,nT).find(p=>p[2]==m&&p[1]=='l'&&!(m==530&&p[3]>5000))||pts.slice(0,nT).find(p=>p[2]==m);if(p)pts.push([mapName[m],'t',m,p[3],p[4],'n',p[6]])}
 // name unnamed walking waypoints
 for(const p of pts)if(!p[0]){let b='',d=700;for(let i=nT;i<pts.length;i++){const q=pts[i];if('tdc'.includes(q[1])&&q[2]==p[2]){const e=Math.hypot(q[3]-p[3],q[4]-p[4]);if(e<d){d=e;b=q[0]}}}p[0]=b||zones[p[6]]?.[0]||'the road'}
 const o={maps:Object.fromEntries(c.maps.map(m=>[m,mapName[m]])),zones,pts,nT,taxi,links,walk,land};
 fs.writeFileSync(`${out}/${v}.json`,JSON.stringify(o));
 report.push(`${v}: ${zones.length} zones ${pts.length} pts (${nT} travel) ${taxi.length} flights ${links.length} links ${walk?.length} walks ${R(fs.statSync(`${out}/${v}.json`).size/1024)}KB cities: ${pts.filter(p=>p[1]=='c').map(p=>p[0]+'@'+p[2])}`);
 if(v=='forever'){const r=[];for(let i=0;i<FL.length;i+=3){const a=hi[FL[i]-1],b=hi[FL[i+1]-1],l=best[a+','+b];if(l)r.push(l/FL[i+2])}r.sort((a,b)=>a-b);report.push('yards/sec vs known times: '+[.05,.25,.5,.75,.95].map(q=>r[Math.floor(q*r.length)].toFixed(1)))
  report.push(links.filter(l=>l[5]).map(l=>pts[l[0]][0]+'>'+l[6]+' wait'+l[5]+' ride'+l[4]).join('; '))}
 if(v=='retail'||v=='mop')report.push(links.map(l=>`${pts[l[0]][0]}>${l[6]}(${l[2][0]}${l[3]})`).join('; '))
}
console.log(report.join('\n'));
