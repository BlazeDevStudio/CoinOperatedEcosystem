const el=id=>document.getElementById(id);
const managementMount=location.pathname.startsWith('/pisowifiadmin/');
const stationBase=managementMount?'/pisowifiadmin':'';
if(managementMount && location.pathname.endsWith('/dashboard.html'))history.replaceState({},'',stationBase+'/'+location.hash);
const cash=c=>'₱'+(Number(c)/100).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2});
const duration=s=>Math.floor(s/60)+'m '+(s%60)+'s';
const token=location.hash.slice(1);
if(/^[0-9a-f]{64}$/.test(token)){sessionStorage.setItem('blaze-admin',token);history.replaceState({},'',location.pathname)}
function selectPage(){
 const id=location.hash.slice(1),current=document.querySelectorAll('article');
 const permitted=!document.body.dataset.role||document.body.dataset.role==='admin'||['overview','sessions','reports','logs'].includes(id);
 const show=permitted&&[...current].some(x=>x.id===id)?id:'overview';
 current.forEach(x=>x.hidden=x.id!==show);
 document.querySelectorAll('nav a').forEach(a=>{if(a.hash==='#'+show)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 el('result').textContent='';
}
async function command(body){
 const headers={'Content-Type':'application/vnd.blazepiso.command'};
 const key=sessionStorage.getItem('blaze-admin');if(location.protocol==='http:'&&key)headers.Authorization='Bearer '+key;
 const res=await fetch(managementMount?'/cgi-bin/pisowifiadmin/access':'/cgi-bin/manage',{method:'POST',headers,body,cache:'no-store',credentials:'same-origin'});
 const text=(await res.text()).trim();if(!res.ok)throw Error(text||'Sign-in required');return text;
}
async function refresh(){
 const [summary,info]=await Promise.all([command('summary'),command('overview')]);
 const [rate,total,...sessions]=summary.split('\n');const [sec,cents]=rate.split('|'),[count,sales]=total.split('|');
 BlazeUnits.set('seconds',sec);BlazeUnits.set('cents',cents);el('current-rate').textContent=cash(cents)+' for '+duration(Number(sec));
 el('sales').textContent=cash(sales);el('transactions').textContent=count+' transactions';
 const parsed=sessions.filter(Boolean).map(x=>x.split('|'));el('paid').textContent=parsed.filter(x=>Number(x[2])>0&&Number(x[3])===0).length;
 const rows=el('clients');rows.replaceChildren();for(const [mac,ip,s,p] of parsed){const tr=rows.insertRow();for(const v of [mac,ip,duration(Number(s)),Number(p)?'Paused':Number(s)?'Active':'Expired'])tr.insertCell().textContent=v}
 if(!parsed.length){const cell=rows.insertRow().insertCell();cell.colSpan=4;cell.textContent='No purchased sessions'}
 const [edition,model,gateway,up,memory,free,...slots]=info.split('\n');
 el('edition').textContent='Blaze PisoWiFi · '+edition;el('model').textContent=el('device').textContent=model;el('gateway').textContent='http://'+gateway+'/';el('uptime').textContent=Math.floor(Number(up)/3600)+'h '+Math.floor(Number(up)%3600/60)+'m';el('memory').textContent=memory;el('disk').textContent=free;
 el('online').textContent=slots.filter(s=>s.endsWith('|online')).length;el('configured').textContent=slots.filter(Boolean).length+' configured';el('slotlist').textContent=slots.map(s=>s.split('|').join('   ·   ')).join('\n')||'No controllers';
 window.dispatchEvent(new Event('blaze-refresh'));
}
async function act(action){try{
 let text=await command(action);
 if(action.startsWith('voucher ') && el('voucher-find')) await loadInventory();
 if(action==='daily')text=text.split('\n').filter(Boolean).map(s=>{const [date,n,c]=s.split('|');return date+'   '+n+' transactions   '+cash(c)}).join('\n')||'No sales yet';
 if(action==='history')text=text.split('\n').filter(Boolean).map(s=>{const [date,id,p,c,t]=s.split('|');return date+'   '+id+'   '+p+' pulses   '+cash(c)+'   '+duration(Number(t))}).join('\n')||'No transactions yet';
 el('result').textContent=text;
 if(/^(rate |revoke |pair )/.test(action))await refresh();
 }catch(e){el('result').textContent=e.message}}
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>act(b.dataset.action);
for(const b of document.querySelectorAll('[data-form]'))b.onclick=()=>{try{const [action,...args]=b.dataset.form.split(' ');act([action,...args.map(k=>BlazeUnits.read(k))].join(' '));}catch(e){el('result').textContent=e.message;}};
el('refresh').onclick=()=>refresh().catch(e=>el('result').textContent=e.message);
window.addEventListener('hashchange',selectPage);selectPage();el('refresh').click();

// Hardware and scheduler panels are kept in the main dashboard script so the
// offline preview exercises the same controls as the router build.
(()=>{
 const table=(id,rows)=>{const t=el(id);if(!t)return;t.replaceChildren();for(const r of rows){const row=t.insertRow();for(const v of r)row.insertCell().textContent=v;}};
 async function usb(){try{const lines=(await command('usb-inventory')).split('\n').filter(Boolean);table('usb-rows',lines.slice(1).map(x=>x.split('|')));el('usb-status').textContent=(lines.length-1)+' device entries. Detection is read-only.';}catch(e){el('usb-status').textContent=e.message;}}
 async function gpio(){try{const lines=(await command('gpio-inventory')).split('\n').filter(Boolean);table('gpio-rows',lines.slice(1).map(x=>x.split('|')));el('gpio-status').textContent=(lines.length-1)+' GPIO entries. No line was claimed.';}catch(e){el('gpio-status').textContent=e.message;}}
 async function schedule(){try{const lines=(await command('scheduler-list')).split('\n').filter(Boolean);table('schedule-rows',lines.map(x=>[...x.split('|'),'']));document.querySelectorAll('#schedule-rows tr').forEach((row,i)=>{const id=lines[i].split('|')[0],cell=row.lastElementChild,del=document.createElement('button');del.type='button';del.textContent='Delete';del.onclick=async()=>{try{el('schedule-status').textContent=await command('scheduler-delete '+id);await schedule();}catch(e){el('schedule-status').textContent=e.message;}};cell.append(del);});}catch(e){el('schedule-status').textContent=e.message;}}
 if(el('usb-refresh'))el('usb-refresh').onclick=usb;if(el('gpio-refresh'))el('gpio-refresh').onclick=gpio;
 if(el('schedule-kind'))el('schedule-kind').onchange=()=>el('schedule-slot-label').hidden=!/^lamp_/.test(el('schedule-kind').value);
 if(el('schedule-form'))el('schedule-form').onsubmit=async e=>{e.preventDefault();try{const arg=/^lamp_/.test(el('schedule-kind').value)?el('schedule-slot').value:'-';el('schedule-status').textContent=await command(['scheduler-save',el('schedule-id').value.trim(),el('schedule-kind').value,el('schedule-time').value,arg].join(' '));await schedule();}catch(err){el('schedule-status').textContent=err.message;}};
 function slots(){const select=el('schedule-slot');if(!select)return;select.replaceChildren();for(const row of (el('slotlist')?.textContent||'').split('\n').filter(Boolean)){const id=row.split(/\s+/)[0];if(/^[A-Za-z0-9_-]+$/.test(id))select.add(new Option(id,id));}}
 window.addEventListener('blaze-refresh',slots);window.addEventListener('hashchange',()=>{if(location.hash==='#usb')usb();if(location.hash==='#gpio')gpio();if(location.hash==='#scheduler'){slots();schedule();}});
 if(location.hash==='#usb')usb();if(location.hash==='#gpio')gpio();if(location.hash==='#scheduler'){slots();schedule();}
})();



// Replace the studio's legacy fixed media guard with the measured storage
// capacity exposed by the router. The same hook runs in the offline preview.
window.addEventListener('load',()=>setTimeout(async()=>{
 try{
  const raw=await command('media-capacity'),[edition,free,item,total]=raw.split('|');window.blazeMediaLimits={edition,free:Number(free),item:Number(item),total:Number(total),count:edition==='Full'&&Number(free)>=30720?256:24};window.blazeDesignLimit=edition==='Full'&&Number(free)>=30720?Number(free)*1024-1048576:edition==='UltraLight'?8192:196608;const note=document.getElementById('media-capacity-note');
  const description=edition==='Full'&&Number(free)>=30720?'Full edition: media is limited by writable storage, with a 1 MiB accounting reserve.':'Lite edition: compact media limits protect the ledger and services.';if(note)note.textContent=description;document.querySelectorAll('.media-library p').forEach(p=>p.textContent=description);
  const upload=document.getElementById('media-upload'),name=document.getElementById('media-name');
  if(!upload||!name)return;
  upload.onchange=async()=>{try{const file=upload.files[0];if(!file)return;const allowed=['image/png','image/jpeg','image/webp','audio/mpeg'];if(!allowed.includes(file.type)||file.size>Number(item))throw Error('Choose a supported image or MP3 within the available router storage.');const value=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});const target=document.getElementById('media-status');target.textContent=await command('media-save '+name.value.trim()+'\n'+value);document.getElementById('media-refresh')?.click();}catch(e){document.getElementById('media-status').textContent=e.message;}finally{upload.value='';}};
  const importer=document.getElementById('studio-import');if(importer)importer.onchange=async()=>{try{const file=importer.files[0];if(!file)return;const data=JSON.parse(await file.text());if(data.format!=='blaze-portal-v1'||!data.theme)throw Error('Choose an exported Blaze portal design.');const idMap={splash_html:'splash-html',splash_css:'splash-css'};for(const key of ['custom_html','custom_css','splash_html','splash_css','brand','tagline','coin_label','buy_label','voucher_label','details_title','footer','accent','accent2','background','text','radius','show_pause','show_voucher','show_details']){const field=document.getElementById(idMap[key]||key);if(field&&typeof data.theme[key]==='string'){field.value=data.theme[key];field.dispatchEvent(new Event('input',{bubbles:true}));}}document.getElementById('theme-status').textContent='Design imported into draft. Review before publishing.';}catch(e){document.getElementById('theme-status').textContent=e.message;}finally{importer.value='';}};
 }catch{}
},0));

