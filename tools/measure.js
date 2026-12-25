// node tools/measure.js [version...] : replaces the walking distances in data/<version>.json with ones measured over the real ground.
// Run once after tools/build.js. Links the ground map can't judge keep their old distance.
const fs=require('fs'),z=require('zlib'),Ground=require('../paths.js'),P=require('../engine.js');
const F={},at=f=>{const p=`${__dirname}/../ground/${f}.bin`;return F[f]??=fs.existsSync(p)?new Ground(z.gunzipSync(fs.readFileSync(p))):null};
// lands that really are in pieces, which only flying or a portal joins
const SEPARATE=new Set([530,531,532,571,2222]);
const isNew=(g,p)=>g&&(q=>q&&(Ground.NEW.has(q[0])||Ground.NEW.has(q[1])))(g.area(...g.at(p[3],p[4])));
for(const v of process.argv.slice(2).length?process.argv.slice(2):Object.keys(P.LANDS)){
  const late=v==='mop'||v==='retail',lo=p=>P.landOf(v,p[2],p[3],p[4]);
  const old=m=>!late&&(m<2||m===2991),f=`${__dirname}/../data/${v}.json`,d=JSON.parse(fs.readFileSync(f));d.graphs=(d.graphs||[]).map(m=>m<2?m+100:m);const todo=P.LANDS[v].filter(m=>!old(m)&&at(m)&&!d.graphs.includes(m)&&!d.loose?.includes(m));if(d.measured&&!todo.length){console.log(v,'already measured');continue}
  if(v==='mop')for(const q of d.zones)if(q[0]==='The Barrens')q[0]='Northern Barrens'; // the name the land itself uses
  const W=new P.World(v,JSON.parse(fs.readFileSync(f))),ask=(g,a,b)=>g?.yards(d.pts[a].slice(3,5),d.pts[b].slice(3,5)),yd=(a,b)=>lo(d.pts[a])===lo(d.pts[b])?ask(at(lo(d.pts[a]))?.as(v),a,b):null;
  d.walk??=[];const has=new Set();for(const [a,b] of d.walk)has.add(Math.min(a,b)+','+Math.max(a,b));
  if(!d.measured&&!late){
  // links that only exist over land this version doesn't have go
  const gone=[];if(v!=='forever')d.walk=d.walk.filter(([a,b])=>{const g=at(lo(d.pts[a]));if([a,b].some(k=>d.pts[k][1]==='w'&&isNew(g,d.pts[k]))){gone.push(d.pts[a][0]+'>'+d.pts[b][0]);return false}if(!g||ask(g.as(v),a,b)!=null||ask(g,a,b)==null)return true;gone.push(d.pts[a][0]+'>'+d.pts[b][0]);return false});if(gone.length)console.log(v,'dropped',gone.length,gone.join('; '));
  let kept=0,longer=[],joined=0;const deg={};for(const [a,b] of d.walk){has.add(a+','+b);has.add(b+','+a);deg[a]=deg[b]=1}
  for(const w of d.walk){const y=yd(w[0],w[1]);if(y==null)kept++;else{if(y>w[2]*1.5+300)longer.push(`${d.pts[w[0]][0]}>${d.pts[w[1]][0]} ${w[2]}→${y|0}`);w[2]=Math.round(y)}}
  // docks, portals and orphans join their neighbours by land
  for(let i=0;i<d.nT;i++){const p=d.pts[i];if(p[2]>1||(p[1]!=='l'&&deg[i]))continue;for(const [j,est] of W.near(p,8,2200)){if(i===j||has.has(i+','+j))continue;const y=yd(i,j)??est;if(y>3500)continue;has.add(i+','+j);has.add(j+','+i);d.walk.push([i,j,Math.round(y),0,0]);joined++}}
  console.log(v,'links',d.walk.length,'kept old',kept,'joined',joined,'much longer than thought:',longer.length,longer.slice(0,12).join('; '))}
  // Outland, Northrend and the Mists continents come with no walking links at all: join each stop to the nearest ones it has a real path to
  let made=0;const alone=[];
  for(const m of todo){const N=[];for(let i=0;i<d.nT;i++)if(lo(d.pts[i])===m&&!W.sky(d.pts[i][2],d.pts[i][3],d.pts[i][4])&&(v==='retail'||!/ - /.test(d.pts[i][0])))N.push(i);
    const deg={};for(const [a,b] of d.walk)deg[a]=deg[b]=1;for(const i of N){const l=N.filter(j=>j!==i).map(j=>[j,Math.hypot(d.pts[i][3]-d.pts[j][3],d.pts[i][4]-d.pts[j][4])]).sort((a,b)=>a[1]-b[1]).filter((q,k)=>k<9&&q[1]<4600);
      for(const [j,dist] of l){const k=Math.min(i,j)+','+Math.max(i,j);if(has.has(k))continue;has.add(k);const y=yd(i,j);if(y==null||y>dist*5+1500)continue;d.walk.push([i,j,Math.round(y),0,0]);deg[i]=deg[j]=1;made++}}
    // Thunder Bluff's flight master is on top, its zeppelin tower at the edge: a lift and a stroll apart
    if(late&&m%100===1&&m<202){const t=N.filter(i=>d.pts[i][0]==='Thunder Bluff'),a=t.find(i=>d.pts[i][1]==='f'),b=t.find(i=>d.pts[i][1]==='l');if(a!=null&&b!=null&&!d.walk.some(w=>w.includes(a)&&w.slice(0,2).includes(b))){d.walk.push([a,b,560,0,0]);deg[a]=deg[b]=1;made++}}
    // a portal room or a flight master up a tower, off the ground map but beside a stop that is on it: a short estimate
    for(const i of N)if(!deg[i]){const q=N.filter(j=>deg[j]&&j!==i).map(j=>[j,Math.hypot(d.pts[i][3]-d.pts[j][3],d.pts[i][4]-d.pts[j][4])]).sort((a,b)=>a[1]-b[1])[0];if(q&&q[1]<350){d.walk.push([i,q[0],Math.round(q[1]*1.6+20),0,0]);made++;console.log('   indoors:',d.pts[i][0],'>',d.pts[q[0]][0],Math.round(q[1]))}}
    // stops that hang together. A land whose ground map leaves most of its stops cut off keeps the old straight-line estimates (loose)
    const up={};const top=i=>up[i]===undefined||up[i]===i?i:up[i]=top(up[i]);for(const [a,b] of d.walk)if(lo(d.pts[a])===m)up[top(a)]=top(b);
    const c={};for(const i of N)(c[top(i)]??=[]).push(d.pts[i][0]);const g=Object.values(c).sort((a,b)=>b.length-a.length),share=N.length?g[0].length/N.length:0;
    if(share>=.6||SEPARATE.has(m))d.graphs.push(m);else(d.loose??=[]).push(m);console.log(' ',v,m,d.maps[N.length?d.pts[N[0]][2]:0],'stops',N.length,share>=.6||SEPARATE.has(m)?'':'LOOSE','groups',g.slice(0,9).map(q=>q.length+(q.length<5?' '+q.join('/'):'')).join(' | '));
    }
  if(made)console.log(v,'new links',made);
  d.measured=1;fs.writeFileSync(f,JSON.stringify(d));}
