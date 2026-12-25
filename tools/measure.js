// node tools/measure.js [version...] : replaces the walking distances in data/<version>.json with ones measured over the real ground.
// Run once after tools/build.js. Links the ground map can't judge keep their old distance.
const fs=require('fs'),z=require('zlib'),Ground=require('../paths.js'),P=require('../engine.js');
const F={};for(const m of Ground.FILES)if(fs.existsSync(`${__dirname}/../ground/${m}.bin`))F[m]=new Ground(z.gunzipSync(fs.readFileSync(`${__dirname}/../ground/${m}.bin`)));
const isNew=(g,p)=>g&&(q=>q&&(Ground.NEW.has(q[0])||Ground.NEW.has(q[1])))(g.area(...g.at(p[3],p[4])));
for(const v of process.argv.slice(2).length?process.argv.slice(2):['forever','era','tbc','wrath','mop']){
  const G={};for(const m of Ground.LANDS[v])if(F[Ground.file(v,m)])G[m]=F[Ground.file(v,m)];
  const old=m=>v!=='mop'&&(m<2||m===2991),f=`${__dirname}/../data/${v}.json`,d=JSON.parse(fs.readFileSync(f));if(d.measured&&Ground.LANDS[v].every(m=>old(m)||!G[m]||d.graphs?.includes(m))){console.log(v,'already measured');continue}
  if(v==='mop')for(const q of d.zones)if(q[0]==='The Barrens')q[0]='Northern Barrens'; // the name the land itself uses
  const W=new P.World(v,JSON.parse(fs.readFileSync(f))),ask=(g,a,b)=>g?.yards(d.pts[a].slice(3,5),d.pts[b].slice(3,5)),yd=(a,b)=>ask(G[d.pts[a][2]]?.as(v),a,b);
  d.walk??=[];const has=new Set();for(const [a,b] of d.walk)has.add(Math.min(a,b)+','+Math.max(a,b));
  if(!d.measured&&v!=='mop'){
  // links that only exist over land this version doesn't have go
  const gone=[];if(v!=='forever')d.walk=d.walk.filter(([a,b])=>{const g=G[d.pts[a][2]];if([a,b].some(k=>d.pts[k][1]==='w'&&isNew(g,d.pts[k]))){gone.push(d.pts[a][0]+'>'+d.pts[b][0]);return false}if(!g||ask(g.as(v),a,b)!=null||ask(g,a,b)==null)return true;gone.push(d.pts[a][0]+'>'+d.pts[b][0]);return false});if(gone.length)console.log(v,'dropped',gone.length,gone.join('; '));
  let kept=0,longer=[],joined=0;const deg={};for(const [a,b] of d.walk){has.add(a+','+b);has.add(b+','+a);deg[a]=deg[b]=1}
  for(const w of d.walk){const y=yd(w[0],w[1]);if(y==null)kept++;else{if(y>w[2]*1.5+300)longer.push(`${d.pts[w[0]][0]}>${d.pts[w[1]][0]} ${w[2]}→${y|0}`);w[2]=Math.round(y)}}
  // docks, portals and orphans join their neighbours by land
  for(let i=0;i<d.nT;i++){const p=d.pts[i];if(p[2]>1||(p[1]!=='l'&&deg[i]))continue;for(const [j,est] of W.near(p,8,2200)){if(i===j||has.has(i+','+j))continue;const y=yd(i,j)??est;if(y>3500)continue;has.add(i+','+j);has.add(j+','+i);d.walk.push([i,j,Math.round(y),0,0]);joined++}}
  console.log(v,'links',d.walk.length,'kept old',kept,'joined',joined,'much longer than thought:',longer.length,longer.slice(0,12).join('; '))}
  // Outland, Northrend and the Mists continents come with no walking links at all: join each stop to the nearest ones it has a real path to
  d.graphs=(Ground.LANDS[v]||[]).filter(m=>!old(m)&&G[m]);let made=0;const alone=[];
  for(const m of d.graphs){W.graphs=d.graphs;const at=i=>[d.pts[i][2],d.pts[i][3],d.pts[i][4]],N=[];for(let i=0;i<d.nT;i++)if(d.pts[i][2]===m&&W.graphed(...at(i))&&!/ - /.test(d.pts[i][0]))N.push(i);
    const deg={};for(const [a,b] of d.walk)deg[a]=deg[b]=1;for(const i of N){const l=N.filter(j=>j!==i).map(j=>[j,Math.hypot(d.pts[i][3]-d.pts[j][3],d.pts[i][4]-d.pts[j][4])]).sort((a,b)=>a[1]-b[1]).filter((q,k)=>k<9&&q[1]<4600);
      for(const [j,dist] of l){const k=Math.min(i,j)+','+Math.max(i,j);if(has.has(k))continue;has.add(k);const y=yd(i,j);if(y==null||y>dist*5+1500)continue;d.walk.push([i,j,Math.round(y),0,0]);deg[i]=deg[j]=1;made++}}
    // Thunder Bluff's flight master is on top, its zeppelin tower at the edge: a lift and a stroll apart
    if(v==='mop'&&m===1){const t=N.filter(i=>d.pts[i][0]==='Thunder Bluff'),a=t.find(i=>d.pts[i][1]==='f'),b=t.find(i=>d.pts[i][1]==='l');if(!d.walk.some(w=>w.includes(a)&&w.slice(0,2).includes(b))){d.walk.push([a,b,560,0,0]);deg[a]=deg[b]=1;made++}}
    for(const i of N)if(!deg[i])alone.push(d.pts[i][0])}
  if(made)console.log(v,'new links',made,'| no walking link:',alone.join('; '));
  d.measured=1;fs.writeFileSync(f,JSON.stringify(d));}
