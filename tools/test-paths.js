// node tools/test-paths.js : every walking link the planner uses should have a real path of about the right length
const fs=require('fs'),z=require('zlib'),Ground=require('../paths.js'),P=require('../engine.js');
const G={};const at=f=>{const p=`${__dirname}/../ground/${f}.bin`;return G[f]??=fs.existsSync(p)?new Ground(z.gunzipSync(fs.readFileSync(p))):null};
module.exports={at};
if(require.main===module){const v=process.argv[2]||'forever',d=JSON.parse(fs.readFileSync(__dirname+'/../data/'+v+'.json')),R={ok:0,none:[],long:[]},ra=[];let ms=0,n=0;
for(const [a,b,y] of d.walk){const p=d.pts[a],q=d.pts[b],f=P.landOf(v,p[2],p[3],p[4]),g=at(f)?.as(v);if(!g||f!==P.landOf(v,q[2],q[3],q[4]))continue;n++;const t=Date.now(),r=g.path([[p[3],p[4]],[q[3],q[4]]]);ms+=Date.now()-t;const L=Math.hypot(p[3]-q[3],p[4]-q[4]);if(!r)R.none.push(`${p[0]}>${q[0]} ${L|0}`);else{ra.push(r.yards/y);if(r.yards>y*1.6&&r.yards>y+500||r.swim>350)R.long.push(`${p[0]}(${p[3]},${p[4]})>${q[0]}(${q[3]},${q[4]}) expected ${y} got ${r.yards|0} swim ${r.swim|0}`);else R.ok++}}
ra.sort((a,b)=>a-b);console.log(v,n,'links | ok',R.ok,'| no path',R.none.length,'| odd',R.long.length,'| real/expected length 5/50/95%:',[.05,.5,.95].map(k=>ra[ra.length*k|0].toFixed(2)).join(' '),'|',(ms/n).toFixed(0),'ms each');console.log('NONE',R.none.slice(0,60).join('; '));console.log('ODD',R.long.slice(0,40).join('\n'))}