let inventoryPage=0, inventoryRequest=0;
function tableRow(table,values){
 const row=table.insertRow();
 for(const value of values)row.insertCell().textContent=value;
}
async function loadInventory(cursor=0){
 const request=++inventoryRequest,table=el('voucher-rows'),more=el('voucher-more');
 more.hidden=true;table.replaceChildren();el('inventory-message').textContent='Loading vouchers…';
 try{
  const prefix=el('voucher-prefix').value.trim().toLowerCase() || '-';
  const result=await command(['vouchers',el('voucher-state').value,prefix,cursor].join(' '));
  if(request!==inventoryRequest)return;
  const rows=result.split('\n').filter(Boolean).map(line=>line.split('|'));
  for(const [,code,seconds,state] of rows.slice(0,50))tableRow(table,[code,duration(Number(seconds)),state]);
  more.hidden=rows.length<=50;
  if(!more.hidden)inventoryPage=rows[49][0];
  el('inventory-message').textContent=rows.length?'':'No matching vouchers';
 }catch(e){if(request===inventoryRequest)el('inventory-message').textContent=e.message;}
}
async function openReports(){
 if(location.hash!=='#reports' || !el('voucher-find'))return;
 loadInventory();
 const table=el('periods');table.replaceChildren();
 try{
  const result=await command('periods');table.replaceChildren();
  for(const line of result.split('\n').filter(Boolean)){
   const [period,count,cents]=line.split('|');tableRow(table,[period,count,cash(cents)]);
  }
 }catch(e){tableRow(table,[e.message]);}
}
if(el('voucher-find')){
 el('voucher-find').onsubmit=event=>{event.preventDefault();loadInventory();};
 el('voucher-more').onclick=()=>loadInventory(inventoryPage);
 window.addEventListener('hashchange',openReports);
 el('refresh').addEventListener('click',openReports);
 openReports();
}

