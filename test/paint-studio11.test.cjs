const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {paintLooks11,finishLayer11,reliefMask11}=require('../scripts/paint-finish.cjs');
const {analyseSurface11}=require('../scripts/paint-surface.cjs');
const p=Float32Array.from([0,0,0,0,1,0,1,0,0,0,0,0,0,0,1,0,1,0]);
const maps=analyseSurface11(p);
function makeLayer(n=6){return {a:new Float32Array(4*n),finish:new Float32Array(3*n)};}
const opts={depth:.78,wear:.48,mix:1};
test('six editable colour schemes keep colour, alpha and finish valid at every split corner',()=>{
 const samples=new Set();
 for(const preset of Object.values(paintLooks11)){
   const out=makeLayer();
   assert.equal(finishLayer11(out,p,maps,preset,opts),6);
   assert(out.a.every((v,i)=>i%4===3?v===1:v>=0&&v<=1));
   assert(out.finish.every((v,i)=>i%3===2?v===0:v>=0&&v<=1));
   assert.deepEqual(out.a.slice(0,4),out.a.slice(12,16));
   assert.deepEqual(out.finish.slice(0,3),out.finish.slice(9,12));
   samples.add(out.a.toString());
 }
 assert.equal(samples.size,6);
});
test('weathering is stable under translation, a change of units, and repeated previews',()=>{
 const a=makeLayer(),b=makeLayer();
 finishLayer11(a,p,maps,paintLooks11.ember,opts);
 finishLayer11(b,p.map(v=>v*4096-128),maps,paintLooks11.ember,opts);
 assert.deepEqual(a,b);
});
test('selection and coverage preserve untouched vertices, with exact sRGB conversion',()=>{
 const out=makeLayer();
 const custom={...paintLooks11.bone,colours:['#000000','#ff8000','#ff0000','#ffffff']};
 const selection=Uint8Array.of(0,1,1,0,0,0);
 assert.equal(finishLayer11(out,p,maps,custom,{depth:0,wear:0,mix:.5},selection),2);
 for(const i of [0,3,4,5]){
   assert(out.a.slice(4*i,4*i+4).every(v=>v===0));
   assert(out.finish.slice(3*i,3*i+3).every(v=>v===0));
 }
 assert.deepEqual(Array.from(out.a.slice(4,8)),[1,Math.fround(.21586050011389926),0,.5]);
 assert.throws(()=>finishLayer11(out,p,maps,custom,opts,new Uint8Array(3)));
 assert.throws(()=>finishLayer11(out,p,maps,custom,{...opts,mix:NaN}));
});
test('drybrush protects flat faces and grooves, wash protects exposed crests',()=>{
 const surface={ridge:[0,0,1,.3],cavity:[0,1,0,.3],exposure:[1,0,1,.5]};
 const high=reliefMask11('Drybrush',surface,.5);
 assert.deepEqual([...high.slice(0,3)],[0,0,1]);
 assert.deepEqual([...reliefMask11('Wash',surface,.5).slice(0,3)],[0,1,0]);
 assert(high[3]>reliefMask11('Drybrush',surface,1)[3]);
});
test('worker can run the shipped functions without the viewer or any external dependency',()=>{
 const script=fs.readFileSync(require.resolve('../scripts/paint-worker11.cjs'),'utf8');
 const calls=[];
 const box={analyseSurface11,finishLayer11,reliefMask11};
 const program=vm.runInNewContext(script+';[analyseSurface11,finishLayer11,reliefMask11,paintTask11].join("\\n")+"\\n("+paintWorker11+")();"',box);
 const self={postMessage:(message,transfer)=>calls.push({message,transfer})};
 vm.runInNewContext(program,{self});
 const request=input=>{
   self.onmessage({data:{input,id:calls.length}});
   const {message,transfer}=calls.at(-1);
   assert(!message.error,message.error);assert.equal(message.id,calls.length-1);
   return [message.result,transfer];
 };
 request({type:'init',positions:p,index:null});
 const [layer,transfers]=request({type:'layer',look:paintLooks11.glacier,settings:opts});
 assert.equal(layer.affected,6);
 assert.deepEqual(Array.from(transfers),[layer.a.buffer,layer.finish.buffer]);
 const [result]=request({type:'mask',mode:'Wash',detail:.5});
 assert.deepEqual([...result.mask],[...reliefMask11('Wash',maps,.5)]);
 const [edge]=request({type:'mask',mode:'edges'});
 assert.deepEqual([...edge.mask],[...maps.ridge]);
});
test('old analysis is ignored after a geometry revision and the source buffer stays attached',async()=>{
 const script=fs.readFileSync(require.resolve('../scripts/paint-worker11.cjs'),'utf8');
 const position={count:6,array:p.slice(),version:0};
 const geometry={getAttribute:()=>position,index:null};
 const box={pi:{geometry},analyseSurface11,finishLayer11,reliefMask11};
 const api=vm.runInNewContext(script+';({surfaceJob11,surfaceFor11,releaseSurface11})',box);
 const first=api.surfaceFor11(geometry);
 assert.equal(first,api.surfaceFor11(geometry));
 const query={type:'mask',mode:'Wash',detail:.5};
 const old=api.surfaceJob11(query,()=>true);
 position.version++;
 const next=api.surfaceFor11(geometry);
 assert.notEqual(first,next);
 assert.equal(await old,null);
 assert.equal(await api.surfaceJob11(query,()=>false),null);
 assert.equal((await api.surfaceJob11(query,()=>true)).mask.length,6);
 assert.deepEqual(position.array,p);
 api.releaseSurface11();
});

test('a reopened painted model rests on its own geometry even when a hidden overlay is larger',()=>{
 const source=fs.readFileSync(require.resolve('../renderer/viewer-runtime.js'),'latin1');
 const transforms=['prepare-rig-scan','prepare-scenery','prepare-paint','prepare-paint-history','prepare-performance','prepare-model-worker','prepare-project'];
 const markup=fs.readFileSync(require.resolve('../renderer/viewer.html'),'latin1');
 const full=markup.replace('<script src="viewer-runtime.js"></script>',()=>'<script>'+source+'</script>');
 const viewer=transforms.reduce((v,n)=>require('../scripts/'+n+'.cjs')(v),full);
 const code=viewer.slice(viewer.indexOf('function elevation75(){')).split('gi=true;}')[0]+'gi=true;}';
 const noop=()=>{};
 const pi={visible:true,position:{y:8},matrixWorld:{scale:3},updateMatrixWorld:noop,children:[{min:{y:-80},visible:false}],
   geometry:{computeBoundingBox(){this.boundingBox={clone:()=>({applyMatrix4:m=>({min:{y:pi.position.y-m.scale}})})};}}};
 const scope={pi,Qt:id=>({value:id==='unit'?'mm':2}),base75:.5,floor:{position:{y:1}},updateHeight82:noop,orbit57Draw:noop,refresh72:noop};
 vm.runInNewContext(code+';elevation75();',scope);
 assert.equal(pi.position.y,5);
});
