// node tools/measure.js [version...] : replaces the walking distances in data/<version>.json with ones measured over the real ground.
// Run once after tools/build.js. Links the ground map can't judge keep their old distance.
const fs=require('fs'),z=require('zlib'),Ground=require('../paths.js'),P=require('../engine.js');
const G={};for(const m of [0,1,2991])G[m]=new Ground(z.gunzipSync(fs.readFileSync(`${__dirname}/../ground/${m}.bin`)));
const isNew=(g,p)=>g&&(q=>q&&(Ground.NEW.has(q[0])||Ground.NEW.has(q[1])))(g.area(...g.at(p[3],p[4])));
for(const v of process.argv.slice(2).length?process.argv.slice(2):['forever','era','tbc','wrath']){
  const f=`${__dirname}/../data/${v}.json`,d=JSON.parse(fs.readFileSync(f));if(d.measured){console.log(v,'already measured');continue}
  const W=new P.World(v,JSON.parse(fs.readFileSync(f))),ask=(g,a,b)=>g?.yards(d.pts[a].slice(3,5),d.pts[b].slice(3,5)),yd=(a,b)=>ask(G[d.pts[a][2]]?.as(v),a,b);
  // links that only exist over land this version doesn't have go
  const gone=[];if(v!=='forever')d.walk=d.walk.filter(([a,b])=>{const g=G[d.pts[a][2]];if([a,b].some(k=>d.pts[k][1]==='w'&&isNew(g,d.pts[k]))){gone.push(d.pts[a][0]+'>'+d.pts[b][0]);return false}if(!g||ask(g.as(v),a,b)!=null||ask(g,a,b)==null)return true;gone.push(d.pts[a][0]+'>'+d.pts[b][0]);return false});if(gone.length)console.log(v,'dropped',gone.length,gone.join('; '));
  let kept=0,longer=[],joined=0;const has=new Set(),deg={};for(const [a,b] of d.walk){has.add(a+','+b);has.add(b+','+a);deg[a]=deg[b]=1}
  for(const w of d.walk){const y=yd(w[0],w[1]);if(y==null)kept++;else{if(y>w[2]*1.5+300)longer.push(`${d.pts[w[0]][0]}>${d.pts[w[1]][0]} ${w[2]}→${y|0}`);w[2]=Math.round(y)}}
  // docks, portals and orphans join their neighbours by land
  for(let i=0;i<d.nT;i++){const p=d.pts[i];if(p[2]>1||(p[1]!=='l'&&deg[i]))continue;for(const [j,est] of W.near(p,8,2200)){if(i===j||has.has(i+','+j))continue;const y=yd(i,j)??est;if(y>3500)continue;has.add(i+','+j);has.add(j+','+i);d.walk.push([i,j,Math.round(y),0,0]);joined++}}
  d.measured=1;fs.writeFileSync(f,JSON.stringify(d));console.log(v,'links',d.walk.length,'kept old',kept,'joined',joined,'much longer than thought:',longer.length,longer.slice(0,12).join('; '))}
