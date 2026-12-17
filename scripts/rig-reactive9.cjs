'use strict';
// Each input is a time, two normalised fitted-plane coordinates and an
// impulse bit. There are no screen positions or device identifiers in a rig.
function orbitTape9(value){
 let rows=value;
 if(typeof value==='string'){
  if(value.length>65536)return [];
  try{rows=JSON.parse(value);}catch{return [];}
 }
 if(!Array.isArray(rows))return [];
 const clamp=x=>Math.max(-1,Math.min(1,x));
 const out=[];
 for(const row of rows.slice(0,900)){
  if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite))continue;
  const [time,x,y,q]=row;
  if(time<0||time>=24||(q!==0&&q!==1))continue;
  out.push({time,x:clamp(x),y:clamp(y),shock:q});
 }
 return out.sort((a,b)=>a.time-b.time);
}
function orbitDemo9(){
 const rows=[];
 function look(t,x,y){rows.push([+t.toFixed(3),+x.toFixed(4),+y.toFixed(4),0]);}
 function sweep(t0,t1,x0,y0,x1,y1){
  const n=Math.ceil((t1-t0)*10);
  for(let j=0;j<=n;j++){
   const u=j/n,q=.5-.5*Math.cos(Math.PI*u);
   look(t0+u*(t1-t0),x0+(x1-x0)*q,y0+(y1-y0)*q);
  }
 }
 look(.96,-.84,.58);look(1.74,-.88,.54);look(2.39,-.91,.57);
 sweep(2.8,4.7,-.91,.57,.94,.24);look(5.15,.92,.22);
 rows.push([7.4,0,0,1]);
 look(9.94,-.79,-.65);look(10.73,-.83,-.58);look(11.49,-.81,-.55);
 sweep(12.03,14.32,-.81,-.55,.89,.63);look(14.95,.91,.6);
 rows.push([16.9,0,0,1]);
 look(19.17,-.96,.39);look(19.96,-.86,.6);look(20.67,-.78,.46);
 return orbitTape9(rows);
}
// Convolve piecewise constant targets with a compact smooth kernel.
// Absolute sampling gives the same reaction on scrub, reload and export.
function orbitSample9(events,time,delay=0,loop=true){
 const zero={x:0,y:0,look:0,shock:0,release:0};
 if(!events?.length||!Number.isFinite(time))return zero;
 const t=loop?((time%24)+24)%24:time;
 const now=t-delay;
 const ease=q=>q<=0?0:q>=1?1:q*q*q*(10+q*(-15+6*q));
 if(now<0)return zero;
 const fade=loop?ease((24-t)/.85):1;
 let j=events.length-1,x=0,y=0,look=0,shock=0,release=0,next=Infinity;
 let lo=0,hi=events.length;
 while(lo<hi){
  const m=(lo+hi)>>1;
  if(events[m].time<=now)lo=m+1;else hi=m;
 }
 for(j=lo-1;j>=0;j--){
  const e=events[j],a=now-e.time;
  if(a>2.45)break;
  if(e.shock){
   const pulse=ease(a/.475)*(1-ease((a-.475)/.965));
   const settle=ease((a-.72)/.67)*(1-ease((a-1.39)/.96));
   shock+=pulse*(1-shock);release+=settle*(1-release);
  }else{
   const stop=Math.min(e.time+.98,next);
   const q=ease(a/.815)-ease((now-stop)/.815);
   x+=e.x*q;y+=e.y*q;look+=q;
   next=e.time;
  }
 }
 return {x:x*fade,y:y*fade,look:Math.min(1,look)*fade,shock:shock*fade,release:release*fade};
}
// The fitted plane can be left or right handed. Derive a physical
// rightward turn from the actual forward vector and up axis in model space.
function orbitBasis9(fit,plan){
 const {axes,size,nodes}=fit;
 const normal=v=>{const d=Math.hypot(...v)||1;return v.map(x=>x/d);};
 const up=normal(axes[2]),head=nodes[plan.head],root=nodes[0];
 let dx=0,dy=0;
 if(head){
  const p=head.centre||head.pivot;
  dx=(p[0]-root.pivot[0])*size[0];
  dy=(p[1]-root.pivot[1])*size[1];
 }
 if(Math.hypot(dx,dy)<.085*size[2]){
  const neck=nodes[plan.neck];
  if(head&&neck){dx=(head.pivot[0]-neck.pivot[0])*size[0];dy=(head.pivot[1]-neck.pivot[1])*size[1];}
  if(Math.hypot(dx,dy)<.04*size[2]){dx=0;dy=-1;}
 }
 const forward=normal(axes[0].map((x,j)=>dx*x+dy*axes[1][j]));
 const side=normal(forward.map((v,j)=>forward[(j+1)%3]*up[(j+2)%3]-forward[(j+2)%3]*up[(j+1)%3]));
 return {side,forward,up};
}
// Camera-space derivatives of the two tracking axes. A side view can
// hide one axis. Limit the correction along directions with low visibility.
function orbitProject9(x,y,right,up,scale){
 const project=v=>{
  const n=Math.hypot(...v);
  if(n<1e-9)return 0;
  return Math.tanh(2.7*(v[0]*x+v[1]*y)/(n*scale))*Math.min(1,n/(scale*.24));
 };
 return [project(right),project(up)];
}
function orbitReactAngles9(fit,plan,basis,limits,i,angles,input,amount,follow=1){
 const n=fit.nodes[i];if(!n)return angles;
 const label=n.label.toLowerCase();
 if(!input||!(amount>0)||!n.spin?.some(Boolean)||n.parent<0||n.trim)return angles;
 const {x,y,look,shock,release}=input;
 if(!(look||shock||release))return angles;
 const s=n.spin,{kind}=plan,side=label.endsWith(' b')?-1:1;
 const neck=label==='neck',head=/head/.test(label);
 const alert=shock-.30*release;
 const gain=(amount<=.32?amount/.32:1+.34*Math.tanh((amount-.32)*2.3))*(limits[i]?.gain??1);
 let retain=1,yaw=0,pitch=0,bank=0,pulse=0;
 if(head||neck){
  const arc=kind==='wing'?2.85:kind==='high'?3.95:kind==='low'?2.65:kind==='reach'?2.68:
   kind==='biped'?3.72:kind==='dual'?3.12:kind==='radial'?1.05:kind==='cloth'?2.28:kind==='coil'?2.55:
   kind==='cat'?4.75:kind==='quad'?3.53:3.45;
  const range=neck?Math.min(1.46,1.72-1.5*Math.min(.74,plan.traits.reach)):arc;
  const lever=Math.max(.66,Math.min(1.04,1.13-plan.roles[i].radius*.8));
  // Shallow bends next to fixed clothing and supports preserve the
  // skin envelope. A long neck shares a small rotation over two hinges.
  const restraint=kind==='wing'?.475:kind==='biped'?.63:kind==='reach'?.69:
   kind==='dual'?.81:kind==='upright'?.75:kind==='cloth'?.70:kind==='quad'?.79:
   kind==='high'?.82:kind==='low'?.84:kind==='cat'?.91:.89;
  const factor=range*lever*restraint;
  retain=1-.78*look-.24*shock*(1-look);
  yaw=-factor*x;
  pitch=factor*((kind==='wing'?.30:.49)*y+.32*alert);
  bank=(neck?.08:.22)*x*restraint;
 }else if(/chest|rib cage|spine|torso|mantle|barrel|carapace/.test(label)){
  const torso=kind==='wing'?.46:plan.feet===2?.64:kind==='radial'?.68:.78;
  yaw=-.41*x*torso;pitch=(.21*y+.37*alert)*torso;bank=.2*x*torso;retain=1-.18*look;
 }else if(/^ear/.test(label))pulse=(.34*side*x+.3*y+.77*alert)*follow;
 else if(/wing|feather/.test(label))pulse=(.26*side*x+.87*alert)*follow;
 else if(/tail|coil|turn|loop|tip|stinger/.test(label)){
  const k=kind==='coil'?.10:kind==='scorpion'?.65:kind==='low'?.14:.27;
  pulse=k*(.47*x+.2*y+.71*alert)*follow;
 }else if(/claw/.test(label))pulse=(.72*x+.32*side*y+.90*alert)*follow;
 else if(kind==='radial'){
  const az=plan.roles[i].azimuth;
  pulse=(.6*x*Math.sin(az)+.49*y*Math.cos(az)+.93*alert)*follow;
 }else if(/shoulder|elbow|arm/.test(label))pulse=(.23*side*x+.38*alert)*follow;
 else return angles;
 return angles.map((v,k)=>v*retain+gain*(basis.up[k]*yaw+basis.side[k]*pitch+basis.forward[k]*bank+
  pulse*(fit.axes[0][k]*s[0]+fit.axes[1][k]*s[1]+fit.axes[2][k]*s[2])));
}
module.exports={orbitTape9,orbitDemo9,orbitSample9,orbitBasis9,orbitProject9,orbitReactAngles9};
