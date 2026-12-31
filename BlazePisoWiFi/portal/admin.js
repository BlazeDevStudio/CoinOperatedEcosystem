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
 el('seconds').value=sec;el('cents').value=cents;el('current-rate').textContent=cash(cents)+' for '+duration(Number(sec));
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
for(const b of document.querySelectorAll('[data-form]'))b.onclick=()=>{const [action,...args]=b.dataset.form.split(' ');act([action,...args.map(k=>el(k).value.trim())].join(' '))};
el('refresh').onclick=()=>refresh().catch(e=>el('result').textContent=e.message);
window.addEventListener('hashchange',selectPage);selectPage();el('refresh').click();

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
 try{const [total,per]=(await command('bandwidth-get')).split(/\s+/);el('totalrate').value=total;if(el('clientrate'))el('clientrate').value=per;}
 catch(e){el('result').textContent=e.message;}
}
for(const fn of [loadSystemSettings,loadNetworkSettings]){window.addEventListener('hashchange',fn);el('refresh').addEventListener('click',fn);fn();}
