// The camera and the light need different sets of objects. Rebuilding one
// shared draw list as the camera moves would make off-screen shadows vanish.
// Use independent, persistent draw lists for each. The originals remain the
// authoritative objects for density, terrain, light probes and sight lines.
function sceneryDetail13(pixels, tier, previous) {
  if(tier==='cinematic'||!Number.isFinite(pixels))return 'full';
  const low=tier==='performance',near=low?365:180,far=low?110:52;
  // Schmitt bands prevent an orbit oscillating near the switch distances
  // from changing geometry every frame.
  if(pixels>near*(previous==='full'?.88:previous?1.12:1))return 'full';
  if(pixels<far*(previous==='far'?1.12:previous?.88:1))return 'far';
  return 'near';
}

function sceneryGroups13(children) {
  const groups=new Map();
  for(const mesh of children){
    const tag=mesh.userData,m=mesh.material,g=mesh.geometry;
    if(!mesh.isMesh||!tag.wood||tag.sky183||tag.grass24||tag.blades||tag.current180||
       !m?.isMeshStandardMaterial||m.transparent||m.alphaTest||m.displacementMap||!m.visible||
       mesh.customDepthMaterial||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.children.length||
       !g.index||g.drawRange.start!==0||g.drawRange.count!==Infinity||!mesh.frustumCulled||
       mesh.scale.x<=0||mesh.scale.y<=0||mesh.scale.z<=0)continue;
    const a=g.attributes;
    if(!a.position||!a.normal||!a.uv||Object.keys(a).length!==3||Object.keys(g.morphAttributes).length)continue;
    // Creation uses a material clone per prop, then modifies tints, roughness
    // and emission. Share only clones of the same original with identical
    // overrides. Never combine unrelated materials by display colour alone.
    const merge=g.index.count<3000;
    const key=[m.userData.sourceMaterial13??m.id,m.color.r,m.color.g,m.color.b,
      m.emissive.r,m.emissive.g,m.emissive.b,m.emissiveIntensity,m.roughness,m.metalness,
      m.map?.id,m.normalMap?.id,m.side,mesh.renderOrder,mesh.layers.mask,
      mesh.castShadow,mesh.receiveShadow,merge?'small':g.id].join('/');
    if(!groups.has(key))groups.set(key,{merge,members:[]});
    groups.get(key).members.push(mesh);
  }
  return [...groups.values()].filter(g=>g.members.length>=2||g.members[0].geometry.index.count>=12000);
}

// The bundled renderer retains WebGL2 instancing but omits Three's optional
// InstancedMesh convenience class. Supply its render-time attribute contract.
function sceneryProxy13(source,geometry,capacity,shadow) {
  const mesh=new Qe(geometry,source.material);
  mesh.matrixAutoUpdate=false;
  mesh.frustumCulled=false;
  mesh.renderOrder=source.renderOrder;
  mesh.layers.mask=source.layers.mask;
  mesh.receiveShadow=source.receiveShadow;
  mesh.castShadow=shadow;
  mesh.isInstancedMesh=true;
  mesh.instanceColor=mesh.morphTexture=null;
  mesh.instanceMatrix=new Oe(new Float32Array(16*capacity),16);
  mesh.instanceMatrix.isInstancedBufferAttribute=true;
  mesh.instanceMatrix.meshPerAttribute=1;
  mesh.instanceMatrix.setUsage(35048); // DYNAMIC_DRAW
  mesh.count=0;
  mesh.visible=false;
  if(shadow){
    // The light sees these instances. Skip their colour draw without
    // changing the matrix attribute or writing redundant depth.
    mesh.onBeforeRender=()=>{mesh.count=0;};
    mesh.onAfterRender=()=>{mesh.count=mesh.userData.shadowCount13;};
  }
  return mesh;
}

function sceneryInstances13(parent,members,shadow,getGeometry){
  const draws=new Map();
  return {
    reset(){for(const row of draws.values())row.next=0;},
    add(member,detail){
      const g=getGeometry(detail);
      let row=draws.get(g);
      if(!row){
        const mesh=sceneryProxy13(members[0],g,members.length,shadow);
        parent.add(mesh);
        draws.set(g,row={mesh,next:0,dirty:false});
      }
      const a=row.mesh.instanceMatrix.array,offset=16*row.next++,e=member.matrix.elements;
      for(let i=0;i<16;i++){
        const f=Math.fround(e[i]);
        if(a[i+offset]!==f){a[i+offset]=f;row.dirty=true;}
      }
    },
    finish(){
      for(const row of draws.values()){
        const mesh=row.mesh;
        if(row.dirty){mesh.instanceMatrix.needsUpdate=true;row.dirty=false;}
        mesh.userData.shadowCount13=mesh.count=row.next;
        mesh.visible=row.next>0;
      }
    }
  };
}

