// Makes herbs.html from the original guide (node tools/make-herbs.js ../herbalism-guide.html).
// The public copy swaps exact spawn counts for plain words and a coarse four-step scale.
const fs=require('fs'),path=require('path');let s=fs.readFileSync(process.argv[2],'utf8');
const rep=(a,b)=>{if(!s.includes(a))throw Error('not found: '+a.slice(0,70));s=s.replace(a,()=>b)};
const m=s.match(/(id="guide-data">)([\s\S]*?)(<\/script>)/),d=JSON.parse(m[2]);
const q=o=>{for(const k in o||{})if(o[k]!=null)o[k]=o[k]>=150?200:o[k]>=75?100:o[k]>=30?50:15};
d.herbs.forEach(h=>q(h.nodeCounts));d.zones.forEach(z=>q(z.herbNodeCounts));
s=s.replace(m[0],()=>m[1]+JSON.stringify(d,null,0).replace(/</g,'\\u003c').replace(/\},\{/g,'},\n{')+m[3]);
s=s.replace(/^"?nodeCounts and herbNodeCounts.*$/m,x=>x);
rep("function nodes(z,n)","function howMany(c){return c>=200?'very common':c>=100?'common':c>=50?'scattered':'rare'}\nfunction nodes(z,n)");
rep("', '+plural(x.c,'spot')+' mapped here'","', '+howMany(x.c)+' here'");
rep("' It only has about '+plural(R.top.spots,'good spot')+' mapped, so expect","' It has few good spots, so expect");
rep("'Spots mapped'","'How common'");rep("'not counted'):c)","'not known'):howMany(c))");
rep("so many herbs are mapped there","so many herbs grow there");
s=s.replace(/'<b>What “spots mapped” means\.<\/b>[^\n]*?'\];/,()=>"'<b>What “common” means.</b> It is a rough guide to how many places a herb can appear in a zone, checked on '+niceDate(DATA.meta.dateChecked)+'. It does not say how many are up at once.'];");
s=s.replace(/nodeCounts and herbNodeCounts are[^"]*/,'nodeCounts and herbNodeCounts are a coarse scale (15 rare, 50 scattered, 100 common, 200 very common), not real counts.');
// The published route leads, except when the player has outgrown its zone and nothing there is orange any more:
// then a listed zone that suits their level and has a common orange herb goes first.
rep("  var r={mode:'route',bracket:b,","  var orange=function(x,c){return herbsAt(x.zone,s).some(function(y){return y.d.k==='orange'&&(y.c||0)>=c})};\n  if(L!=null&&o[0].fit.k==='easy'&&!orange(o[0],0)){var up=o.findIndex(function(x){return(x.fit.k==='good'||x.fit.k==='easy')&&orange(x,100)});if(up>0)o.unshift(o.splice(up,1)[0])}\n  var r={mode:'route',bracket:b,");
s=s.replace('<body>','<body>\n<script src="nav.js"></script>').replace(/(<title>)[^<]*/,'$1Herb guide for WoW Forever');
s=s.replace('</head>','<link href="https://fonts.googleapis.com/css2?family=Alegreya:wght@700&display=swap" rel="stylesheet">\n</head>');
s=s.replace(/<footer class="dark"><div class="wrap">/,'$&<p>A fan project, not made or endorsed by Blizzard Entertainment.</p>');
fs.writeFileSync(path.join(__dirname,'../herbs.html'),s);console.log('ok',s.length,/spots? mapped/i.test(s));
