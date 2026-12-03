// Frozen: calendar-month blocks, resampled with replacement, 20000 draws, seed 1; stat = avg R per trade.
const fs=require('fs');
const L=fs.readFileSync(process.argv[2],'utf8').trim().split(/\r?\n/);const h=L[0].split(',');
const T=L.slice(1).map(l=>Object.fromEntries(l.split(',').map((v,i)=>[h[i],v])));T.forEach(t=>t.R=+t.R);
let s=1;const rnd=()=>{s=(s+0x6D2B79F5)|0;let x=Math.imul(s^s>>>15,1|s);x^=x+Math.imul(x^x>>>7,61|x);return((x^x>>>14)>>>0)/4294967296};
const months=[...new Set(T.map(t=>t.tExit.slice(0,7)))].sort();
function run(label,f){const S=T.filter(f);const M=months.map(m=>{const a=S.filter(t=>t.tExit.startsWith(m));return[a.reduce((p,t)=>p+t.R,0),a.length]});
 const out=[];for(let i=0;i<20000;i++){let r=0,n=0;for(let k=0;k<M.length;k++){const b=M[rnd()*M.length|0];r+=b[0];n+=b[1]}out.push(r/n)}
 out.sort((a,b)=>a-b);const tot=S.reduce((p,t)=>p+t.R,0);const sorted=S.map(t=>t.R).sort((a,b)=>b-a);
 const ex=k=>(tot-sorted.slice(0,k).reduce((a,b)=>a+b,0)).toFixed(0);
 console.log(label.padEnd(18),'n',S.length,'R',tot.toFixed(0),'avg',(tot/S.length).toFixed(2),'90%',out[1000].toFixed(2),'to',out[19000].toFixed(2),'P(<=0)',(100*out.filter(v=>v<=0).length/20000).toFixed(2)+'%','ex3',ex(3),'ex10',ex(10),'exTop5pct',ex(Math.ceil(S.length*.05)))}
for(const z of [false,true]){console.log(z?'-- without ZEC':'-- all coins');for(const b of ['bbcore','icore','tcore',null])run(b||'all',t=>(!b||t.bot===b)&&(!z||t.coin!=='ZEC'));}
console.log('months',months.length);
