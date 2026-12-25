// node tools/test.js : sanity checks on real routes
const fs=require('fs'),P=require('../engine.js');let bad=0;
const Ground=require('../paths.js'),GR={};for(const m of [0,1,2991])GR[m]=new Ground(require('zlib').gunzipSync(fs.readFileSync(`${__dirname}/../ground/${m}.bin`)));
const only=process.argv[2]; // node tools/test.js [version]: one version's checks

const W={};for(const v in P.VERSIONS)if(!only||only===v){W[v]=new P.World(v,JSON.parse(fs.readFileSync(__dirname+'/../data/'+v+'.json')));if(Ground.LANDS[v])W[v].ground=Object.fromEntries(Ground.LANDS[v].map(m=>[m,GR[m].as(v)]))}
const run=(v,side,from,to,x={},check)=>{if(only&&only!==v)return;const w=W[v],a=w.search(from)[0],b=w.search(to)[0];const level=x.level||P.VERSIONS[v].max;if(!a||!b){bad++;return console.log('BAD no place',v,from,to)}const o={side,level,mount:P.defaultMount(v,level),pref:'fast',avoid:new Set(),...x};if(typeof o.hearth=='string')o.hearth=w.search(o.hearth)[0];const t=Date.now(),r=w.plan(a,b,o),ms=Date.now()-t;
 const d=r[0]&&r[0].steps.map(s=>`${s.k}→${s.bn&&s.k!='taxi'?s.bn:w.label(s.to)} ${Math.round(s.t)}s${s.y?' '+Math.round(s.y)+'yd':''}`).join(' | ');
 const ok=r.length&&(!check||check(r[0],w));if(!ok)bad++;console.log(`${ok?'ok ':'BAD'} [${v} ${side}] ${a?.name} (${a&&w.where(a)}) => ${b?.name} (${b&&w.where(b)}) ${r[0]&&(r[0].time/60).toFixed(1)}m alts:${r.slice(1).map(q=>q.label+' '+(q.time/60).toFixed(1)).join(', ')} ${ms}ms\n     ${d}`)};
module.exports={run,W,P};
if(require.main===module){
const has=k=>r=>r.steps.some(s=>s.k==k);
run('forever','a','sw','everlook',{},has('boat'));run('forever','h','org','booty bay',{},r=>has('zeppelin')(r)||has('boat')(r));run('forever','h','tb','zephras isle',{},has('airship'));run('forever','a','goldshire','brd');run('forever','a','sw','powderfuse port');
run('era','h','org','uc',{},has('zeppelin'));run('era','a','if','sw');run('era','a','darnassus','stormwind');run('era','h','crossroads','tarren mill');run('era','a','sw','winterspring',{cls:'mage'},has('tele'));run('era','a','westfall','ashenvale',{level:15});run('era','a','feathermoon stronghold','gadgetzan');run('era','h','razor hill','stranglethorn vale 32, 29');run('era','a','if','sw',{hearth:'goldshire'});
run('tbc','h','silvermoon','shattrath');run('tbc','a','exodar','karazhan');run('tbc','a','sw',"quel danas");run('tbc','h','org','black temple');
run('wrath','a','sw','icecrown citadel');run('wrath','h','org','dalaran');run('wrath','a','dalaran','ironforge',{},has('portal'));
run('mop','a','sw','temple of the jade serpent',{},has('portal'));run('mop','h','org','shrine of two moons');run('mop','a','ironforge','stormwind');
run('retail','a','sw','dornogal',{},has('portal'));run('retail','h','org','silvermoon');run('retail','h','org','icecrown citadel');run('retail','a','boralus','oribos');run('retail','a','bastion','revendreth');run('retail','h','undermine','thunder bluff');run('retail','a','if','harandar');run('retail','h','dazaralor','argus');run('retail','a','sw','valdrakken',{mount:'g60'});run('retail','a','stormwind','antoran wastes');run('retail','h','azj-kahet','naxxramas');
// connectivity: a capital must reach every place of the version
for(const v in W){const w=W[v];for(const side of 'ah'){const S=w.search(side=='a'?'stormwind city':'orgrimmar')[0],f=[];const step=v=='retail'?9:4;for(let i=0;i<w.places.length;i+=step){const G=w.places[i];const o={side,level:P.VERSIONS[v].max,mount:P.defaultMount(v,P.VERSIONS[v].max),pref:'fast',avoid:new Set()};let r=w.route(S,G,o)||w.route(S,G,{...o,brave:true});if(!r)f.push(G.name+'@'+w.where(G));else if(r.time>3600)f.push(G.name+' '+(r.time/60|0)+'m')}console.log('reach',v,side,f.length?f.length+' problems: '+f.slice(0,60).join('; '):'all ok')}}
console.log(bad?bad+' FAILED':'route checks passed');process.exit(bad?1:0)}
