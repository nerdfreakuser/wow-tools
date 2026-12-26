// node tools/test-back.js <version> <a|h> [part/parts]: every place that can be reached from the capital must have a way back.
// Retail takes a few minutes in one go, so run it in parts side by side.
const fs=require('fs'),P=require('../engine.js');const [,,v,side,part='0/1']=process.argv,[i0,n]=part.split('/').map(Number);const W=new P.World(v,JSON.parse(fs.readFileSync(`${__dirname}/../data/${v}.json`)));
{const z=require('zlib'),R=__dirname+'/../',Gr=require(R+'paths.js'),c={};W.ground={};for(const f of P.LANDS[v]){const q=R+`ground/${f}.bin`;if(fs.existsSync(q))Object.defineProperty(W.ground,f,{enumerable:true,get:()=>c[f]??=new Gr(z.gunzipSync(fs.readFileSync(q))).as(v)})}}
const C=W.search(side==='a'?'stormwind city':'orgrimmar')[0],o={side,level:P.VERSIONS[v].max,mount:P.defaultMount(v,P.VERSIONS[v].max),pref:'fast',avoid:new Set()};const go=(a,b)=>W.route(a,b,o)||W.route(a,b,{...o,brave:true});const out=[],inn=[];
W.places.forEach((p,i)=>{if(i%n!==i0||p===C)return;const a=go(C,p),b=go(p,C);if(a&&!b)out.push(p.name+'@'+W.where(p));if(!a)inn.push(p.name+'@'+W.where(p))});console.log(v,side,part,'no way out:',out.join('; ')||'-','| no way in:',inn.join('; ')||'-');
process.exit(out.length?1:0);
