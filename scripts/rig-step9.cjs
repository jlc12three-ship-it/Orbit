'use strict';

// A support can move only when the existing packed weights carry real sole
// geometry. Select the articulation once from the actual rest mesh. The
// previous skin and the indices used by ordinary planted motion stay intact.
function orbitPlanStep9(fit,binding,points){
 const skip=reason=>({mode:'balance',enabled:false,reason,events:[]});
 const lower=fit?.lower;
 if(!lower?.legs?.length)return skip('No leg chains fitted.');
 if(lower.legs.length<4)return skip('Two feet kept down for balance.');
 if(lower.floor>.001)return skip('The base stays attached. Weight shift only.');
 const {rest,owners,weights}=binding||{},H=fit.size[2];
 if(!rest?.length||rest.length%9||!weights||!owners||!points||!(H>0))return skip('No usable contact mesh.');
 const {axes,origin}=fit,up=axes[2],front=fit.key==='saddle'?axes[0].map(v=>-v):axes[1];
 const side=fit.key==='saddle'?axes[1]:axes[0];
 const dot=(p,o,d)=>((p[0]-o[0])*d[0]+(p[1]-o[1])*d[1]+(p[2]-o[2])*d[2])/H;
 const dist=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])/H;
 const map=new Map(),toes=new Set();
 const candidates=[];
 for(const [leg,L] of lower.legs.entries()){
  const [h,k,c,f]=[L.hip,L.knee,L.ankle,L.foot].map(i=>points[i]);
  if(![h,k,c,f].every(v=>v?.length===3&&v.every(Number.isFinite)))return skip('Incomplete leg guides.');
  const a=dist(h,k),b=dist(k,c),d=dist(h,c);
  const toe=points[L.toe];
  const lever=toe?dot(toe,f,front):0;
  const v={leg,f,lever,a,b,slack:a+b-d,x:dot(f,origin,side),y:dot(f,origin,front),core:0,points:0,
   toeCore:0,toeRadius:0,toeMin:Infinity,gradient:0,hinge:0,minX:Infinity,maxX:-Infinity,minY:Infinity,maxY:-Infinity};
  candidates.push(v);
  for(const idx of [L.ankle,L.foot,L.toe,L.heel])if(idx>=0)map.set(idx,leg);
  if(L.toe>=0)toes.add(L.toe);
 }
 const n=candidates.length,shares=new Float64Array(3*n),digits=new Float64Array(3*n);
 const pos=Array.from({length:3},()=>[0,0,0]);
 // Inspect every triangle incident to an ankle or foot. Ground and ankle
 // sometimes share a packed slot in the A6 stationary skin. A jump in their
 // relative weights along even one short edge vetoes translating the ankle.
 for(let t=0;t<rest.length/9;t++){
  let active=0;
  for(let i=0;i<3;i++){
   const v=t*3+i,p=pos[i],ix=v*3;
   p[0]=rest[ix];p[1]=rest[ix+1];p[2]=rest[ix+2];
   for(let m=v*4;m<v*4+4;m++){
    const w=weights[m];if(!(w>0))continue;
    const j=owners[m],l=map.get(j);if(l===undefined)continue;
    active|=1<<l;shares[n*i+l]+=w;
    if(toes.has(j))digits[n*i+l]+=w;
   }
  }
  if(!active)continue;
  for(let l=0;l<n;l++)if(active&(1<<l)){
   const q=candidates[l];
   for(let i=0;i<3;i++){
    const a=i*n+l,b=(i+1)%3*n+l,p=pos[i],r=pos[(i+1)%3];
    const len=Math.max(.00004,dist(p,r));
    q.gradient=Math.max(q.gradient,Math.abs(shares[a]-shares[b])/len);
    if(digits[a]||digits[b]){
     q.hinge=Math.max(q.hinge,Math.abs(digits[a]-digits[b])*Math.max(dist(p,q.f),dist(r,q.f))/len);
    }
    if(shares[a]>.02&&dot(p,origin,up)<.005){
     q.points++;
     const u=dot(p,q.f,front);
     if(digits[a]>.005){
      q.toeMin=Math.min(q.toeMin,u);
      if(digits[a]>.85){q.toeCore++;q.toeRadius=Math.max(q.toeRadius,u);}
     }
     if(shares[a]>.94){
      q.core++;
      const x=dot(p,q.f,side);
      q.minX=Math.min(q.minX,x);q.maxX=Math.max(q.maxX,x);
      q.minY=Math.min(q.minY,u);q.maxY=Math.max(q.maxY,u);
     }
    }
   }
  }
  shares.fill(0);digits.fill(0);
 }
 const enough=q=>q.core>=12&&q.core>=q.points*.40&&q.maxX-q.minX>.008&&q.maxY-q.minY>.008;
 if(candidates.some(q=>!enough(q)))return skip('Unclear sole contact. Weight shift only.');
 const meanX=candidates.reduce((s,q)=>s+q.x,0)/n,meanY=candidates.reduce((s,q)=>s+q.y,0)/n;
 const centre=points[0],cx=dot(centre,origin,side),cy=dot(centre,origin,front);
 // Require support on both sides and in front and behind the trunk.
 // Check the projection against the feet that remain down. Their contact
 // widths allow for a trunk close to the diagonal of a quadruped stance.
 const supports=q=>{
  const fixed=candidates.filter(x=>x!==q);
  if(!fixed.some(v=>v.x<meanX)||!fixed.some(v=>v.x>meanX)||
     !fixed.some(v=>v.y<meanY)||!fixed.some(v=>v.y>meanY))return false;
  const x=.64*meanX+.36*cx,y=.64*meanY+.36*cy;
  for(let i=0;i<fixed.length;i++)for(let j=i+1;j<fixed.length;j++){
   const a=fixed[i],b=fixed[j],dx=b.x-a.x,dy=b.y-a.y;
   const cross=(u,v)=>dx*(v-a.y)-dy*(u-a.x);
   const d=cross(x,y),sign=Math.sign(d);
   if(fixed.every(f=>cross(f.x,f.y)*sign<=1e-8)){
    const allowance=Math.abs(dy)*(a.maxX-a.minX)+Math.abs(dx)*(a.maxY-a.minY);
    if(Math.abs(d)>.39*allowance)return false;
   }
  }
  return true;
 };
 const full=[],roll=[];
 for(const q of candidates){
  if(!supports(q))continue;
  const lift=Math.min(.023*(q.a+q.b),.050*Math.min(q.a,q.b),.126/Math.max(1,q.gradient),.58*q.slack);
  if(lift>.0035)full.push({...q,lift});
  if(q.toeCore>=9&&q.toeMin>=0&&q.lever>.004&&q.toeRadius>.008){
   const angle=Math.min(.132,.205/Math.max(.1,q.hinge),.010/q.toeRadius);
   if(angle>.035)roll.push({...q,angle,lift:q.lever*Math.sin(angle)});
  }
 }
 const mode=full.length?'step':roll.length?'toe':null;
 if(!mode)return skip('Tight foot binding. Weight shift only.');
 const pool=full.length?full:roll;
 const rank=q=>(q.y>meanY?2:0)+(q.x<meanX?.25:0)+Math.min(1,q.lift*97);
 pool.sort((a,b)=>rank(b)-rank(a));
 const first=pool[0],second=mode==='step'?first:pool.find(v=>(v.x-meanX)*(first.x-meanX)<0)||first;
 const events=[first,second].map((q,index)=>{
  const peak=index?15.5:5.5;
  return {leg:q.leg,mode,start:peak-.75,peak,end:peak+.75,lift:q.lift,advance:mode==='step'?(index?-1:1)*q.lift*.70:0,
   angle:q.angle||0,side:Math.sign(q.x-meanX),front:Math.sign(q.y-meanY),soleCorners:q.core,
   gradient:q.gradient,hinge:q.hinge};
 });
 return {mode,enabled:true,reason:mode==='step'?'One paw steps forward, then returns.':'Toe lift with heel and ankle anchored.',events};
}
// Quintic ramps have zero velocity and acceleration at both ends. The
// horizontal move starts after take-off and ends before touchdown. It stays
// constant until a separate return arc, so no stance-phase sliding occurs.
function orbitSampleStep9(plan,seconds,amplitude){
 if(!plan?.enabled||!Number.isFinite(seconds)||!(amplitude>0))return null;
 const t=(seconds%24+24)%24,scale=Math.min(1,amplitude);
 const ease=x=>x<=0?0:x>=1?1:x*x*x*(10+x*(6*x-15));
 let travel=0;let step=null;
 for(const e of plan.events){
  const along=(t-e.start)/(e.end-e.start);
  travel+=e.advance*ease((along-.15)/.70);
  if(t<e.start-.94||t>e.end+.85)continue;
  const lift=ease((t-e.start)/(e.peak-e.start))*ease((e.end-t)/(e.end-e.peak));
  const brace=ease((t-e.start+.94)/.86)*ease((e.end+.85-t)/.89)*scale;
  step={mode:e.mode,leg:e.leg,rise:e.lift*scale*lift,angle:e.angle*scale*lift,
   side:-e.side*brace,forward:-e.front*brace,brace};
 }
 if(!step&&travel)step={mode:'step',leg:plan.events[0].leg,rise:0,angle:0,side:0,forward:0,brace:0};
 if(step)step.travel=travel*scale;
 return step;
}
module.exports={orbitPlanStep9,orbitSampleStep9};
