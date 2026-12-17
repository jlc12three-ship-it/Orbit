// Motion is sampled in absolute time. Interpolation is C2 at cue boundaries.
// The eight-second seam returns to the authored pose with zero velocity.
// The spin of a node is its local anatomical axis and angular budget, in degrees.
function orbitMotionAngles(i,seconds,amount,fit,clip='life'){
 const node=fit?.nodes?.[i];
 if(!node||node.parent<0||!Number.isFinite(seconds)||!Number.isFinite(amount)||amount<=0||
    !node.spin?.some(Boolean))return [0,0,0];
 const t=((seconds%8)+8)%8;
 if(t===0)return [0,0,0];
 const smooth=x=>x<=0?0:x>=1?1:x*x*x*(10+x*(6*x-15));
 const gate=smooth(t/.75)*smooth((8-t)/.82);
 // Rise, stay, settle. Delay is local, so an ear or a feather follows its parent.
 const beat=(a,b,c,d,delay=0)=>smooth((t-a-delay)/(b-a))*smooth((d+delay-t)/(d-c));
 const label=node.label.toLowerCase(),second=label.endsWith(' b'),partner=label.startsWith('wolf ');
 const phase=node.phase||0,scan=clip==='look',stretch=clip==='stretch',calm=clip==='calm';
 const theta=Math.PI*t/4;
 const pulse=Math.sin(2*theta-phase*.45)+.14*Math.sin(4*theta+.2-phase*.43);
 const lift=beat(2.32,3.54,3.85,5.55);
 const emphasis=calm?0:stretch?1.1:scan?.55:1;
 // Keep a linear low end on Amount and compress the upper range to limit
 // distortion on a tightly fused sculpt.
 const gain=amount<=.32?amount/.32:1+.56*Math.tanh((amount-.32)*2.35);
 // Angular excursions differ with the available clearance. Folded wings
 // have a short hinge and sit flat against the feet. Raised arms leave a
 // narrow transition beside the face. Use lower local budgets on both.
 const folded=fit.key==='folded'||fit.key==='young';
 const scale=gain*gate;
 let [x,y,z]=node.spin;
 const amplify=f=>{x*=f;y*=f;z*=f;};
 if(calm)amplify(.34*pulse);
 else if(/head|neck/.test(label)){
  const neck=label.includes('neck');
  const delay=(neck?.14:0)+(second?1.28:partner?.84:0);
  const a=beat(.46,1.46,2.01,3.44,delay),b=beat(3.94,5.04,5.56,6.93,delay*.46);
  const start=beat(.1,.47,.49,.94,delay);
  const glance=(a-.73*b-.105*start)*(scan?1.45:stretch?.63:1);
  const nod=beat(1.81,2.31,2.38,2.94,delay)-.8*beat(3.12,3.92,4.16,5.36,delay*.52);
  const hint=(second?-.22:.24)*pulse;
  const side=Math.sign(z)||1;
  // Yaw is shared by neck and skull. Preserve the fitted pitch/roll direction.
  const yaw=neck?(fit.key==='animal'?2.25:1.72):partner?4.6:fit.key==='curl'?2.7:fit.key==='animal'?4.6:5.7;
  x*=.37*pulse+.85*nod+.42*glance;
  y*=.36*pulse+.85*nod+.59*glance;
  z=side*yaw*glance+z*hint;
  const clearance=folded?.40:fit.key==='reach'?.36:fit.key==='stance'?.57:
   fit.key==='animal'?.72:fit.key==='saddle'?.67:fit.key==='double'?.87:.89;
  amplify(clearance);
 }else if(/wing|feather/.test(label)){
  const tip=label.includes('feather'),d=(second?.09:0)+(tip?.22:0);
  const open=beat(2.17,3.59,3.97,5.29,d)-.20*beat(1.62,2.15,2.23,2.94,d)
    -.155*beat(4.52,5.28,5.40,6.09,d)+.071*beat(5.39,5.96,6.04,6.60,d);
  const span=folded?1.26:tip?2.16:2.87;
  amplify(.29*pulse+(folded?1:-1)*span*open*(stretch?1.42:emphasis));
 }else if(label.startsWith('ear')){
  const d=second?.28:0;
  const flick=beat(.64,.82,.88,1.24,d)-.26*beat(1,1.22,1.23,1.46,d)
    +(second?1:.24)*beat(4.94,5.13,5.19,5.59,d);
  amplify(.17*pulse+1.75*flick);
 }else if(/tail|coil|turn|loop|tip|stinger/.test(label)){
  const wave=Math.sin(2*theta-.84*phase-.16)+.18*Math.sin(4*theta-phase);
  const sweep=beat(3.27,4.42,4.58,5.55,phase*.24)-.70*beat(4.82,5.64,5.72,6.79,phase*.24);
  amplify((fit.key==='curl'?.59:fit.key==='animal'?.54:fit.key==='feline'?.78:1.08)*(.77*wave+1.1*sweep)*(stretch?1.36:scan?.69:1));
 }else if(/chest|rib|spine|barrel|torso|mantle|carapace/.test(label)){
  const raise=partner?beat(1.17,2.38,2.70,3.97):lift;
  amplify((.69*pulse+1.04*raise*emphasis)*(fit.key==='animal'?.64:fit.key==='reach'?.84:1));
 }else{
  // Zero-spin props, hands and support joints were excluded above. They still
  // inherit parent transforms, keeping grips with the forearm.
  const reach=beat(2.18,3.68,3.90,5.55,(second?.14:0)+phase*.23);
  amplify(.41*pulse+reach*emphasis*(stretch?2.65:1.53));
 }
 const angles=[x,y,z];
 return fit.axes.map((_,j)=>fit.axes.reduce((s,axis,k)=>s+axis[j]*angles[k],0)*scale);
}
module.exports={orbitMotionAngles};
