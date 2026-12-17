'use strict';
// Response times use relative lengths in the fitted frame. A longer neck
// and a larger radius about the head pivot take longer to turn. No STL
// units, source names or absolute orientations enter the timing estimate.
function orbitTempo10(plan){
 const traits=plan?.traits;
 if(!traits)return 1;
 const lever=Number.isFinite(traits.lever)?traits.lever:.14;
 const reach=Number.isFinite(traits.reach)?traits.reach:.1;
 const weight=Number.isFinite(traits.headShare)?traits.headShare:.065;
 const lead=plan.kind==='cat'||plan.kind==='scorpion'?.05:0;
 return Math.max(.94,Math.min(1.12,1+.34*(lever-.14)+.21*(reach-.1)+.22*(weight-.065)-lead));
}

// Exact, causal integration over a held target. The velocity kernel is
// proportional to (1-z^2)(1-z^6) on [-1,1]. It has a broader crest than
// minimum-jerk easing and vanishes with its first derivative at both ends.
// No per-frame state is required for playback, seeking or GLB baking.
function orbitSample10(events,time,delay=0,loop=false,tempo=1){
 const zero={x:0,y:0,look:0,shock:0,release:0};
 if(!events?.length||!Number.isFinite(time)||!Number.isFinite(delay))return zero;
 const t=loop?((time%24)+24)%24:time;
 const now=t-Math.max(0,delay);
 if(now<0)return zero;
 const scale=Number.isFinite(tempo)?Math.max(.94,Math.min(1.12,tempo)):1;
 const ease=u=>{
  if(u<=0)return 0;
  if(u>=1)return 1;
  const z=2*u-1,s=z*z;
  return Math.max(0,Math.min(1,.5+.7875*z*(1-s/3-s*s*s*(1/7-s/9))));
 };
 const fade=loop?ease((24-t)/1.12):1;
 let lo=0,hi=events.length;
 while(lo<hi){
  const m=(lo+hi)>>1;
  if(events[m].time<=now)lo=m+1;else hi=m;
 }
 let x=0,y=0,look=0,shock=0,release=0,next=Infinity;
 for(let i=lo-1;i>=0;i--){
  const e=events[i],age=(now-e.time)/scale;
  if(age>=2.64)break;
  if(e.shock){
   // An impulse has a brisk onset and a longer tail. An overlapping
   // opposite lobe absorbs the return through neutral. Both lobes are
   // compact, so a late joint still fits in four seconds of live history.
   if(age<2.07){
    const a=age/.69,b=(3-a)*.5,c=a*b*b;
    shock+=(1-shock)*c*c*c;
   }
   if(age>.56){
    const q=(age-.56)/2.08,h=4*q*(1-q);
    release+=(1-release)*h*h*h;
   }
  }else{
   const end=Math.min(e.time+1.12*scale,next);
   const w=ease(age/1.07)-ease(((now-end)/scale)/1.07);
   x+=w*e.x;y+=w*e.y;look+=w;
   next=e.time;
  }
 }
 look=Math.min(1,Math.max(0,look));
 const clamp=v=>Math.min(look,Math.max(-look,v))*fade;
 return {x:clamp(x),y:clamp(y),look:look*fade,shock:Math.min(1,shock)*fade,release:Math.min(1,release)*fade};
}
module.exports={orbitTempo10,orbitSample10};
