const {orbitMotionAngles}=require('./rig-performance.cjs');
// Portable secondary motion. Each response is driven by the fitted joint
// targets in model space. The 96 Hz table makes playback independent of
// frame timing, seeks and GLB baking. The authored pose is kept at the cut.
function orbitDetailGroup(node){
 if(!node||node.parent<0||!node.spin?.some(Boolean))return '';
 if(node.trim)return node.trim.kind==='hair'?'Hair':'Cloth';
 const label=node.label;
 if(/feather|wing/i.test(label))return 'Wings';
 if(/^ear/i.test(label))return 'Ears';
 if(/tail|coil|turn|loop|tip|stinger/i.test(label))return 'Tail';
 if(/arm|shoulder|elbow|claw/i.test(label))return 'Arms';
 if(/neck|head/i.test(label))return 'Head';
 return '';
}
function orbitBaseAngles(i,t,amount,fit,clip){
 const node=fit?.nodes?.[i];
 if(!node||node.trim)return [0,0,0];
 if(clip!=='alert')return orbitMotionAngles(i,t,amount,fit,clip);
 // A brief startle, a held look, then two smaller checks. Inertial regions
 // respond to the new timing as part of the same spring pass.
 if(!Number.isFinite(t)||!Number.isFinite(amount)||amount<=0)return [0,0,0];
 const u=((t%8)+8)%8;
 if(!u)return [0,0,0];
 const smooth=x=>x<=0?0:x>=1?1:x*x*x*(10+x*(6*x-15));
 const delay=/head b|wolf head/i.test(node.label)?.43:/neck/i.test(node.label)?.085:0;
 const hit=(a,b,c,d)=>smooth((u-a-delay)/(b-a))*smooth((d+delay-u)/(d-c));
 const check=hit(.92,1.32,2.33,3.51)-.60*hit(3.75,4.36,4.78,5.7)+.26*hit(5.83,6.23,6.42,7.22);
 const wake=hit(.86,1.49,1.81,3.1)-.25*hit(2.57,3.12,3.18,4.01);
 const group=orbitDetailGroup(node);
 const base=orbitMotionAngles(i,t,amount,fit,'calm');
 let action;
 if(group==='Head'){
  action=orbitMotionAngles(i,1.57+delay*2.56,amount,fit,'life');
  return action.map((a,k)=>.65*base[k]+a*check*.94);
 }
 const peak=group==='Ears'?(node.label.endsWith('B')?1.15:.84):group==='Tail'?4.8:3.85;
 const envelope=group==='Ears'?hit(.82,1.01,1.15,1.6)+.54*hit(3.56,3.78,3.93,4.47):
  group==='Tail'?(wake-.47*hit(3.55,4.25,4.7,5.96)):wake;
 action=orbitMotionAngles(i,peak,amount,fit,'life');
 return action.map((a,k)=>.79*base[k]+a*envelope*.86);
}
function orbitResponseTable(fit,clip,feel,tracks=null,plan=null){
 const hz=96,count=tracks?.[0]?.length/3||hz*8,{nodes,axes,key}=fit;
 const table=nodes.map(()=>new Float32Array(count*3));
 const base=tracks||nodes.map((n,i)=>{
  const a=new Float32Array(count*3);
  if(n.parent>=0&&!n.trim&&n.spin.some(Boolean)){
   for(let f=0;f<count;f++){
    const r=orbitBaseAngles(i,f/hz,.32,fit,clip);
    for(let j=0;j<3;j++)a[3*f+j]=axes[j][0]*r[0]+axes[j][1]*r[1]+axes[j][2]*r[2];
   }
  }
  return a;
 });
 const find=pattern=>nodes.findIndex(n=>pattern.test(n.label));
 const core=Math.max(0,find(/^(chest|rib cage|spine|torso|carapace|mantle|barrel)$/i));
 const neck=find(/^neck$/i),head=find(/^head( a)?$/i);
 for(const [i,node] of nodes.entries()){
  const group=orbitDetailGroup(node);
  if(!group)continue;
  const label=node.label,trim=node.trim,second=/ B$/.test(label),phase=node.phase||0;
  const feather=/feather/i.test(label),fold=key==='young'||key==='folded';
  const tail=group==='Tail',segment=tail&&orbitDetailGroup(nodes[node.parent])==='Tail';
  const arm=group==='Arms',tentacle=key==='mantle'&&arm;
  const driver=trim?trim.driver:group==='Ears'||feather||segment?node.parent:
   tail?(/wolf/i.test(label)?find(/^wolf head/i):neck>=0?neck:head>=0?head:core):
   node.parent>0?node.parent:core;
  const source=base[Math.max(0,driver)],self=base[i],out=table[i],upstream=table[Math.max(0,driver)];
  // omega is in radians per second. Both damping and frequency respond
  // to material selection. Limit travel locally on low or folded parts.
  let omega=trim?(group==='Hair'?7.5:5.45):group==='Ears'?15:feather?7:group==='Wings'?8:
   tail?6.2:tentacle?5.4:arm?7.15:fit.key==='animal'?9.9:11.7;
  omega*=((second?.96:1)/(1+.027*phase))*(feel==='soft'?.76:feel==='quick'?1.45:1);
  if(plan)omega*=Math.max(.73,Math.min(1.08,1.08-.86*plan.roles[i].radius-.04*plan.roles[i].order));
  const damping=feel==='quick'?.79:feel==='soft'?.55:plan?.74:.62;
  const rate=omega/hz,drag=Math.exp(-2*damping*rate);
  const dir=second?-1:1;
  const spin=node.spin,mag=Math.hypot(...spin);
  const input=new Float64Array(count*3);
  let budget=trim?mag:group==='Ears'?3.65:feather?2.6:group==='Wings'?(fold?.48:1.55):
   tail?Math.min(2.65,mag*(key==='curl'?.86:1.17)):tentacle?1.12:arm?1.12:
   /neck/i.test(label)?.37:(fold?.32:key==='reach'?.38:.79);
  if(clip==='calm')budget*=.35;
  const limb=key==='animal'&&fit.animal?.grounded;
  if(tail&&limb)budget*=.65;
  for(let f=0;f<count;f++){
   const k=f*3;
   const across=source[k],pitch=source[k+1],yaw=source[k+2];
   // Drive strands and cloth from actual head/torso rotation. Existing
   // appendages retain the original authored gesture as their target.
   let drive=0;
   if(trim){
    const side=trim.side||0;
    drive=group==='Hair'?(1.16*yaw+.77*across+side*.44*pitch):
     (3.9*across+1.60*pitch+side*yaw);
   }else if(group==='Ears')drive=1.26*yaw+dir*(across+pitch);
   else if(group==='Wings')drive=feather?1.0*(across+pitch+dir*.43*yaw):dir*(.63*across+.65*pitch+.37*yaw);
   else if(tail)drive=(segment?.64:1.14)*(yaw+.61*across+.33*pitch);
   else if(arm)drive=(tentacle?1.6:.95)*(across+pitch+dir*yaw*.6)+
     (tentacle||head<0?0:.42*dir*base[head][k+2]);
   for(let j=0;j<3;j++){
    let joint=self[k+j];
    if(group==='Head')joint=joint*.56+source[k+j]*.38;
    else if(trim)joint=spin[j]*drive;
    else{
     const coeff=group==='Ears'?.68:feather?1.2:tail?.9:arm?.97:.85;
     joint=coeff*joint+spin[j]*drive/(mag||1);
     if(segment||feather)joint+=.45*upstream[k+j];
    }
    input[k+j]=joint;
   }
  }
  // Semi-implicit integration of a damped spring tracking the absolute
  // local target. Integrate a complete pre-roll before keeping any pose.
  const pos=[0,0,0],velocity=[0,0,0];
  const fade=x=>x>=1?1:x<=0?0:x*x*x*(10+x*(6*x-15));
  for(let f=-count;f<count;f++){
   const k=((f+count)%count)*3;
   let l2=0;
   for(let j=0;j<3;j++){
    const goal=input[k+j];
    velocity[j]=drag*velocity[j]+rate*rate*(goal-pos[j]);
    pos[j]+=velocity[j];
    const lag=pos[j]-goal;
    out[k+j]=lag;l2+=lag*lag;
   }
   if(f<0)continue;
   const size=Math.sqrt(l2);
   const scale=(size>1e-8?budget*Math.tanh(size/budget)/size:1)*
     fade(f/(.38*hz))*fade((count-f)/(.58*hz));
   for(let j=0;j<3;j++)out[k+j]*=scale;
  }
 }
 return {table,hz,count};
}
function orbitDetailAngles(i,seconds,amount,fit,clip='life',strength=.8,feel='natural',disabled=''){
 const primary=orbitBaseAngles(i,seconds,amount,fit,clip);
 const node=fit?.nodes?.[i],group=orbitDetailGroup(node);
 if(!group||!Number.isFinite(strength)||strength<=0||!(amount>0)||!Number.isFinite(amount)||
    !Number.isFinite(seconds)||seconds%8===0||disabled.split(',').includes(group))return primary;
 // A weak cache stores only one table for each fitted model. Slider moves
 // rescale a response, so scrubbing or changing intensity needs no rebuild.
 const cache=orbitDetailAngles.cache??=new WeakMap();
 let data=cache.get(fit);
 if(!data||data.clip!==clip||data.feel!==feel){
  data={...orbitResponseTable(fit,clip,feel),clip,feel};cache.set(fit,data);
 }
 const {hz,count,table}=data,a=table[i],p=((seconds%8+8)%8)*hz;
 const k=Math.floor(p)%count,d=p-Math.floor(p);
 // Cubic interpolation smooths velocity between samples, including at the seam.
 const gain=(amount<=.32?amount/.32:1+.56*Math.tanh((amount-.32)*2.35))*Math.min(1.25,strength);
 for(let j=0;j<3;j++){
  const y0=a[3*((k+count-1)%count)+j],y1=a[3*k+j],y2=a[3*((k+1)%count)+j],y3=a[3*((k+2)%count)+j];
  const x=gain*(y1+.5*d*((y2-y0)+d*((2*y0-5*y1+4*y2-y3)+d*(3*(y1-y2)+y3-y0))));
  for(let u=0;u<3;u++)primary[u]+=fit.axes[j][u]*x;
 }
 // Fused limbs leave very little room for skull yaw on the octopus
 // and the druid with a high pack. Let their head settle closer to the
 // torso. This corrective layer fades out with the same master control.
 if(/^head$/i.test(node.label)&&(fit.key==='mantle'||fit.key==='staff')){
  const protection=1-Math.min(1,strength/.8)*(fit.key==='mantle'?.60:.54);
  return primary.map(q=>protection*q);
 }
 return primary;
}
module.exports={orbitDetailGroup,orbitBaseAngles,orbitResponseTable,orbitDetailAngles};
