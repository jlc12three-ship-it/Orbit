// Run before prepare-model-worker so worker, fallback and project re-open all
// consume identical triangle-corner ranges from the existing OBJ fan parser.
module.exports = function preparePaintTags12(source) {
  const start=source.indexOf('function parseOrbitOBJ(buffer){');
  const end=source.indexOf('async function Uh(i){',start);
  if(start<0||end<0)throw Error('Missing Orbit OBJ parser.');
  let parser=source.slice(start,end);
  function edit(anchor,after){
    if(parser.split(anchor).length!==2)throw Error('Missing OBJ annotation anchor '+anchor);
    parser=parser.replace(anchor,()=>after);
  }
  edit('let complete=true;',`let complete=true;
 const tags=[],meta={object:'',group:'',material:''};
 let dirty=true,current=null;
 function annotate(kind,parts){
   const key=kind==='g'?'group':kind==='o'?'object':'material';
   let label=parts.slice(0,12).join(' ').slice(0,80).replace(/[\\x00-\\x1f\\x7f<>]/g,' ').trim();
   if(/^(?:off|null|none|default|defaultmaterial)$/i.test(label))label='';
   if(label!==meta[key]){meta[key]=label;dirty=true;}
 }`);
  edit("else if(kind==='f'){const face=",`else if(kind==='o'||kind==='g'||kind==='usemtl')annotate(kind,parts);
 else if(kind==='f'){
   const first=out.length/3;
   const face=`);
  edit('else complete=false}}}const g=new Ce();',`else complete=false}
   const count=out.length/3-first;
   if(count){
     if(dirty){
       current=null;dirty=false;
       // An alternating material per face must not create an unbounded
       // number of strings. Excess ranges revert to geometric inference.
       if(tags.length<4096&&(meta.object||meta.group||meta.material)){
         current={...meta,start:first,count:0};tags.push(current);
       }
     }
     if(current)current.count+=count;
   }
 }}const g=new Ce();if(tags.length)g.userData.paintTags12=tags;`);
  return source.slice(0,start)+parser+source.slice(end);
};
