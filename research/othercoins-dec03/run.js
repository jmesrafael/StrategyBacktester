'use strict';
const fs=require('fs'),path=require('path'),S=require('../replace-nov25/sim');
const CJ=require('../../candles/coins.json');const ALL=[...new Set([...CJ.bots,...CJ.extra,...CJ.history])];
const LIVE={bbcore:['SOL','ZEC','NEAR','ADA','GALA','ARB'],icore:['SOL','ZEC','NEAR','ADA','GALA','ETH'],tcore:['SOL','ZEC','NEAR','ADA','GALA','ETH','SUI','ARB']};
const KIND={bbcore:['bbT',1.05],icore:['ic',1],tcore:['tc',1]},ANY=new Set(Object.values(LIVE).flat());
const Y24=Date.UTC(2024,0,1)/1000,Y20=Date.UTC(2020,0,1)/1000,iso=t=>new Date(t*1000).toISOString();
const trades=(b,c,cost)=>S.coinTrades(S.real(c),KIND[b][0],{mult:KIND[b][1],cost}).map(t=>({...t,v:t.w*t.R}));
if(process.argv[2]==='parity'){
 const L=fs.readFileSync(path.join(__dirname,'../../bot-tester/out/cur-2024/trades.csv'),'utf8').trim().split(/\r?\n/),h=L[0].split(',');
 const BT=L.slice(1).map(l=>Object.fromEntries(l.split(',').map((v,i)=>[h[i],v])));
 for(const b in LIVE){const mine=new Map();for(const c of LIVE[b])for(const t of trades(b,c,1))if(t.t>=Y24)mine.set(c+' '+iso(t.t).slice(0,16).replace('T',' ')+' '+t.dir,t);
  const bt=BT.filter(x=>x.bot===b&&Date.parse(x.t.replace(' ','T')+'Z')/1000<S.END-30*86400);let n=0,d=0,a=0,m=0;
  for(const x of bt){const t=mine.get(x.coin+' '+x.t+' '+x.dir);if(t){n++;d+=Math.abs(t.R-x.R);a+=+x.R;m+=t.R}}
  console.log(b,'bot trades',bt.length,'matched',(100*n/bt.length).toFixed(1)+'%','mean |R diff|',(d/n).toFixed(3),'matched R bot',a.toFixed(0),'engine',m.toFixed(0));}
 process.exit(0);
}
const coins=ALL.filter(c=>!ANY.has(c));
function boot(T){let s=1;const rnd=()=>{s=(s+0x6D2B79F5)|0;let x=Math.imul(s^s>>>15,1|s);x^=x+Math.imul(x^x>>>7,61|x);return((x^x>>>14)>>>0)/4294967296};
 const M=new Map();for(const t of T){const k=iso(t.tExit-1).slice(0,7),m=M.get(k)||M.set(k,[0,0]).get(k);m[0]+=t.v;m[1]++}
 const A=[...M.keys()].sort().map(k=>M.get(k)),o=[];for(let i=0;i<20000;i++){let r=0,n=0;for(let k=0;k<A.length;k++){const b=A[rnd()*A.length|0];r+=b[0];n+=b[1]}o.push(r/n)}o.sort((a,b)=>a-b);return[o[1000],o[19000]];}
const avg=T=>T.length?T.reduce((p,t)=>p+t.v,0)/T.length:0;
for(const cost of [1,2])for(const b in LIVE){
 const all=[],per=[],skipped=[];for(const c of coins){try{const T=trades(b,c,cost).filter(t=>t.t>=Y20);all.push(...T);const n=T.filter(t=>t.t>=Y24);if(n.length>=20)per.push(avg(n))}catch(e){skipped.push(c+': '+e.message)}}
 const N=all.filter(t=>t.t>=Y24),[lo,hi]=boot(N),live=LIVE[b].flatMap(c=>trades(b,c,cost)).filter(t=>t.t>=Y24);
 const years=[2024,2025,2026].map(y=>y+' '+avg(N.filter(t=>iso(t.t).startsWith(y))).toFixed(3)).join(' | ');
 console.log(`${cost}x ${b} coins ${per.length}/${coins.length} trades ${N.length} avgR ${avg(N).toFixed(3)} 90% ${lo.toFixed(3)} to ${hi.toFixed(3)} ${lo>0?'PASS':'FAIL'} | ${years} | coins positive ${(100*per.filter(v=>v>0).length/per.length).toFixed(0)}% | 2020-23 ${avg(all.filter(t=>t.t<Y24)).toFixed(3)} | live coins ${avg(live).toFixed(3)} (n ${live.length})${skipped.length?' | skipped '+skipped.join('; '):''}`);
}