// House timbers, windows, shafts and hand-generated trunks have different
// geometry. Pack their vertices once. Changes to the camera or density then
// only rewrite the compact triangle index, preserving individual culling.
function sceneryPack13(parent,members,shadow,owned){
  const positions=members.reduce((n,m)=>n+m.geometry.attributes.position.count,0);
  const indices=members.reduce((n,m)=>n+m.geometry.index.count,0);
  const g=new Ce();
  owned.add(g);
  g.setAttribute('position',new Oe(new Float32Array(positions*3),3));
  g.setAttribute('normal',new Oe(new Float32Array(positions*3),3));
  g.setAttribute('uv',new Oe(new Float32Array(positions*2),2));
  const Index=positions>=65535?Uint32Array:Uint16Array;
  g.setIndex(new Oe(new Index(indices),1).setUsage(35048));
  const proxy=sceneryProxy13(members[0],g,1,shadow);
  parent.add(proxy);
  proxy.matrix.toArray(proxy.instanceMatrix.array,0);
  const normal=new It(),v=new N(),lookup=new Map();
  let start=0;
  for(const mesh of members){
    const a=mesh.geometry.attributes;
    g.attributes.uv.array.set(a.uv.array,2*start);
    const offset=start;
    lookup.set(mesh,{offset,index:Index.from(mesh.geometry.index.array,x=>x+offset),prior:null});
    start+=a.position.count;
  }
  const prior=[];
  let size=0,cursor=0,dirty=false,changed=false;
  return {
    reset(){size=cursor=0;},
    add(mesh){
      const row=lookup.get(mesh);
      if(!row.prior?.equals(mesh.matrix)){
        const a=mesh.geometry.attributes;
        normal.getNormalMatrix(mesh.matrix);
        for(let i=0;i<a.position.count;i++){
          v.fromBufferAttribute(a.position,i).applyMatrix4(mesh.matrix);
          g.attributes.position.setXYZ(row.offset+i,v.x,v.y,v.z);
          v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal);
          g.attributes.normal.setXYZ(row.offset+i,v.x,v.y,v.z);
        }
        row.prior=mesh.matrix.clone();
        changed=true;
      }
      // A changed order invalidates the tail, even if total count is equal.
      if(dirty||prior[cursor]!==row){
        g.index.array.set(row.index,size);
        dirty=true;
      }
      prior[cursor++]=row;
      size+=row.index.length;
    },
    finish(){
      prior.length=cursor;
      if(changed){
        g.attributes.position.needsUpdate=true;
        g.attributes.normal.needsUpdate=true;
        g.computeBoundingSphere();
        changed=false;
      }
      if(dirty){g.index.needsUpdate=true;dirty=false;}
      g.setDrawRange(0,size);
      proxy.visible=size>0;
      proxy.userData.shadowCount13=proxy.count=proxy.visible?1:0;
    }
  };
}

// The protected radius narrows to the lens. A shrub beside the camera or a
// chair beside the model should remain visible when it misses the subject.
function scenerySight13(box,start,delta,radius){
  const a=box.min,b=box.max;
  const t=((a.x+b.x-2*start.x)*delta.x+(a.y+b.y-2*start.y)*delta.y+
    (a.z+b.z-2*start.z)*delta.z)/Math.max(1e-8,2*delta.lengthSq());
  if(radius>0&&t>1.08)return false;
  const pad=Math.max(.06,Math.min(1,t)*radius);
  let lo=0,hi=.985;
  for(const axis of ['x','y','z']){
    const d=delta[axis],s=start[axis],min=a[axis]-pad,max=b[axis]+pad;
    if(Math.abs(d)<1e-7){if(s<min||s>max)return false;continue;}
    const v=(min-s)/d,w=(max-s)/d;
    lo=Math.max(lo,Math.min(v,w));hi=Math.min(hi,Math.max(v,w));
    if(lo>hi)return false;
  }
  return true;
}

