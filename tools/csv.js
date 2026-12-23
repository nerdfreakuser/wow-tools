const fs=require('fs');module.exports=(v,t)=>{let s;try{s=fs.readFileSync((process.env.DL||'dl')+`/${v}/${t}.csv`,'utf8')}catch{return[]}
const rows=[];let r=[],c='',q=0;for(let i=0;i<s.length;i++){const h=s[i];if(q){if(h=='"'){if(s[i+1]=='"'){c+='"';i++}else q=0}else c+=h}else if(h=='"')q=1;else if(h==','){r.push(c);c=''}else if(h=='\n'){r.push(c.replace(/\r$/,''));rows.push(r);r=[];c=''}else c+=h}
if(c||r.length){r.push(c);rows.push(r)}const H=rows.shift();return rows.filter(r=>r.length==H.length).map(r=>Object.fromEntries(H.map((h,i)=>[h,r[i]!==''&&!isNaN(r[i])?+r[i]:r[i]])))}
