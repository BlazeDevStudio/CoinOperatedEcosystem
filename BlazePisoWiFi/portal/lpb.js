/* LPB presentation adapter. Legacy server templates are data, never executable JS.
 * Guest actions stay in customer.js and use the same authenticated client API.
 */
window.BlazeLPB=(()=>{
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const detected=source=>/\{%|\{\{|\b(?:insert_coin_button|id=["']rtime)/.test(source||'');
 const baseCSS=`:host{display:block;font:16px/1.5 Arial,sans-serif;color:white;background:black;min-height:100vh}*{box-sizing:border-box}.lpb-page{margin:0;padding:1px 12px 24px}.container{width:100%;max-width:1140px;margin:auto}.text-center{text-align:center}.text-left{text-align:left}.text-white{color:white}.row,.card-deck{display:flex;flex-wrap:wrap}.col-md-12{width:100%}.card{position:relative;display:flex;flex-direction:column;min-width:0}.card-body,.modal-body{padding:1rem}.card-header,.modal-header,.modal-footer{padding:1rem}.modal-header{display:flex;align-items:center;justify-content:space-between}.btn,button{display:inline-block;font:inherit;padding:.5rem 1rem;cursor:pointer;border:1px solid transparent;border-radius:.25rem}.btn-block{display:block;width:100%}.btn:disabled,button:disabled{opacity:.5;cursor:default}.form-control{display:block;width:100%;padding:.6rem;font:inherit}.input-group{display:flex}.input-group .form-control{min-width:0}.input-group-btn{display:flex}.table{width:100%;border-collapse:collapse}.table td,.table th{padding:.65rem}.table-responsive{overflow:auto}.list-unstyled{list-style:none;padding:0}.hidden,[hidden]{display:none!important}.mt-3,.mb-3{margin-block:1rem}.mt-5{margin-top:3rem}.mb-4{margin-bottom:1.5rem}.mb-5{margin-bottom:3rem}.p-3,.p-lg{padding:1rem}.my-0{margin-block:0}.font-weight-normal{font-weight:400}.img-fluid{max-width:100%;height:auto}.carousel-item{display:none}.carousel-item.active{display:block}.modal{display:none;position:fixed;inset:0;z-index:1000;overflow:auto;background:#000a;padding:20px}.modal.show{display:block}.modal-dialog{position:relative;max-width:500px;margin:8vh auto}.modal-content{background:#111;border-radius:.5rem}.close{font-size:1.6rem;background:transparent;color:inherit}.collapse:not(.show){display:none}.alert{padding:1rem}.lpb-feedback{display:block;text-align:center;padding:.5rem;white-space:pre-wrap}.fa{display:inline-block;width:.4em}@media(min-width:992px){.d-lg-block{display:block!important}}@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation:none!important}}`;
 function compile(source,context,warnings){
  const tokens=source.split(/(\{%[\s\S]*?%\}|\{\{[\s\S]*?\}\})/),root=[],stack=[{body:root}],limit=200000;let size=0;
  const current=()=>stack[stack.length-1].body;
  for(const token of tokens){
   if(token.startsWith('{%')){
    const tag=token.slice(2,-2).trim();let match;
    if((match=/^if\s+(.+)$/.exec(tag))){const node={kind:'if',branches:[{test:match[1],body:[]}]};current().push(node);stack.push({node,body:node.branches[0].body});}
    else if((match=/^(?:elseif|elif)\s+(.+)$/.exec(tag))||tag==='else'){const top=stack[stack.length-1];if(top.node?.kind!=='if')throw Error('Unmatched '+tag);const branch={test:match?match[1]:null,body:[]};top.node.branches.push(branch);top.body=branch.body;}
    else if((match=/^for\s+(\w+)\s+in\s+([\w.]+)(?:\s+if\s+(.+))?$/.exec(tag))){const node={kind:'for',name:match[1],list:match[2],filter:match[3],body:[]};current().push(node);stack.push({node,body:node.body});}
    else if(tag==='endif'||tag==='endfor'){if(stack.length<2||stack.at(-1).node.kind!==(tag==='endif'?'if':'for'))throw Error('Unmatched '+tag);stack.pop();}
    else if(/^include\s+['"](?:header|footer)\.html['"]$/.test(tag)){/* Replaced by this local adapter. */}
    else warnings.add('Unsupported template directive: '+tag);
   }else current().push(token);
  }
  if(stack.length!==1)throw Error('Unclosed template condition or loop');
  function value(expression,scope){
   const expr=expression.trim().replace(/\s*\|\s*raw\s*$/,'');
   if(/^-?\d+(?:\.\d+)?$/.test(expr))return Number(expr);
   if(/^(['"])[\s\S]*\1$/.test(expr))return expr.slice(1,-1);
   if(!/^[A-Za-z_]\w*(?:\.\w+)*$/.test(expr)){warnings.add('Unsupported expression: '+expression);return '';}
   let out=scope;for(const part of expr.split('.')){if(part==='__proto__'||part==='constructor'||!out||!Object.hasOwn(out,part)){warnings.add('Unknown template value: '+expr);return '';}out=out[part];}return out;
  }
  function test(expr,scope){const m=/^(.+?)\s*(==|!=|<=|>=|<|>)\s*(.+)$/.exec(expr);if(!m)return Boolean(value(expr,scope));const a=value(m[1],scope),b=value(m[3],scope);switch(m[2]){case'==':return String(a)===String(b);case'!=':return String(a)!==String(b);case'<':return Number(a)<Number(b);case'>':return Number(a)>Number(b);case'<=':return Number(a)<=Number(b);case'>=':return Number(a)>=Number(b);}}
  function render(nodes,scope,depth=0){if(depth>24)throw Error('Template nesting exceeds 24 levels');let result='';for(const n of nodes){let part='';if(typeof n==='string')part=n.startsWith('{{')?escape(value(n.slice(2,-2),scope)):n;else if(n.kind==='if'){const b=n.branches.find(b=>b.test===null||test(b.test,scope));if(b)part=render(b.body,scope,depth+1);}else{const list=value(n.list,scope);if(Array.isArray(list)){let first=true;for(const item of list.slice(0,128)){const sub={...scope,[n.name]:item,loop:{first}};if(n.filter&&!test(n.filter,sub))continue;part+=render(n.body,sub,depth+1);first=false;}}}size+=part.length;if(size>limit*12)throw Error('Template expansion is too large');result+=part;}return result;}
  const result=render(root,context);if(result.length>limit)throw Error('Rendered template exceeds 200 KB');return result;
 }
 function create(api){
  const host=document.createElement('section');host.id='lpb-portal';host.hidden=true;document.body.prepend(host);const root=host.attachShadow({mode:'open'});
  const visibility=document.createElement('style');visibility.textContent='body.lpb-active .shell> :not(dialog){display:none!important}body.lpb-active .shell{background:none!important;border:0!important;padding:0!important;margin:0!important;box-shadow:none!important}body.lpb-active .shell:before,body.lpb-active .shell:after{display:none!important}';document.head.append(visibility);
  let theme={},key='',enabled=false,errors=[];
  const css=text=>text.replace(/(^|[\s,}])(?:html|:root)(?=[\s,.#:{>])/g,'$1:host').replace(/(^|[\s,}])body(?=[\s,.#:{>])/g,'$1.lpb-page');
  function context(){const m=api.model(),slots=m.slots,first=slots[0],rate=slots.find(s=>s.id===m.selected)||first||{seconds:m.seconds,cents:m.cents};return {
   title:theme.brand,portalannouncement:theme.tagline,ip:m.ip,mac:m.mac,remainingcredit:'0',remainingTime:Math.floor(m.remaining/60),getstatus:m.paused?'Paused':m.remaining?'Connected':'Disconnected',TimeSign:'Time remaining',getUserremainingTime:api.time(),unreadmessages:'',slidertimer:5000,
   insertcoin:1,pausetime:theme.show_pause==='0'?0:1,userpausetime:m.paused?1:0,viewrates:1,entervoucher:m.vouchers&&theme.show_voucher!=='0'?1:0,
   freehour:0,session2voucher:0,buycharging:0,buyload:0,buyvoucher:0,chatbox:0,checkbalance:0,checkchargingpins:0,getchargingtime:0,viewchargingrates:0,
   checkavailableonline:Math.max(0,slots.length-1),mainvendo:slots.length?1:0,cname:first?.name||'Coin slot',cdescription:'',
   banner:theme.image_logo?[{banner:'blaze-logo'}]:[],rates:[{pulses:(rate.cents/100).toFixed(2),time:rate.seconds,note:'Per pulse'+(rate.validity?' · Valid '+rate.validity/3600+' hours from first coin':'')+(rate.data?' · '+rate.data/1048576+' MiB':'')}],crates:[],selectcharging:[],
   multicoinslot:slots.slice(1).map((s,i)=>({id:'blaze-slot-'+i,mac:s.id,coinslotname:s.name,description:''}))};}
  function report(){if(api.preview)parent.postMessage({type:'blazeLPBReport',enabled,issues:errors},location.origin==='null'?'*':location.origin);}
  function build(){
   const warnings=new Set();try{
    const source=compile(theme.custom_html,context(),warnings),doc=new DOMParser().parseFromString(source,'text/html');
    for(const node of doc.querySelectorAll('script,iframe,object,embed,base,link,meta')){if(node.tagName==='SCRIPT')warnings.add('Legacy scripts replaced by Blaze guest controls.');if(node.tagName==='LINK')warnings.add('External stylesheet omitted: '+(node.getAttribute('href')||''));node.remove();}
    const excluded=['application','charginglist','sessiontovoucher','logout','buyload','chatbox','checkbalance','eloadcomplete','selectcharging','chargingstation'];for(const id of excluded)doc.getElementById(id)?.remove();
    for(const node of doc.querySelectorAll('*'))for(const a of [...node.attributes])if(/^on/i.test(a.name)||['srcdoc','formaction','action'].includes(a.name)||/^(?:javascript|vbscript):/i.test(a.value.trim()))node.removeAttribute(a.name);
    for(const image of doc.images){const src=image.getAttribute('src')||'';if(src.endsWith('insertcoin.gif'))image.src=api.animation||'/coin-insert.gif';else if(src.includes('blaze-logo')||src.endsWith('logo-small.png')){if(theme.image_logo)image.src=theme.image_logo;else image.remove();}else if(!/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(src)){warnings.add('Missing local image: '+src);image.removeAttribute('src');image.alt='Image not imported';}}
    for(const media of doc.querySelectorAll('audio,video,source')){media.remove();warnings.add('Use Customer sounds to assign local audio.');}
    const style=document.createElement('style');style.textContent=baseCSS+'\n'+[...doc.querySelectorAll('style')].map(s=>css(s.textContent)).join('\n')+'\n'+css(theme.custom_css||'');doc.querySelectorAll('style').forEach(n=>n.remove());
    const page=document.createElement('div');page.className='lpb-page';for(const a of [...doc.body.attributes])if(['class','style'].includes(a.name)){if(a.name==='class')page.className+=' '+a.value;else page.setAttribute(a.name,a.value);}page.append(...doc.body.childNodes);
    const feedback=document.createElement('output');feedback.className='lpb-feedback';feedback.setAttribute('aria-live','polite');page.append(feedback);root.replaceChildren(style,page);
    const pickStyle=node=>{if(!node)return {};const computed=getComputedStyle(node);return Object.fromEntries(['color','background-color','border-color','border-radius','box-shadow','font-family'].map(k=>[k,computed.getPropertyValue(k)]));};
    api.skin?.({card:pickStyle(root.querySelector('.modal-content')),button:pickStyle(root.querySelector('.insert_coin_button'))});
    for(const node of root.querySelectorAll('.rconvert'+CSS.escape(String(context().rates[0].pulses))))node.textContent=api.duration(context().rates[0].time);
    // Navigation-only links retain attribution; forms never submit to old LPB endpoints.
    for(const a of root.querySelectorAll('a[target="_blank"]'))a.rel='noopener noreferrer';
    for(const button of root.querySelectorAll('button,input[type=button],input[type=submit]')){if(!button.matches('.insert_coin_button,#pfunc,#sub-voucher,#done,#donecoin,#stopcoin,[data-toggle],[data-dismiss]')){button.disabled=true;button.title='This legacy control has no Blaze handler';warnings.add('Unsupported control: '+(button.id||button.textContent.trim()));}}
    errors=[...warnings];update();
   }catch(e){errors=[e.message];root.replaceChildren();const p=document.createElement('p');p.textContent='Theme could not be rendered: '+e.message;root.append(p);}
   report();
  }
  function update(){if(!enabled)return;const m=api.model(),next=JSON.stringify([m.slots,m.selected]);if(next!==key){key=next;build();return;}const text=(id,value)=>{const el=root.getElementById(id);if(el)el.textContent=value;};text('status',m.blocked||(m.paused?'Paused':m.remaining?'Connected':'Disconnected'));text('rtime',api.time());text('remaindata',m.quota||'');const pause=root.getElementById('pfunc');if(pause){pause.textContent=m.paused?'Resume Time':'Pause Time';pause.disabled=!m.remaining;}for(const b of root.querySelectorAll('.insert_coin_button'))b.disabled=!m.slots.length;}
  root.addEventListener('submit',event=>event.preventDefault());
  root.addEventListener('click',async event=>{
   const button=event.target.closest('button,a,input[type=button],input[type=submit],[data-toggle]');if(!button||button.disabled)return;
   const feedback=root.querySelector('.lpb-feedback');
   try{
    if(button.matches('.insert_coin_button')){event.preventDefault();root.querySelectorAll('.modal.show').forEach(m=>m.classList.remove('show'));await api.insert(button.value==='zxcv'?api.model().slots[0]?.id:button.value);}
    else if(button.id==='pfunc'){await api.act(api.model().paused?'resume':'pause');}
    else if(button.id==='sub-voucher'){await api.act('redeem '+(root.getElementById('vcode')?.value||'').trim());}
    else if(['done','donecoin','stopcoin'].includes(button.id))await api.done();
    else if(button.hasAttribute('data-dismiss'))button.closest('.modal')?.classList.remove('show');
    else if(button.hasAttribute('data-toggle')){event.preventDefault();const id=(button.dataset.target||button.getAttribute('href')||'').replace(/^#/,'');root.getElementById(id)?.classList.toggle('show');if(id==='popup'){const modal=root.getElementById(id);let bonus=modal.querySelector('.lpb-bonus');if(!bonus){bonus=document.createElement('div');bonus.className='lpb-bonus';modal.querySelector('.modal-body').append(bonus);}bonus.replaceChildren();for(const [amount,seconds,validity] of await api.promotions()){const line=document.createElement('p');line.textContent='₱'+(+amount/100).toFixed(2)+': '+api.duration(+seconds)+' extra (highest tier per purchase)'+(+validity?' · valid '+(+validity/3600)+' hours from first coin':'');bonus.append(line);}}}
    if(feedback)feedback.textContent=api.message();update();
   }catch(e){if(feedback)feedback.textContent=e.message;}
  });
  return {setTheme(next){theme=next;enabled=detected(theme.custom_html);host.hidden=!enabled;document.body.classList.toggle('lpb-active',enabled);key=JSON.stringify([api.model().slots,api.model().selected]);if(enabled)build();else{root.replaceChildren();api.skin?.(null);errors=[];report();}return enabled;},update,tick(){if(enabled){const t=root.getElementById('rtime');if(t)t.textContent=api.time();}},get issues(){return errors;}};
 }
 return {detected,compile,create};
})();
