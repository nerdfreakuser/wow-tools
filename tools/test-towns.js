// random trips: an enemy town passed without a warning fails. Also shows trips that get faster when a step is ruled out. node tools/test-towns.js <version> [trips]
const R=__dirname+'/../',v=process.argv[2],N=+process.argv[3]||240,fs=require('fs'),z=require('zlib'),P=require(R+'engine.js'),Ground=require(R+'paths.js');
const W=new P.World(v,JSON.parse(fs.readFileSync(R+'data/'+v+'.json'))),c={};W.ground={};for(const f of P.LANDS[v]){const q=R+`ground/${f}.bin`;if(fs.existsSync(q))Object.defineProperty(W.ground,f,{get:()=>c[f]??=new Ground(z.gunzipSync(fs.readFileSync(q))).as(v)})}
let seed=11;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648,Math.floor(seed/2147483648*n));
const quest=p=>/ - /.test(p[0]);// and the places guards hold without a flight master
const held=W.places.filter(p=>p.m<2&&(/^Silverwing (Outpost|Grove)$|^Northshire Abbey$|^Warsong Labor Camp$/.test(p.name)||p.name==='Silverwind Refuge'&&W.classic)).map(p=>[p.name,'f',p.m,p.x,p.y,p.name[0]==='W'?'h':'a']);
const fm=W.pts.slice(0,W.nT).filter(p=>p[1]==='f'&&!quest(p)).concat(held),max={era:60,forever:60,tbc:70,wrath:80,mop:90,retail:90}[v];
let bad=0,warned=0,routes=0,time=0,worst=0,faster=0,big=0,nr=0;const by={},fx=[];
const ref=(a,b,o)=>{const t=Date.now(),rs=W.plan(a,b,o);if(rs.length)Ground.refine(W,rs,W.ground,{level:o.level,speed:P.MOUNTS[o.mount][1],pref:o.pref});time+=Date.now()-t;worst=Math.max(worst,Date.now()-t);return rs};
const nf=r=>r.steps.reduce((n,s)=>n+(s.foes?s.foes.length:0),0);
for(let i=0;i<N;i++){const a=W.places[rnd(W.places.length)],b=W.places[rnd(W.places.length)],side=i&1?'a':'h',o={side,level:max,mount:i%4<2?'foot':'g60',pref:i%5?'fast':'safe',avoid:new Set()};
 const rs=ref(a,b,o);if(!rs.length){nr++;continue}routes++;const r=rs[0];if(nf(r))warned++;
 for(const s of r.steps)if(s.real&&s.k==='walk')for(const f of fm){if(f[2]!==s.from.m||f[5]===side||f[5]==='n'||/Garrison|Lunarfall/.test(f[0]))continue;const near=(x,y,d)=>Math.hypot(f[3]-x,f[4]-y)<d;if(near(a.x,a.y,300)||near(b.x,b.y,300)||fm.some(q=>q[2]===f[2]&&q[5]!==f[5]&&near(q[3],q[4],400))||W.sky(f[2],f[3],f[4]))continue;
  if(s.real.run.some(q=>near(q.x,q.y,100))&&!(s.foes||[]).length&&!r.brave){bad++;by[f[0]]=(by[f[0]]||0)+1}}
 if(i%3===0&&o.pref==='fast'){const id=r.steps.map((s,k)=>s.k==='taxi'?'f'+s.to.i:s.li!=null?'l'+s.li:0).filter(Boolean);for(const x of id.slice(0,2)){const q=ref(a,b,{...o,avoid:new Set([x])})[0];if(q&&nf(q)<=nf(r)&&!(q.brave&&!r.brave)&&q.time<r.time-15){faster++;if(q.time<r.time-120)big++;fx.push(`${a.name}>${b.name} ${side} ${x} ${r.time|0}>${q.time|0}`)}}}}
console.log(v,'routes',routes,'none',nr,'| unwarned',bad,JSON.stringify(by),'| warned',warned,'| faster without a step',faster,'big',big,'| ms each',(time/N|0),'worst',worst,'\n   ',fx.slice(0,6).join('; '));
process.exitCode=bad||big?1:0;
