'use strict';
// Positive, periodic volume change with a shorter intake than release.
// Integer breath counts give identical pose and zero slope at the 24 s seam.
function orbitBreathWave10(time,count,seed=1){
 if(!Number.isFinite(time)||!(count>0))return 0;
 const u=((time%24)+24)%24/24,x=2*Math.PI*u;
 const phi=(seed%23)*.786;
 const phase=x*count+.31*(Math.sin(x+phi)-Math.sin(phi))+.085*Math.sin(2*x);
 const breathing=.5-.5*Math.cos(phase+.39*(1-Math.cos(phase)));
 return breathing*(.91+.063*Math.cos(2*x+phi)+.027*Math.sin(3*x));
}
// Exclude supports and anything with even a small painted connection to
// the floor. A chest can be attached to a pedestal on a printable mesh.
function orbitBreathPlan10(fit,plan,binding){
 const {nodes,axes,size}=fit,{owners,weights,rest}=binding;
 const up=axes[2],height=size[2],blocked=new Set([0]);
 const dot=i=>rest[i]*up[0]+rest[i+1]*up[1]+rest[i+2]*up[2];
 let floor=Infinity;
 for(let i=0;i<rest.length;i+=3)floor=Math.min(floor,dot(i));
 for(let i=0,k=0;i<rest.length;i+=3,k+=4)if(dot(i)<=floor+.035*height)
  for(let j=k;j<k+4;j++)if(weights[j]>0)blocked.add(owners[j]);
 const slots=[];
 for(let i=1;i<(fit.lower?.start??nodes.length);i++){
  const n=nodes[i],role=plan.roles[i];
  if(blocked.has(i)||n.trim||!role||!(role.share>.00008))continue;
  const label=n.label;
  let gain=0,lift=0,lag=0,flex=-1;
  if(/^(Chest|Spine|Torso|Rib cage|Barrel|Mantle|Wolf chest)$/.test(label)){
   gain=label==='Mantle'?.0077:plan.kind==='wing'?.0035:plan.kind==='cloth'?.003:.0058;
   lag=label==='Wolf chest'?.21:0;
   lift=.00072;
  }else if(label==='Carapace'){lift=.00033;}
  else if(label==='Fore turn'){gain=.0026;lift=.00041;}
  else if(/^(Shoulder|Arm|Upper arm|Raised arm|Free arm|Bent arm)( |$)/.test(label)){
   if(plan.kind==='radial')continue;
   flex=nodes.findIndex(v=>v.parent===i&&/^Elbow/.test(v.label));
   gain=.00064;lift=.00047;lag=.11;
  }else if(/^(Neck|Head|Wolf head|Ear |Wing |Feathers )/.test(label)){
   lag=/Head|head|Ear/.test(label)?.19:.12;
   lift=/^Wing|Feathers/.test(label)?.0003:.00046;
  }else continue;
  const sizeGain=Math.min(1,.23/Math.max(.02,role.radius||.14));
  slots.push({i,gain:gain*sizeGain,lift,lag,flex});
 }
 const speed={cat:7,radial:5,wing:4,pair:4,low:4,scorpion:5,high:5,quad:6,coil:5,dual:6};
 return {slots,up,height,count:speed[plan.kind]||5};
}
// Guarded and dimensionless, so frozen records survive unit changes.
function orbitFrozen10(rows,plan){
 if(!Array.isArray(rows)||rows.length>plan.slots.length)return null;
 const ids=new Set(plan.slots.map(s=>s.i));
 for(const r of rows){
  if(!Array.isArray(r)||r.length!==3||!r.every(Number.isFinite)||!ids.delete(r[0])||
   r[1]<1||r[1]>1.012||Math.abs(r[2])>.002)return null;
 }
 return rows;
}
module.exports={orbitBreathWave10,orbitBreathPlan10,orbitFrozen10};
