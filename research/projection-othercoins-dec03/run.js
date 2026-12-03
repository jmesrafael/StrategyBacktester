// 12-month TRI-CORE projection if the edge is only as large as on untraded coins. Same model as ../tricore-30k-dec01/realism.js.
'use strict';
const R=require('../tricore-30k-dec01/realism.js'),{days,mx,QRATIO,FILLS,START,PHP,W}=R;
// MEXC/Binance volume files are not on this PC: use the ratios printed in ../tricore-30k-dec01/REPORT.md
const LIB=require('../../candles/candles.js'),RATIO={ADA:.24,ZEC:.58,SOL:.55,NEAR:.18,GALA:.15,ARB:.30,ETH:.24,SUI:.38},END=Date.UTC(2026,10,30)/1000,avg=a=>a.reduce((p,v)=>p+v,0)/a.length;
const ks=Object.entries(RATIO).map(([c,r])=>{const by=new Map();for(const k of LIB.load(c,'4h').filter(k=>k[0]>END-90*86400&&k[0]<END)){const d=Math.floor(k[0]/86400),x=by.get(d)||{u:0,c:0};x.u+=k[5]*k[4];x.c=k[4];by.set(d,x)}const D=[...by.values()],g=D.slice(1).map((x,i)=>Math.log(x.c/D[i].c)),mu=avg(g);return Math.sqrt(g.reduce((p,v)=>p+(v-mu)**2,0)/(g.length-1))/Math.sqrt(avg(D.map(x=>x.u))*r)}).sort((a,b)=>a-b),KAPPA=ks[ks.length>>1];
const tier=u=>u>=1000?0.015:u>=500?0.02:0.025,tau=p=>Object.keys(W).reduce((s,b)=>s+W[b]*tier(W[b]*p),0);
const cost=(eq,T)=>{const q=QRATIO*(T/0.015),s=Math.max(0.0002,KAPPA*Math.sqrt(q*eq));return FILLS*q*(s-0.0002)};
// share kept per case = earnings-weighted (as in realism.js); other-coin ratios from ../othercoins-dec03/RESULTS.md
const trades=require('../tricore-30k-dec01/out/nocap-flat_2020-01-01_2026-11-30.json').trades,E={};for(const b in W)E[b]=W[b]*trades.filter(t=>t.bot===b).reduce((s,t)=>s+t.R,0);
const keep=k=>Object.keys(W).reduce((s,b)=>s+E[b]*k[b],0)/Object.values(E).reduce((a,b)=>a+b,0);
const CASES=[['Past repeats',1],['Old planning case',R.CASE.plan.K],['Like other coins',keep({bbcore:.113/.361,icore:.072/.867,tcore:.098/.860})],['Other coins, 2x costs',keep({bbcore:.081/.361,icore:.038/.867,tcore:.066/.860})],['No edge',0]];
function rng(seed){return()=>{seed|=0;seed=(seed+0x6d2b79f5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}
function boot(K,m,pool=days,mean=mx,seed=20261201){const rand=rng(seed),n=pool.length,X=pool.map(d=>d.x-mean*(1-K)),end=[],net=[],dd=[];
 for(let p=0;p<20000;p++){let eq=START/PHP,peak=eq,hi=eq,f=0,at=0,left=0,v=START,H=START,prev=eq;
  for(let d=1;d<=365;d++){if(!left){at=Math.floor(rand()*n);left=30}const T=m*tau(peak);prev=eq;eq*=Math.max(.01,1+T*X[at]-cost(eq,T));at=(at+1)%n;left--;
   v*=eq/prev;if(d%61===0||d===365){v-=0.2*Math.max(0,v-H);H=Math.max(H,v)}
   peak=Math.max(peak,eq);if(eq>hi)hi=eq;else f=Math.max(f,1-eq/hi)}
  end.push(eq*PHP);net.push(v);dd.push(f)}
 const s=a=>[...a].sort((x,y)=>x-y),q=(a,p)=>s(a)[Math.floor(p*a.length)],sh=(a,g)=>a.filter(g).length/a.length;
 return{p:[.1,.25,.5,.75,.9].map(x=>q(end,x)),net:[.1,.5,.9].map(x=>q(net,x)),lose:sh(end,v=>v<START),half:sh(end,v=>v<START/2),dd30:sh(dd,v=>v>=.3),dd50:sh(dd,v=>v>=.5)}}
const pc=v=>Math.round(100*v)+'%',n=v=>Math.round(v).toLocaleString('en-US');
const check=boot(1,1);console.log('model check p50',n(check.p[2]),'vs Dec 1 report','169,594 (loss 6%, fall50 36%) got loss',pc(check.lose),pc(check.half),pc(check.dd50));
for(const m of [1,0.7]){console.log(`\n## Risk ${(2.5*m).toFixed(2)}% per trade\n| Case | Keeps | Bad (1 in 10) | Lower quarter | Middle | Upper quarter | Good (1 in 10) | Loss | Below half | Fall 30% | Fall 50% | Investor after fee: bad / middle / good |\n|---|---|---|---|---|---|---|---|---|---|---|---|`);
 for(const[name,K]of CASES){const b=boot(K,m);console.log(`| ${name} | ${pc(K)} | ${b.p.map(n).join(' | ')} | ${pc(b.lose)} | ${pc(b.half)} | ${pc(b.dd30)} | ${pc(b.dd50)} | ${b.net.map(n).join(' / ')} |`)}}
const early=days.filter(d=>d.t<=Date.UTC(2024,0,1)/1000),me=early.reduce((s,d)=>s+d.x,0)/early.length,c=boot(1,1,early,me);console.log('\npast check: from 2020-23 only, 10/50/90:',n(c.p[0]),n(c.p[2]),n(c.p[4]));