async function loadSystemSettings(){
 if(location.hash!=='#system')return;
 const form=el('system-settings');
 try{
  const [name,zone,ntp,time,version,zoneName,servers]=(await command('system-get')).split('\n');
  const zoneRows=(await command('system-zones')).split('\n').filter(Boolean).map(r=>r.split('|'));
  el('system-zone').replaceChildren(...zoneRows.map(r=>new Option(r[0],r[0])));
  el('system-name').value=name;
  const zones=el('system-zone');
  const selected=zoneRows.find(r=>r[0]===zoneName&&r[1]===zone)?.[0]||'current';
  if(selected==='current')zones.add(new Option('Keep current: '+(zoneName||zone),'current'));
  zones.value=selected;el('system-servers').value=(servers||'').split(/\s+/).filter(Boolean).join('\n');el('system-ntp').checked=ntp!=='0';
  el('system-time').textContent=time;el('system-version').textContent=version;
  form.querySelector('button').disabled=false;
 }catch(e){el('system-status').textContent=e.message;}
}
el('system-settings').onsubmit=async event=>{
 event.preventDefault();const button=event.currentTarget.querySelector('button');button.disabled=true;
 try{el('system-status').textContent=await command(['system-save',el('system-name').value.trim(),el('system-zone').value,el('system-ntp').checked?1:0,el('system-servers').value.trim().split(/\s+/).filter(Boolean).join(',')||'-'].join(' '));await loadSystemSettings();}
 catch(e){el('system-status').textContent=e.message;}finally{button.disabled=false;}
};
async function loadNetworkSettings(){
 if(location.hash!=='#network')return;
 try{const [total,per]=(await command('bandwidth-get')).split(/\s+/);BlazeUnits.set('totalrate',total);if(el('clientrate'))BlazeUnits.set('clientrate',per);}
 catch(e){el('result').textContent=e.message;}
}
for(const fn of [loadSystemSettings,loadNetworkSettings]){window.addEventListener('hashchange',fn);el('refresh').addEventListener('click',fn);fn();}