const grassSightCache13=new WeakMap();
function grassSight13(mesh,start,end,radius){
  const g=mesh.geometry,p=g.attributes.position;
  let cache=grassSightCache13.get(g);
  if(!cache){
    // buildSceneGrass stores each patch as a contiguous run of triangles.
    // Preserve the source order when hiding a patch or restoring it later.
    const indices=g.index.array.slice();
    let begin=0;
    const patches=mesh.userData.grass24.map(({start,end})=>{
      const offset=begin;
      while(begin<indices.length&&indices[begin]<end)begin+=3;
      return {start,end,bounds:new Vn(),hidden:false,indices:indices.subarray(offset,begin)};
    });
    cache={patches,version:-1,matrix:new ne(),eye:new N(),target:new N()};
    grassSightCache13.set(g,cache);
  }
  const changed=p.version!==cache.version;
  if(!changed&&cache.eye.equals(start)&&cache.target.equals(end)&&
     cache.radius===radius&&cache.matrix.equals(mesh.matrixWorld))return;
  cache.eye.copy(start);cache.target.copy(end);cache.radius=radius;
  cache.matrix.copy(mesh.matrixWorld);cache.version=p.version;
  const v=new N(),delta=new N().subVectors(end,start),box=new Vn();
  let dirty=false;
  for(const patch of cache.patches){
    if(changed){
      patch.bounds.makeEmpty();
      for(let i=patch.start;i<patch.end;i++)patch.bounds.expandByPoint(v.fromBufferAttribute(p,i));
    }
    const hidden=!!radius&&scenerySight13(box.copy(patch.bounds).applyMatrix4(mesh.matrixWorld),start,delta,radius);
    if(hidden!==patch.hidden){dirty=true;patch.hidden=hidden;}
  }
  if(!dirty)return;
  let count=0;
  for(const patch of cache.patches)if(!patch.hidden){
    g.index.array.set(patch.indices,count);
    count+=patch.indices.length;
  }
  g.setDrawRange(0,count);
  g.index.needsUpdate=true;
}


function makeSceneBatches13(source,scene) {
  const owned=new Set(),cache=new Map();
  const parent=new ri(),cameraMatrix=new ne(),frustum=new Hn(),sphere=new ai();
  parent.matrixAutoUpdate=false;
  parent.visible=false;
  scene.add(parent);
  const groups=sceneryGroups13(source.children).map(({merge,members})=>{
    const original=members[0].geometry;
    const getGeometry=detail=>{
      if(detail==='full'||original.index.count<4200)return original;
      if(!cache.has(original))cache.set(original,new Map());
      const levels=cache.get(original);
      if(!levels.has(detail)){
        const simplified=simplifyScenery13(original,detail);
        if(simplified)owned.add(simplified);
        levels.set(detail,simplified||original);
      }
      return levels.get(detail);
    };
    function make(shadow){
      return merge?sceneryPack13(parent,members,shadow,owned):
        sceneryInstances13(parent,members,shadow,getGeometry);
    }
    return {members,merge,colour:make(false),depth:members[0].castShadow?make(true):null};
  });
  const hidden=[],levels=new WeakMap();
  return {
    start(camera,pixelHeight,tier,shadows,updated){
      if(!updated)source.updateWorldMatrix(true,true);
      camera.updateMatrixWorld();
      cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(cameraMatrix,camera.coordinateSystem,camera.reversedDepth);
      const focal=Math.abs(camera.projectionMatrix.elements[5])*pixelHeight;
      parent.matrix.copy(source.matrix);
      parent.matrixWorldNeedsUpdate=true;
      parent.visible=true;
      for(const {members,merge,colour,depth} of groups){
        colour.reset();
        depth?.reset();
        for(const mesh of members){
          if(!mesh.visible)continue;
          hidden.push(mesh);
          mesh.visible=false;
          const g=mesh.geometry;
          if(!g.boundingSphere)g.computeBoundingSphere();
          sphere.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
          if(depth&&shadows){
            // Fixed world-space light detail. View motion cannot invalidate
            // the shadow cache or remove a caster outside the camera view.
            depth.add(mesh,merge?'full':sceneryDetail13(200*sphere.radius,tier));
          }
          if(!frustum.intersectsSphere(sphere))continue;
          if(merge){colour.add(mesh);continue;}
          const dist=-sphere.center.applyMatrix4(camera.matrixWorldInverse).z;
          const pixels=dist>sphere.radius?focal*sphere.radius/dist:Infinity;
          const detail=sceneryDetail13(pixels,tier,levels.get(mesh));
          levels.set(mesh,detail);
          colour.add(mesh,detail);
        }
        colour.finish();
        depth?.finish();
      }
    },
    end(){
      parent.visible=false;
      for(const mesh of hidden)mesh.visible=true;
      hidden.length=0;
    },
    dispose(){
      this.end();
      scene.remove(parent);
      // Release renderer-side instance buffers and VAOs. Source geometry,
      // textures and materials still belong to disposeOrbitScenery().
      for(const mesh of parent.children)mesh.dispatchEvent({type:'dispose'});
      for(const g of owned)g.dispose();
      cache.clear();owned.clear();
    }
  };
}
if (typeof module !== 'undefined')module.exports={sceneryDetail13,sceneryGroups13,makeSceneBatches13};
