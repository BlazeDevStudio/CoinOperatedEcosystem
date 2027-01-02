(()=>{
 const form=el('schedule-form');if(!form)return;
 const names={free_time:'Free time',set_rate:'Change rate',reset_rate:'Use station rate',lamp_on:'Lamp on',lamp_off:'Lamp off',firewall:'Rebuild firewall',restart:'Restart Blaze',reboot:'Reboot router'};
 let rules=[];
 BlazeUnits.mount('schedule-free-seconds','time',{label:'Free time per eligible customer',max:2592000});
 BlazeUnits.mount('schedule-rate-seconds','time');BlazeUnits.mount('schedule-rate-cents','money');
 function controllers(){return (el('slotlist')?.textContent||'').split('\n').filter(s=>s.includes('·')).map(s=>s.trim().split(/\s+/)[0]).filter(s=>/^[A-Za-z0-9_-]{1,32}$/.test(s));}
 function options(id,rows){const select=el(id),old=select.value;select.replaceChildren(...rows.map(([v,t])=>new Option(t,v)));if(rows.some(([v])=>v===old))select.value=old;}
 function fields(){
  const kind=el('schedule-kind').value,lamp=kind.startsWith('lamp_'),free=kind==='free_time',price=kind==='set_rate',reset=kind==='reset_rate';
  options('schedule-slot',controllers().map(id=>[id,id]));
  options('schedule-scope',[...(free?[['all','All observed guest networks']]:price?[['default','Station rate (inherited controllers)']]:[]),...controllers().map(id=>[id,free?id+' — its configured VLAN eligibility':id])]);
  for(const [name,visible] of [['slot',lamp],['scope',free||price||reset],['free',free],['rate',price],['money',price]]){
   const label=el('schedule-'+name+'-label');label.hidden=!visible;label.querySelectorAll('input,select').forEach(n=>n.disabled=!visible);
  }
  el('schedule-slot').required=lamp;el('schedule-scope').required=free||price||reset;
  el('schedule-help').textContent=free?'Adds time once to recently reachable guest MACs. Stale/offline neighbours, blocked or exhausted customers and active coin collections are skipped. Paused credit stays paused. Controller scope uses that controller’s VLAN binding; an unbound controller accepts all guest links. This does not reset validity, data or speed limits.':price?'Sets an absolute time/value per pulse for new purchases. Promotions usually change time; keep value equal to the acceptor’s actual pulse value. Open coin purchases retain their captured rate. Create a second rule to restore regular pricing.':reset?'Removes this controller’s override so new purchases inherit the station rate.':'Lamp actions disable the older night-lamp time schedule for that controller. Maintenance may disconnect clients; firewall rebuilding restarts Blaze services.';
 }
 function describe(kind,arg){const parts=arg.split(':');if(kind==='free_time')return duration(+parts[1])+' · '+(parts[0]==='all'?'all reachable guests':parts[0]+' VLAN eligibility');if(kind==='set_rate')return (parts[0]==='default'?'Station':parts[0])+': '+duration(+parts[1])+' / '+cash(parts[2])+' per pulse';if(kind==='reset_rate')return arg+' inherits station';return arg==='-'?'—':arg;}
 function edit([id,kind,minute,arg]){
  el('schedule-id').value=id;el('schedule-kind').value=kind;el('schedule-time').value=minute;fields();const a=arg.split(':');
  if(kind==='free_time'){el('schedule-scope').value=a[0];BlazeUnits.set('schedule-free-seconds',a[1]);}
  if(kind==='set_rate'){el('schedule-scope').value=a[0];BlazeUnits.set('schedule-rate-seconds',a[1]);BlazeUnits.set('schedule-rate-cents',a[2]);}
  if(kind==='reset_rate')el('schedule-scope').value=arg;
  if(kind.startsWith('lamp_'))el('schedule-slot').value=arg;
  el('schedule-status').textContent='Editing '+id+'. Saving does not reset its daily run record.';form.scrollIntoView({behavior:'smooth'});
 }
 async function action(body){try{el('schedule-status').textContent=await command(body);if(body.startsWith('scheduler-run ')&&['free_time','set_rate','reset_rate'].includes(rules.find(r=>r[0]===body.split(' ')[1])?.[1]))await refresh();await load();}catch(e){el('schedule-status').textContent=e.message;}}
 async function load(){
  try{
   const [list,log,info]=await Promise.all([command('scheduler-list'),command('scheduler-log'),command('scheduler-info')]);
   const [day,time,zone,available]=info.split('|');el('schedule-clock').textContent='Router clock: '+day+' '+time+' '+zone+(available==='1'?'':' · native cron unavailable');
   form.querySelector('button').disabled=available!=='1';rules=list.split('\n').filter(Boolean).map(s=>s.split('|'));el('schedule-rows').replaceChildren();
   for(const row of rules){const [id,kind,minute,arg,enabled]=row;tableRow(el('schedule-rows'),[id,names[kind]||kind,minute,describe(kind,arg),enabled==='1'?'Enabled':'Disabled','']);const cell=el('schedule-rows').lastChild.lastChild;
    for(const [label,handler] of [['Edit',()=>edit(row)],[enabled==='1'?'Disable':'Enable',()=>action('scheduler-'+(enabled==='1'?'disable':'enable')+' '+id)],['Run if due',()=>action('scheduler-run '+id)],['Delete',()=>action('scheduler-delete '+id)]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=handler;cell.append(b);}
   }
   el('schedule-runs').replaceChildren();for(const line of log.split('\n').filter(Boolean)){const row=line.split('|');row[3]=names[row[3]]||row[3];tableRow(el('schedule-runs'),row);}
   if(!log)tableRow(el('schedule-runs'),['No recorded runs yet.']);
   fields();
  }catch(e){el('schedule-status').textContent=e.message;}
 }
 el('schedule-kind').onchange=fields;
 form.onsubmit=async event=>{
  event.preventDefault();try{
   const kind=el('schedule-kind').value,scope=el('schedule-scope').value;
   const arg=kind==='free_time'?scope+':'+BlazeUnits.read('schedule-free-seconds'):kind==='set_rate'?scope+':'+BlazeUnits.read('schedule-rate-seconds')+':'+BlazeUnits.read('schedule-rate-cents'):kind==='reset_rate'?scope:kind.startsWith('lamp_')?el('schedule-slot').value:'-';
   await action(['scheduler-save',el('schedule-id').value.trim(),kind,el('schedule-time').value,arg].join(' '));
  }catch(e){el('schedule-status').textContent=e.message;}
 };
 if(location.protocol==='file:'){
  const label=document.createElement('label');label.textContent='Offline preview only: simulated router date and time';const input=document.createElement('input');input.id='schedule-demo-clock';input.type='datetime-local';const now=new Date();input.value=station.scheduleDemoClock||new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,16);input.onchange=()=>{station.scheduleDemoClock=input.value;remember();load();};label.append(input);el('schedule-clock').after(label);
 }
 window.addEventListener('blaze-refresh',fields);window.addEventListener('hashchange',()=>{if(location.hash==='#scheduler')load();});fields();if(location.hash==='#scheduler')load();
})();
