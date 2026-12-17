// Import reference *geometry* and a named skeleton, without evaluating scene
// scripts, playing animation channels, resolving URLs or decoding textures.
// Keep this function self-contained for the renderer source transform.
function orbitReadRigGLB(buffer) {
  try {
    const check=ok=>{if(!ok)throw Error('Unsupported reference');};
    const integer=n=>Number.isSafeInteger(n)&&n>=0;
    const item=(a,i)=>{check(Array.isArray(a)&&integer(i)&&i<a.length);return a[i];};
    const vec=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
    const bytes=buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
    check(bytes instanceof Uint8Array && bytes.byteLength>=32 && bytes.byteLength<=64*1024*1024);
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const u32=i=>view.getUint32(i,true);
    check(u32(0)===0x46546c67 && u32(4)===2 && u32(8)===bytes.length && u32(16)===0x4e4f534a);
    const end=20+u32(12),bin=end+8;
    check(end%4===0 && bin<=bytes.length && u32(12)<=4*1024*1024 &&
      u32(end+4)===0x004e4942 && u32(end)%4===0 && bin+u32(end)===bytes.length);
    const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,end)));
    check(doc.asset.version==='2.0' && !doc.extensionsRequired?.length &&
      doc.buffers.length===1 && doc.skins.length===1 && doc.nodes.length<=8192);
    const buf=item(doc.buffers,0),skin=item(doc.skins,0),nodes=doc.nodes;
    check(buf.uri===undefined && integer(buf.byteLength) && u32(end)>=buf.byteLength &&
      u32(end)-buf.byteLength<4 && Array.isArray(skin.joints) &&
      skin.joints.length>=8 && skin.joints.length<=512 && new Set(skin.joints).size===skin.joints.length);
    function accessor(id,type,dim) {
      const acc=item(doc.accessors,id),bv=item(doc.bufferViews,acc.bufferView);
      const component=acc.componentType;
      check(acc.type===type && !acc.sparse && !acc.normalized && bv.buffer===0 &&
        (type==='SCALAR' ? [5121,5123,5125].includes(component) : component===5126));
      const width=component===5121?1:component===5123?2:4;
      const stride=bv.byteStride??dim*width,offset=acc.byteOffset??0,start=bv.byteOffset??0;
      check(integer(acc.count)&&acc.count>0&&acc.count<=2000000&&
        integer(stride)&&stride>=width*dim&&stride<=252&&stride%width===0&&
        integer(start)&&integer(offset)&&(start+offset)%width===0&&integer(bv.byteLength)&&
        start+bv.byteLength<=buf.byteLength&&
        offset+(acc.count-1)*stride+width*dim<=bv.byteLength);
      const base=bin+start+offset;
      function read(i,j=0) {
        const at=base+stride*i+width*j;
        if(component===5126)return view.getFloat32(at,true);
        if(component===5125)return view.getUint32(at,true);
        return width===2?view.getUint16(at,true):view.getUint8(at);
      }
      return {count:acc.count,read};
    }

    // glTF stores column-major affine matrices. Use the inverse bind, not
    // the scene's current joint transforms, which may describe another pose.
    const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    function affine(a) {
      check(vec(a,16)&&Math.abs(a[3])+Math.abs(a[7])+Math.abs(a[11])+Math.abs(a[15]-1)<1e-5);
      return a;
    }
    function multiply(a,b) {
      const r=new Array(16);
      for(let i=0;i<16;i++) {
        const row=i%4,j=i-row;
        r[i]=a[row]*b[j]+a[row+4]*b[j+1]+a[row+8]*b[j+2]+a[row+12]*b[j+3];
      }
      return affine(r);
    }
    function inverse(m) {
      const [a,d,g,,b,e,h,,c,f,i,,x,y,z]=affine(m);
      const det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
      check(Math.abs(det)>1e-10*Math.hypot(a,b,c,d,e,f,g,h,i)**3);
      const r=[e*i-f*h,f*g-d*i,d*h-e*g,0,c*h-b*i,a*i-c*g,b*g-a*h,0,
        b*f-c*e,c*d-a*f,a*e-b*d,0,0,0,0,det].map(t=>t/det);
      for(let k=0;k<3;k++)r[12+k]=-r[k]*x-r[4+k]*y-r[8+k]*z;
      return affine(r);
    }
    function local(node) {
      if (node.matrix!==undefined) return affine(node.matrix);
      const r=node.rotation??[0,0,0,1],t=node.translation??[0,0,0],s=node.scale??[1,1,1];
      check(vec(r,4)&&vec(t,3)&&vec(s,3)&&Math.abs(Math.hypot(...r)-1)<.001);
      const [x,y,z,w]=r,[a,b,c]=s;
      return [(1-2*y*y-2*z*z)*a,2*(x*y+w*z)*a,2*(x*z-w*y)*a,0,
        2*(x*y-w*z)*b,(1-2*x*x-2*z*z)*b,2*(y*z+w*x)*b,0,
        2*(x*z+w*y)*c,2*(y*z-w*x)*c,(1-2*x*x-2*y*y)*c,0,...t,1];
    }
    const order=[],parents=new Map(),world=new Map(),depths=new Map();
    function visit(i,parent,depth) {
      check(depth<=128&&!world.has(i));
      const node=item(nodes,i);
      order.push(i);
      parents.set(i,parent);
      depths.set(i,depth);
      world.set(i,multiply(world.get(parent)||identity,local(node)));
      if(node.children!==undefined) {
        check(Array.isArray(node.children));
        for(const child of node.children)visit(child,i,depth+1);
      }
    }
    for (const root of item(doc.scenes,doc.scene??0).nodes) visit(root,-1,0);
    const meshes=order.filter(i=>nodes[i].mesh!==undefined&&nodes[i].skin===0);
    check(meshes.length>0);
    const base=world.get(meshes[0]);
    for(const i of meshes)check(world.get(i).every((x,k)=>Math.abs(x-base[k])<1e-5));
    const ibm=accessor(skin.inverseBindMatrices,'MAT4',16);
    check(ibm.count===skin.joints.length);
    const bind=new Map(),attached=new Set(),bones=new Map();
    for(let index=0;index<skin.joints.length;index++) {
      const i=skin.joints[index],node=item(nodes,i);
      check(world.has(i)&&node.mesh===undefined);
      const matrix=multiply(base,inverse(Array.from({length:16},(_,j)=>ibm.read(index,j))));
      bind.set(i,matrix);
      attached.add(i);
      if(typeof node.name!=='string'||node.name.length>160)continue;
      const name=node.name.toLowerCase().split(/[|:]/).pop().replace(/[^a-z0-9]/g,'')
        .replace(/^(mixamorig[0-9]*|def|bip0*1)/,'');
      if(name)bones.set(name,bones.has(name)?null:{pos:matrix.slice(12,15),depth:depths.get(i)});
    }
    // Keep attached horns and other rigid parts at their bind transforms.
    // Ignore unrelated scene geometry, including detached backgrounds.
    const draws=[];
    let count=0;
    for (const i of order) {
      const node=nodes[i],parent=parents.get(i);
      if (!bind.has(i)&&attached.has(parent)) {
        attached.add(i);
        bind.set(i,multiply(bind.get(parent),local(node)));
      }
      if (node.mesh===undefined || (node.skin===undefined&&!attached.has(i))) continue;
      check(node.skin===undefined||node.skin===0);
      const matrix=node.skin===0?base:bind.get(i);
      const primitives=item(doc.meshes,node.mesh).primitives;
      check(Array.isArray(primitives)&&primitives.length);
      for (const prim of primitives) {
        check((prim.mode??4)===4 && !prim.extensions?.KHR_draco_mesh_compression && draws.length<2048);
        const pos=accessor(prim.attributes.POSITION,'VEC3',3);
        const ids=prim.indices===undefined?null:accessor(prim.indices,'SCALAR',1);
        const n=ids?.count??pos.count;
        count+=n;
        check(n%3===0 && count<=1500000);
        draws.push({pos,ids,n,matrix});
      }
    }
    const pick=(...keys)=>keys.map(key=>bones.get(key)?.pos).find(Boolean);
    function side(s,...labels) {
      const full=s==='l'?'left':'right';
      for(const name of labels) {
        const p=pick(full+name,name+full,name+s,s+name);
        if(p)return p;
      }
    }
    function numbered(prefix) {
      return [...bones].filter(([k,b])=>b&&k.startsWith(prefix)&&/^[0-9]*$/.test(k.slice(prefix.length)))
        .sort((a,b)=>a[1].depth-b[1].depth||Number(a[0].slice(prefix.length))-Number(b[0].slice(prefix.length)))
        .map(([,v])=>v.pos);
    }
    // Map pivots, not labels alone. Mixamo Shoulder is the clavicle, Arm
    // pivots at the shoulder, and Hand pivots at the wrist.
    const points={},inferred=[];
    const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
    function put(label,p,fallback) {
      if(!p&&fallback) {p=fallback();inferred.push(label);}
      check(vec(p,3));
      points[label]=p;
      return p;
    }
    const creature=!!side('l','frontupperleg','foreleg','frontleg','frontthigh');
    check(![...bones.keys()].some(k=>/^(midfrontleg|midbackleg|tentacle|wing[0-9])/.test(k)));
    if (creature) {
      put('Rear Body',pick('rearbody','back','pelvis','hips'));
      const front=put('Front Body',pick('frontbody','torso3','chest','thorax'));
      const head=put('Head',pick('head'));
      put('Neck',pick('neck','neck2','neck1'),()=>lerp(front,head,.5));
      for(const s of ['l','r']) {
        const prefix=s==='l'?'Left ':'Right ';
        put(prefix+'Foreleg',side(s,'frontupperleg','foreleg','frontleg','frontthigh'));
        put(prefix+'Foreleg Elbow',side(s,'frontlowerleg','forelegelbow','frontelbow','frontshin'));
        put(prefix+'Front Paw',side(s,'ff','frontpaw','frontfoot','forefoot'));
        put(prefix+'Hind Hip',side(s,'backleg','hindhip','hindupperleg','rearupperleg','backupperleg'));
        put(prefix+'Hind Knee',side(s,'backlowerleg','hindknee','hindlowerleg','rearlowerleg'));
        put(prefix+'Rear Paw',side(s,'ffb','rearpaw','backfoot','hindfoot','hindpaw'));
      }
      const tail=numbered('tail'),basePoint=pick('tailbase')||tail[0];
      const tip=pick('tailtip','tailend')||tail.at(-1);
      if (basePoint&&tip&&basePoint!==tip) {
        put('Tail Base',basePoint);
        const middle=pick('tailmiddle','tailmid')||(tail.length>2&&tail[Math.floor(tail.length/2)]);
        put('Tail Middle',middle,()=>lerp(basePoint,tip,.5));
        put('Tail Tip',tip);
      }
    } else {
      const hips=put('Hips',pick('hips','pelvis','skeletontorsojoint1','torsojoint1'));
      const head=put('Head',pick('head','skeletonneckjoint2','neckjoint2'));
      const chest=put('Chest',pick('chest','upperchest','spine2','torso','torsojoint3','spine1'),()=>lerp(hips,head,.72));
      put('Spine',pick('spine','abdomen','skeletontorsojoint2','torsojoint2'),()=>lerp(hips,chest,.5));
      put('Neck',pick('neck','neck1','skeletonneckjoint1','neckjoint1'),()=>lerp(chest,head,.5));
      for(const s of ['l','r']) {
        const prefix=s==='l'?'Left ':'Right ';
        const arm=numbered('skeletonarmjoint'+s),leg=numbered('legjoint'+s);
        const shoulder=put(prefix+'Shoulder',side(s,'upperarm','arm','shoulder')||arm[0]);
        const elbow=put(prefix+'Elbow',side(s,'lowerarm','forearm','elbow')||arm[1]);
        const fingers=side(s,'middle1','handmiddle1','index1','handindex1');
        const wristSource=side(s,'wrist','hand')||arm[2];
        const wrist=put(prefix+'Wrist',wristSource,fingers&&(()=>lerp(elbow,fingers,.78)));
        const hand=side(s,'hand');
        put(prefix+'Hand',(hand&&hand!==wrist?hand:fingers),()=>lerp(elbow,wrist,1.15));
        const collar=side(s,'clavicle','collarbone','collar','shoulder');
        put(prefix+'Collarbone',collar!==shoulder&&collar,()=>lerp(chest,shoulder,.5));
        put(prefix+'Hip',side(s,'upperleg','upleg','thigh','hip')||leg[0]);
        put(prefix+'Knee',side(s,'lowerleg','leg','knee','calf','shin')||leg[1]);
        put(prefix+'Ankle',side(s,'foot','ankle')||leg[2]);
      }
      const a=points['Left Hip'],b=points['Right Hip'];
      const length=Math.hypot(b[0]-a[0],b[2]-a[2]);
      check(length>0);
      for (const s of ['l','r']) {
        const prefix=s==='l'?'Left ':'Right ',ankle=points[prefix+'Ankle'];
        const shift=.075*Math.abs(head[1]-ankle[1])/length;
        put(prefix+'Toes',side(s,'toebase','toe','toes','ball')||numbered('legjoint'+s)[3],
          ()=>[ankle[0]+(b[2]-a[2])*shift,ankle[1],ankle[2]-(b[0]-a[0])*shift]);
      }
    }
    const rest=new Float32Array(count*3);
    let k=0;
    for (const {pos,ids,n,matrix:m} of draws) for(let j=0;j<n;j++) {
      const i=ids?ids.read(j):j;
      check(i<pos.count);
      const x=pos.read(i,0),y=pos.read(i,1),z=pos.read(i,2);
      for (let r=0;r<3;r++) {
        rest[k]=m[r]*x+m[4+r]*y+m[8+r]*z+m[12+r];
        check(Number.isFinite(rest[k++]));
      }
    }
    return {profile:creature?'creature':'humanoid',up:[0,1,0],rest,points,inferred};
  } catch {return null;}
}

module.exports={orbitReadRigGLB};