// Bounded client measurements. Offline demos never contact a speed endpoint.
(()=>{
 const wan=el('wan');if(!wan)return;
 const section=document.createElement('section');section.innerHTML='<h2>Internet speed test</h2><p>Measures the connection used by this browser, including its Wi-Fi or Ethernet link. Quick uses up to 1 MB; detailed uses up to 17 MB. HTTP latency includes browser and server overhead.</p><button id="speed-quick">Quick test</button><button id="speed-thorough">Detailed test</button><button id="speed-stop" disabled>Stop</button><output id="speed-result" aria-live="polite"></output>';wan.append(section);
 const output=el('speed-result'),buttons=[el('speed-quick'),el('speed-thorough')];let controller;
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
 async function run(detailed){
  if(location.protocol==='file:'){output.textContent='Offline simulation: download 42 Mbps; idle latency 18 ms; jitter 2 ms; loaded latency 24 ms. No network request sent.';return;}
  controller=new AbortController();buttons.forEach(b=>b.disabled=true);el('speed-stop').disabled=false;output.textContent='Measuring…';
  async function request(bytes){const started=performance.now(),timer=setTimeout(()=>controller.abort(),20000);try{const r=await fetch('https://speed.cloudflare.com/__down?bytes='+bytes+'&blaze='+Math.random(),{cache:'no-store',signal:controller.signal});if(!r.ok)throw Error('Measurement service returned HTTP '+r.status);const raw=await r.arrayBuffer();if(raw.byteLength!==bytes)throw Error('Incomplete measurement response');return performance.now()-started;}finally{clearTimeout(timer);}}
  try{
   await request(0);const idle=[];for(let i=0;i<(detailed?6:2);i++)idle.push(await request(0));
   const loaded=[],sizes=detailed?[1000000,5000000,10000000]:[1000000];let bytes=0,elapsed=0;
   for(const size of sizes){let active=true;const transfer=request(size).finally(()=>active=false);const probes=detailed?(async()=>{while(active){const t=await request(0);if(active)loaded.push(t);await new Promise(r=>setTimeout(r,150));}})():Promise.resolve();elapsed+=await transfer;await probes;bytes+=size;}
   const jitter=mean(idle.slice(1).map((x,i)=>Math.abs(x-idle[i])));
   output.textContent='Download '+(bytes*8/elapsed/1000).toFixed(2)+' Mbps · idle HTTP latency '+mean(idle).toFixed(1)+' ms · jitter '+jitter.toFixed(1)+' ms'+(detailed?(loaded.length?' · loaded latency '+mean(loaded).toFixed(1)+' ms · increase under download load '+Math.max(0,mean(loaded)-mean(idle)).toFixed(1)+' ms':' · transfer too short for loaded-latency samples'):'')+'. Browser estimate; upload and router-only WAN speed are not measured.';
  }catch(e){controller.abort();output.textContent=e.name==='AbortError'?'Test stopped or timed out.':'Measurement failed: '+e.message;}finally{buttons.forEach(b=>b.disabled=false);el('speed-stop').disabled=true;}
 }
 buttons[0].onclick=()=>run(false);buttons[1].onclick=()=>run(true);el('speed-stop').onclick=()=>controller?.abort();
})();
