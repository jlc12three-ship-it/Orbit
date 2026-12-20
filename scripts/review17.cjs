function mountReview17(){
  const button=document.createElement('button'), env=Qt('env122');
  button.type='button';button.id='review17';button.textContent='Review scenes';
  button.style.cssText='width:100%;margin:8px 0;padding:9px';
  Qt('resetEnv190').after(button);
  const dialog=document.createElement('dialog');
  dialog.id='reviewDialog17';
  dialog.style.cssText='background:#162531;color:#edf6fb;border:1px solid #43606d;border-radius:15px;padding:22px;width:min(560px,85vw);max-height:82vh;overflow:auto;font:14px system-ui';
  dialog.innerHTML=`<style>
    #reviewDialog17::backdrop{background:#08131a9c}
    #reviewDialog17 :is(select,textarea,button){background:#233946;color:inherit;border:1px solid #45616f;border-radius:7px;padding:8px;font:inherit}
    #reviewDialog17 label{display:block;margin:10px 0} #reviewDialog17 textarea{width:100%;box-sizing:border-box;display:block;margin-top:5px}
    #reviewDialog17 input{accent-color:#78dbca;margin-right:10px}
    #reviewDialog17 button{cursor:pointer} #reviewDialog17 output{color:#92e0d0}
  </style><button style="float:right">Close</button><h2 style="margin-top:0">Scene review</h2>
  <select aria-label="Scene to review"></select> <output></output><p>Tick each item you approve. Notes are saved on this computer.</p>
  <div></div><button>Export all reviews</button> <span role="status"></span>`;
  document.body.append(dialog);
  const select=dialog.querySelector('select'),list=dialog.querySelector('div'),status=dialog.querySelector('span');
  const names=[...env.options].filter(o=>!o.disabled&&o.value);
  for(const option of names)select.add(new Option(option.text,option.value));
  const key='orbit.sceneReviews17';
  let records={},blocked=false;
  try{records=JSON.parse(localStorage.getItem(key)||'{}');if(!records||typeof records!=='object')throw Error();}
  catch{records={};blocked=true;}
  const aspects=name=>name.startsWith('Studio')?['Background colour','Model visibility','Lighting and shadows','Ground and framing']:
    ['Model clearance and foreground','Large props and placement','Asset density and variety','Ground texture and scale','Lighting and shadows','Distance and moving fog','Particles and weather','Motion and performance'];
  function summary(){
    let total=0;
    for(const opt of select.options){
      const items=aspects(opt.value),n=items.filter(k=>records[opt.value]?.[k]).length;
      if(n===items.length)total++;
      opt.text=names[opt.index].text+'  ('+n+'/'+items.length+')';
    }
    dialog.querySelector('output').textContent=total+' of '+names.length+' approved';
    status.textContent=blocked?'Storage unavailable. Export to keep edits.':'';
  }
  function show(){
    const name=select.value,row=records[name]??={};
    list.replaceChildren();
    const items=aspects(name);
    for(const k of [...items,'Changes requested','Additions','Removals']){
      const label=document.createElement('label'),check=items.includes(k);
      const input=document.createElement(check?'input':'textarea');
      if(check){input.type='checkbox';input.checked=!!row[k];label.append(input,k);}
      else{input.rows=2;input.value=row[k]||'';label.append(k,input);}
      input.oninput=()=>{
        row[k]=check?input.checked:input.value;
        if(!blocked)try{localStorage.setItem(key,JSON.stringify(records));}catch{blocked=true;}
        summary();
      };
      list.append(label);
    }
    summary();
  }
  select.onchange=show;
  button.onclick=()=>{select.value=env.value;show();dialog.showModal();};
  const [close,download]=dialog.querySelectorAll('button');
  close.onclick=()=>dialog.close();
  download.onclick=()=>{
    const text=names.map(o=>{
      const row=records[o.value]||{};
      return ['## '+o.text,...aspects(o.value).map(k=>'- ['+(row[k]?'x':' ')+'] '+k),
        ...['Changes requested','Additions','Removals'].map(k=>'\n### '+k+'\n'+(row[k]||''))].join('\n');
    }).join('\n\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown'}));
    link.download='Orbit-Scene-Reviews.md';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  };
}
mountReview17();
