const stateKey='blaze-review-station-v1', notesKey='blaze-review-notes-v1';
const demoMac='02:00:00:00:00:21';
function getSaved(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
let storageOK=true;
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{storageOK=false;}}
function fresh(){
 const now=Date.now();
 const sales=[['slot1',3,360],['slot1',2,110],['slot2',5,80],['slot1',1,12]].map(([slot,n,minutes])=>({slot,stamp:now-minutes*60000,pulses:n,cents:n*100,seconds:n*600}));
 return {seconds:600,cents:100,theme:{...factoryTheme},slots:{slot1:'esp',slot2:'usb'},macPolicies:{},sales,
 sessions:[{mac:demoMac,ip:'12.6.20.21',end:0,held:0},{mac:'02:00:00:00:00:32',ip:'12.6.20.32',end:now+1340000,held:0},{mac:'02:00:00:00:00:45',ip:'12.6.20.45',end:0,held:720}],vouchers:{},band:[0,0]};
}
let station=getSaved(stateKey,null)||fresh();
let actor='admin', users=new Map([['admin','review123']]);station.roles={};
let transferReview=null;
let coinWindow=getSaved('blaze-review-purchase',null), sequence=Date.now();
const remember=()=>{persist(stateKey,station);persist('blaze-review-purchase',coinWindow);};
const left=s=>s.held||Math.max(0,Math.ceil((s.end-Date.now())/1000));
function num(x,min,max){const n=Number(x);if(!/^\d+$/.test(x)||!Number.isSafeInteger(n)||n<min||n>max)throw Error('Enter a whole number from '+min+' to '+max+'.');return n;}
function demand(condition,message){if(!condition)throw Error(message);}
const customer=()=>station.sessions.find(s=>s.mac===demoMac);
function customerPolicy(owner){return station.customerPolicies?.[owner]||{deadline:0,quota:0,used:0,up:0,down:0};}
function policyRow(s){const p=customerPolicy(s.mac);return [s.mac,s.ip,p.deadline,p.quota,p.used,p.up,p.down,'simulated'].join('|');}
function policyEligible(owner,validity=0,quota=0){const p=customerPolicy(owner);demand(validity>0||!p.deadline||p.deadline*1000>Date.now(),'Session validity has ended. Contact the operator.');demand(quota>0||!p.quota||p.used<p.quota,'Data allowance has been used. Contact the operator.');}
function grantAccess(owner,validity,quota,stamp=Date.now()){
 if(!validity&&!quota)return;station.customerPolicies??={};const p={...customerPolicy(owner)};
 if(validity)p.deadline=Math.max(p.deadline,Math.floor(stamp/1000)+validity);
 if(quota)p.quota=Math.max(p.quota,p.used)+quota;
 station.customerPolicies[owner]=p;
}
function coinTerms(slot){return station.coinTerms?.[slot]||station.coinTerms?.default||[0,0];}
function simulateTraffic(owner,upload,download,seconds){
 const s=station.sessions.find(s=>s.mac===owner);demand(s&&left(s)>0&&!s.held,'Customer is not authorized.');policyEligible(owner);
 const p=customerPolicy(owner),up=num(String(upload),0,1099511627776),down=num(String(download),0,1099511627776),elapsed=num(String(seconds),1,3600);
 const admittedUp=Math.min(up,p.up?p.up*1024*elapsed:up),admittedDown=Math.min(down,p.down?p.down*1024*elapsed:down),allowance=p.quota?Math.max(0,p.quota-p.used):Infinity;
 const passed=Math.min(admittedUp+admittedDown,allowance);if(p.quota){p.used+=passed;remember();}return {passed,blocked:up+down-passed};
}
function credit(n){const s=customer();s.end=Math.max(s.end,Date.now())+1000*(n+s.held);s.held=0;}
function changeAccount(body){
 const [a,current,old,name,pass]=body.split('\n');
 if(a==='accounts')return [actor,...users.keys()].join('\n');
 if(a==='accounts roles')return [...users.keys()].map(name=>name+'|'+(station.roles?.[name]||'admin')).join('\n');
 demand(users.get(actor)===current,'Enter your current demo password.');
 demand(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,31}$/.test(name),'Choose a valid demo username.');
 station.roles??={};
 if(a==='accounts role'){demand(users.has(old)&&old===name&&old!==actor,'Choose another existing account. Your own administrator role is preserved.');demand(['admin','operator','viewer'].includes(pass),'Invalid role');station.roles[old]=pass;return 'Account role updated.';}
 if(a==='accounts edit'&&old!==name)demand(!station.roles[old]||station.roles[old]==='admin','Restore administrator role before renaming.');
 if(a==='accounts remove'){delete station.roles[old];demand(old!==actor,'You are currently using this account.');demand(users.delete(old),'Account unavailable.');return 'Removed';}
 demand(a==='accounts add'||users.has(old),'Account unavailable.');
 demand((a==='accounts edit'&&name===old)||!users.has(name),'That username is already in use.');
 demand((!pass&&a==='accounts edit')||(pass.length>=8&&pass.length<=128),'Use 8–128 characters.');
 const value=pass||users.get(old);if(a==='accounts edit'){users.delete(old);if(actor===old)actor=name;}
 users.set(name,value);return 'Saved';
}
function scheduleClock(){
 const d=station.scheduleDemoClock?new Date(station.scheduleDemoClock):new Date();demand(Number.isFinite(d.getTime()),'Choose a valid simulated clock.');
 return [d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')];
}
function validateSchedule(kind,arg){
 const a=arg.split(':'),slot=id=>Object.hasOwn(station.slots,id);
 if(kind==='free_time'){demand(a.length===2&&(a[0]==='all'||slot(a[0])),'Choose an eligible guest network.');num(a[1],1,2592000);}
 else if(kind==='set_rate'){demand(a.length===3&&(a[0]==='default'||slot(a[0])),'Choose a rate scope.');num(a[1],1,86400);num(a[2],1,100000);}
 else if(kind==='reset_rate'||kind==='lamp_on'||kind==='lamp_off')demand(slot(arg),'Choose a controller.');
 else demand(['restart','reboot','firewall'].includes(kind)&&arg==='-','Unsupported scheduled action.');
}
function priceScheduleConflict(id,kind,minute,arg){
 if(!['set_rate','reset_rate'].includes(kind))return;
 const scope=arg.split(':')[0];demand(!Object.entries(station.schedules||{}).some(([other,r])=>other!==id&&r[3]===1&&r[1]===minute&&['set_rate','reset_rate'].includes(r[0])&&r[2].split(':')[0]===scope),'Another enabled price rule targets this scope in the same minute. Choose another time or disable it first.');
}
function runSchedule(id){
 const row=station.schedules?.[id];demand(row&&row[3]===1,'Rule is missing or disabled.');const [kind,minute,arg]=row;validateSchedule(kind,arg);
 const [day,time]=scheduleClock();demand(Number(day.slice(0,4))>=2024&&time===minute,'Rule is not due in the simulated router-local minute.');station.scheduleRuns??=[];
 if(station.scheduleRuns.some(r=>r.id===id&&r.day===day))return 'No change: already recorded for this local day.';
 let affected=0,state='applied';const now=Date.now();
 if(kind==='free_time'){
  const [scope,raw]=arg.split(':'),seconds=Number(raw),seen=new Set();
  const observed=station.demoObservedGuests||station.sessions.map(s=>({mac:s.mac,ip:s.ip,state:'REACHABLE',vlan:s.mac===demoMac?(station.demoVlan||0):0}));
  for(const g of observed){
   if(seen.has(g.mac)||!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(g.mac)||!['REACHABLE','DELAY','PROBE'].includes(g.state))continue;seen.add(g.mac);
   const bound=scope==='all'?'0':station.network?.vendoBindings?.[scope]||'0';if(bound!=='0'&&bound!==String(g.vlan||0))continue;
   const policy=customerPolicy(g.mac);if(station.macPolicies?.[g.mac]==='block'||policy.deadline&&policy.deadline*1000<=now||policy.quota&&policy.used>=policy.quota)continue;
   if(g.mac===demoMac&&coinWindow&&!coinWindow.done&&coinWindow.expires>=now-8000)continue;
   let customer=station.sessions.find(s=>s.mac===g.mac);if(!customer){customer={mac:g.mac,ip:g.ip,end:0,held:0};station.sessions.push(customer);}
   customer.ip=g.ip;if(customer.held)customer.held+=seconds;else customer.end=Math.max(customer.end,now)+seconds*1000;
   station.adjustments??=[];station.adjustments.push([new Date().toLocaleString(),g.mac,seconds,'schedule:'+id]);affected++;
  }
 }else if(kind==='set_rate'){
  const [scope,seconds,cents]=arg.split(':');if(scope==='default'){station.seconds=Number(seconds);station.cents=Number(cents);}else{station.slotRates??={};station.slotRates[scope]=[Number(seconds),Number(cents)];}affected=1;
 }else if(kind==='reset_rate'){affected=station.slotRates?.[arg]?1:0;delete (station.slotRates||{})[arg];}
 else if(kind==='lamp_on'||kind==='lamp_off'){station.lamps??={};station.lamps[arg]=[0,'18:00','06:00',kind==='lamp_on'?1:0];affected=1;}
 else state='dispatched';
 station.scheduleRuns.push({id,day,kind,arg,stamp:now,state,affected,actor:station.scheduleActors?.[id]||actor});remember();return 'Scheduled action '+state+' once for this local day (offline simulation).';
}
async function mockAdmin(body){
 const first=body.split('\n')[0],op=first.split(' ')[0],action=op==='accounts'?first.replace(' ','-'):op;
 const changes=new Set('media-save media-delete domain-save domain-delete transfer-apply accounts-add accounts-edit accounts-remove accounts-role themes-save themes-delete net-apply net-confirm net-rollback coin-terms-save coin-terms-reset session-policy-save session-policy-reset system-action restore-apply bonus-save bonus-delete voucher-plan-save voucher-plan-delete voucher-plan-issue slot-rate-save slot-rate-reset customer-label-save controller-label-save voucher-policy-save appearance-save coin-policy-save session-manage voucher-batch lamp-save system-save publish rate revoke voucher remote-lamp remote-approve remote-save map-slot serial-reset bandwidth slot-delete scheduler-save scheduler-delete scheduler-disable scheduler-enable scheduler-run'.split(' '));
 let entry;if(changes.has(action)){station.adminAudit??=[];entry=[station.auditSequence=(station.auditSequence||0)+1,new Date().toLocaleString(),actor,action,'requested'];station.adminAudit.unshift(entry);station.adminAudit=station.adminAudit.slice(0,500);remember();}
 try{const result=await mockAdminImpl(body);if(entry)entry[4]='completed';return result;}catch(e){if(entry)entry[4]='denied';throw e;}finally{if(entry)remember();}
}
async function mockAdminImpl(body){
 const operation=body.split(/[ \n]/)[0],role=station.roles?.[actor]||'admin';
 const reads=['admin-audit','whoami','summary','overview','appearance-get','coin-policy-get','chart','periods','history','daily','report-range','slot-details','collection-log','adjustment-log','customer-labels','controller-labels','voucher-ledger','vouchers','voucher-plans','bonus-list','bonus-log','session-policy-list','session-policy-log','coin-terms','scheduler-list','scheduler-info','scheduler-log'];
 const writes=['session-manage','customer-label-save','voucher','voucher-batch','voucher-policy-save','voucher-plan-issue'];
 demand(role==='admin'||reads.includes(operation)||(role==='operator'&&writes.includes(operation)),'This account does not have permission for that operation.');

 if(body.startsWith('themes-')){station.themes??={};const [head,...rest]=body.split('\n'),[op,name]=head.split(' ');if(op==='themes-list')return Object.keys(station.themes).join('\n');if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(name||''))throw Error('Invalid theme name');if(op==='themes-load'){if(!Object.hasOwn(station.themes,name))throw Error('Theme unavailable');return JSON.stringify(station.themes[name]);}if(op==='themes-delete'){delete station.themes[name];remember();return 'Saved theme deleted.';}if(op==='themes-save'){if(!Object.hasOwn(station.themes,name)&&Object.keys(station.themes).length>=3)throw Error('Keep up to three themes.');const draft=JSON.parse(rest.join('\n'));const all={...station.themes,[name]:draft};if(new TextEncoder().encode(JSON.stringify(all)).length>393216)throw Error('Theme library limit is 384 KiB.');station.themes=all;remember();return 'Theme saved. Publish separately.';}}

 if(body.startsWith('net-'))return mockNetwork(body);
 const [op,a,b]=body.replace(/^migration-review\n/,'migration-review ').split(' ');
 if(body==='accounts'||body.startsWith('accounts '))return changeAccount(body);
 switch(op){
 case 'domain-list':return (station.domains||[]).map(r=>[r.name,r.mode,r.enabled,r.addresses.join(','),r.stamp].join('|')).join('\n');
 case 'domain-save':{
  const enabled=body.split(' ')[3];demand(a?.length<=253&&a.split('.').length>=2&&a.split('.').every(l=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))&&/[a-z]/.test(a.split('.').at(-1)),'Use an exact lowercase hostname. No URLs or wildcards.');demand(['allow','block'].includes(b)&&['0','1'].includes(enabled),'Invalid rule');station.domains??=[];demand(station.domains.filter(r=>r.name!==a).length<32,'The lightweight limit is 32 hostnames.');
  if(enabled==='1')demand(!a.endsWith('.invalid'),'No public IPv4 answer. The rule was not saved.');
  const row={name:a,mode:b,enabled:+enabled,addresses:['203.0.113.'+(1+[...a].reduce((n,c)=>n+c.charCodeAt(0),0)%200)],stamp:Math.floor(Date.now()/1000)};station.domains=station.domains.filter(r=>r.name!==a).concat(row);remember();return 'Saved in the offline preview. Addresses are simulated; no DNS or router traffic was sent.';
 }
 case 'domain-delete':station.domains=(station.domains||[]).filter(r=>r.name!==a);remember();return 'Domain rule removed.';
 case 'transfer-candidates':return station.sessions.map(r=>r.mac+'|'+r.ip).join('\n');
 case 'transfer-history':return (station.transfers||[]).slice().reverse().map(r=>r.join('|')).join('\n');
 case 'transfer-review':case 'transfer-apply':{
  const applying=op==='transfer-apply';if(applying)demand(transferReview&&transferReview.actor===actor&&transferReview.token===a&&transferReview.expires>Date.now(),'Transfer review expired.');
  const from=applying?transferReview.source:a,to=applying?transferReview.destination:b,ip=applying?transferReview.ip:body.split(' ')[3];
  const source=station.sessions.find(r=>r.mac===from),dest=station.sessions.find(r=>r.mac===to),policy=customerPolicy(from),targetPolicy=customerPolicy(to);
  demand(source&&dest&&dest.ip===ip&&from!==to,'Choose two different connected guest devices.');demand(left(source)>0,'Source has no remaining time.');demand(!policy.deadline||policy.deadline*1000>Date.now(),'Source validity has expired.');demand(!left(dest)&&!Object.values(targetPolicy).some(Number),'Destination already has time or a customer policy.');demand(!coinWindow||coinWindow.done||coinWindow.expires<Date.now()-8000||![from,to].includes(demoMac),'Finish the active coin purchase first.');
  const fingerprint=JSON.stringify([source.end,source.held,source.ip,policy.deadline,policy.quota,policy.up,policy.down]);
  if(!applying){transferReview={token:crypto.randomUUID().replaceAll('-',''),actor,source:from,destination:to,ip,expires:Date.now()+120000,fingerprint};return transferReview.token+'\nMove '+left(source)+' seconds to '+to+'. Validity, usage and speed limits move with it; old balance becomes zero.';}
  demand(fingerprint===transferReview.fingerprint,'Source changed since review. Review again.');station.transfers??=[];station.transfers.push([new Date().toLocaleString(),from,to,left(source),actor]);dest.end=source.end;dest.held=source.held;source.end=0;source.held=0;station.customerPolicies??={};station.customerPolicies[to]={...policy};delete station.customerPolicies[from];transferReview=null;remember();return 'Session moved once in the offline preview.';
 }
 case 'usb-diagnostics':return 'Offline fixture: USB-to-RS232 adapter detected, driver pl2303, /dev/ttyUSB0. No real USB access. Modem-line coin input is not the POLL/COIN/ACK protocol.';
 case 'usb-inventory':return 'category|node|vendor|product|driver|state\nserial|/dev/ttyUSB0|Prolific|USB-RS232 adapter|pl2303|present\nnetwork|eth2|Realtek|USB Ethernet|r8152|present';
 case 'gpio-inventory':return 'chip|line|name|state\ngpiochip0|16|coin-input|free\ngpiochip0|13|acceptor-enable|free\ngpiochip0|0|system-led|used';
 case 'media-capacity':return 'Full|65536|66060288|66060288';
 case 'scheduler-info':return scheduleClock().join('|')+'|SIMULATED|1';
 case 'scheduler-list':return Object.entries(station.schedules||{}).map(([id,v])=>[id,...v].join('|')).join('\n');
 case 'scheduler-log':return (station.scheduleRuns||[]).slice(-100).reverse().map(r=>[r.day,new Date(r.stamp).toLocaleString(),r.id,r.kind,r.arg,r.state,r.affected,r.actor].join('|')).join('\n');
 case 'scheduler-save':{const [,id,kind,minute,arg]=body.split(' ');demand(/^[A-Za-z0-9_-]{1,32}$/.test(id)&&/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(minute),'Invalid schedule.');validateSchedule(kind,arg);priceScheduleConflict(id,kind,minute,arg);station.schedules??={};station.schedules[id]=[kind,minute,arg,1];station.scheduleActors??={};station.scheduleActors[id]=actor;remember();return 'Schedule saved. Daily simulated router-local time.';}
 case 'scheduler-delete':delete (station.schedules||{})[a];remember();return 'Schedule deleted; its run history is retained.';
 case 'scheduler-disable':case 'scheduler-enable':demand(station.schedules?.[a],'Rule not found.');if(op==='scheduler-enable'){const r=station.schedules[a];validateSchedule(r[0],r[2]);priceScheduleConflict(a,r[0],r[1],r[2]);}station.schedules[a][3]=op==='scheduler-enable'?1:0;remember();return 'Schedule state saved.';
 case 'scheduler-run':return runSchedule(a);
 case 'admin-audit':return (station.adminAudit||[]).map(r=>r.join('|')).join('\n');
 case 'coin-terms':return ['default',...Object.keys(station.slots)].map(id=>[id,...coinTerms(id),id==='default'||station.coinTerms?.[id]?1:0].join('|')).join('\n');
 case 'coin-terms-save':case 'coin-terms-reset':{
  demand(a==='default'||Object.hasOwn(station.slots,a),'Unknown controller');station.coinTerms??={};
  if(op==='coin-terms-reset'){demand(a!=='default','Cannot remove station default');delete station.coinTerms[a];}
  else station.coinTerms[a]=[num(b,0,31536000),num(body.split(' ')[3],0,1073741824)];break;
 }

 case 'session-policy-list':return station.sessions.map(policyRow).join('\n');
 case 'session-policy-log':return (station.customerPolicyLog||[]).slice().reverse().slice(0,200).map(r=>r.join('|')).join('\n');
 case 'session-policy-save':case 'session-policy-reset':{
  demand(station.sessions.some(s=>s.mac===a),'Choose an existing customer.');demand(a!==demoMac||!coinWindow||coinWindow.done||coinWindow.expires<=Date.now(),'Finish this customer’s active coin purchase before changing limits.');
  station.customerPolicies??={};const p={...customerPolicy(a)};
  if(op==='session-policy-reset')p.used=0;else{const [,owner,deadline,quota,up,down]=body.split(' ');Object.assign(p,{deadline:num(deadline,0,4102444800),quota:num(quota,0,1099511627776),up:num(up,0,1000000),down:num(down,0,1000000)});demand(!p.deadline||p.deadline*1000>Date.now(),'Choose a future validity deadline.');}
  station.customerPolicies[a]=p;station.customerPolicyLog??=[];station.customerPolicyLog.push([new Date().toLocaleString(),a,op==='session-policy-reset'?'reset':'save',actor]);remember();return 'Customer policy saved. Offline traffic simulation uses these limits.';
 }
 case 'bonus-list':return (station.bonuses||[]).map(r=>r.join('|')).join('\n');
 case 'bonus-log':return (station.bonusAwards||[]).slice().reverse().slice(0,200).map(v=>[v.id,new Date(v.stamp).toLocaleString(),demoMac,v.slot,v.cents,v.seconds,v.deadline||0].join('|')).join('\n');
 case 'bonus-save':case 'bonus-delete':{
  const threshold=num(a,1,10000000),rows=(station.bonuses||[]).filter(r=>r[0]!==threshold);if(op==='bonus-save')rows.push([threshold,num(b,1,2592000),num(body.split(' ')[3]||'0',0,31536000)]);rows.sort((a,b)=>a[0]-b[0]);demand(rows.length<=10&&rows.every((r,i)=>!i||(r[1]>=rows[i-1][1]&&(r[2]||0)>=(rows[i-1][2]||0))),'Use up to ten tiers; larger purchases cannot receive a smaller bonus.');station.bonuses=rows;break;
 }
 case 'voucher-plans':return Object.entries(station.plans||{}).map(([name,v])=>[name,...v].join('|')).join('\n');
 case 'voucher-plan-save':case 'voucher-plan-delete':case 'voucher-plan-issue':{
  demand(/^[A-Za-z0-9_-]{1,32}$/.test(a)&&!Object.hasOwn(Object.prototype,a),'Invalid template name');station.plans??={};
  if(op==='voucher-plan-delete'){delete station.plans[a];break;}
  if(op==='voucher-plan-save'){demand(Object.keys(station.plans).length<20||Object.hasOwn(station.plans,a),'Keep up to twenty templates.');station.plans[a]=[num(b,1,2592000),num(body.split(' ')[3],0,3650),num(body.split(' ')[4],0,10000000),num(body.split(' ')[5]||'0',0,31536000),num(body.split(' ')[6]||'0',0,1099511627776)];break;}
  demand(Object.hasOwn(station.plans,a),'Choose an existing voucher template.');const [seconds,days,cents,validity=0,quota=0]=station.plans[a];
  const batch=await mockAdminImpl('voucher-batch '+seconds+' '+num(b,1,100));station.voucherPolicies??={};for(const row of batch.split('\n')){const code=row.split('|')[0];station.voucherPolicies[code]={expires:days?Math.floor(Date.now()/1000)+days*86400:0,cents,revoked:false};station.voucherTerms??={};station.voucherTerms[code]=[validity,quota];}remember();return batch;
 }
 case 'slot-rates':return Object.keys(station.slots).map(id=>[id,...(station.slotRates?.[id]||[station.seconds,station.cents]),station.slotRates?.[id]?1:0].join('|')).join('\n');
 case 'slot-rate-save':case 'slot-rate-reset':demand(Object.hasOwn(station.slots,a),'Unknown controller');station.slotRates??={};if(op==='slot-rate-reset')delete station.slotRates[a];else station.slotRates[a]=[num(b,1,86400),num(body.split(' ')[3],1,100000)];break;
 case 'whoami':return actor+'|'+role;
 case 'customer-labels':case 'controller-labels':return Object.entries(station[op==='customer-labels'?'customerLabels':'controllerLabels']||{}).map(r=>r.join('|')).join('\n');
 case 'customer-label-save':case 'controller-label-save':{
  demand(op==='customer-label-save'?/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(a):Object.hasOwn(station.slots,a),'Invalid customer or controller.');
  demand(/^([0-9a-f]{2}){0,192}$/.test(b||''),'Display name is too long.');
  const label=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from((b||'').match(/../g)||[],v=>parseInt(v,16)));
  demand(!/[|\n\r\0]/.test(label),'Name cannot contain line breaks or |.');
  const key=op==='customer-label-save'?'customerLabels':'controllerLabels';station[key]??={};station[key][a]=label;break;
 }
 case 'voucher-ledger':return Object.entries(station.issued||{}).reverse().slice(0,500).map(([code,v])=>{const p=station.voucherPolicies?.[code]||{};return [code,v.seconds,v.status==='Used'?'Used':p.revoked?'Revoked':p.expires&&p.expires*1000<=Date.now()?'Expired':'Unused',v.used||'',p.expires||0,p.cents||0,...(station.voucherTerms?.[code]||[0,0])].join('|');}).join('\n');
 case 'voucher-policy-save':{
  demand(/^[A-Za-z0-9]{3,64}$/.test(a)&&station.issued?.[a]?.status==='Unused','Only an existing unused voucher can be changed.');
  const [,code,days,cents,revoked]=body.split(' ');demand(['0','1'].includes(revoked),'Invalid revoked flag');
  const price=num(cents,0,10000000),deadline=days==='keep'?(station.voucherPolicies?.[code]?.expires||0):num(days,0,3650)?Math.floor(Date.now()/1000)+Number(days)*86400:0;
  station.voucherPolicies??={};station.voucherPolicies[code]={expires:deadline,cents:price,revoked:revoked==='1'};break;
 }
 case 'system-action-log':return (station.systemActions||[]).slice().reverse().slice(0,100).map(a=>a.join('|')).join('\n');
 case 'system-action':{
  demand(['restart','reboot'].includes(a)&&b===(station.system?.[0]||'Blaze-Demo'),'Type the current router name to confirm.');demand(!coinWindow||coinWindow.done||coinWindow.expires<=Date.now(),'Finish active coin purchases before restarting.');demand(!station.networkPending,'Confirm or roll back the pending network change first.');station.systemActions??=[];station.systemActions.push([new Date().toLocaleString(),a,actor,'Simulated request']);remember();return 'Simulated '+a+'. No router was contacted; balances and settings are retained.';
 }
 case 'system-zones':return (typeof factoryZones==='undefined'?[['UTC','UTC0'],['Asia/Manila','PST-8']]:factoryZones).map(r=>r.join('|')).join('\n');
 case 'system-get':return [...(station.system||['Blaze-Demo','PST-8','1']),new Date().toLocaleString(undefined,{timeZone:station.systemZone||'Asia/Manila'})+' ('+(station.systemZone||'Asia/Manila')+')','Offline preview lab.18',station.systemZone||'Asia/Manila',(station.ntpServers||['0.openwrt.pool.ntp.org']).join(' ')].join('\n');
 case 'system-save':{
  const [,host,zone,ntp,servers='-']=body.split(' '),zones=typeof factoryZones==='undefined'?[['UTC','UTC0'],['Asia/Manila','PST-8']]:factoryZones;
  demand(/^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(host),'Invalid router name');demand(['0','1'].includes(ntp),'Invalid NTP state');
  const chosen=zones.find(r=>r[0]===zone)||zones.find(r=>r[1]===zone);demand(chosen||zone==='current','Choose a supported time zone.');
  let list=station.ntpServers||['0.openwrt.pool.ntp.org'];if(servers!=='-'){list=servers.split(',');demand(list.length<=8&&list.every(n=>n.length<=253&&(!/^[0-9.]+$/.test(n)||(n.split('.').length===4&&n.split('.').every(x=>+x<=255)))&&n.split('.').every(x=>/^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(x))),'Enter up to eight NTP hostnames or IPv4 addresses.');}
  station.system=[host,chosen?.[1]||station.system?.[1]||'PST-8',ntp];station.systemZone=chosen?.[0]||station.systemZone||'Asia/Manila';station.ntpServers=list;break;
 }
 case 'bandwidth-get':return station.band.join(' ');
 case 'appearance-get':return (station.appearance||['#087da4','#12273c','#eef4fa','comfortable']).join(' ');
 case 'appearance-save':station.appearance=body.split(' ').slice(1);break;
 case 'coin-policy-get':return String(station.idle||60);
 case 'coin-policy-save':station.idle=num(a,30,600);break;
 case 'session-manage':{
  const s=station.sessions.find(s=>s.mac===b);demand(s,'Choose a session.');
  demand(b!==demoMac||!coinWindow||coinWindow.done||coinWindow.expires<=Date.now(),'Finish active coin collection before changing its time.');
   if(a==='allow'||a==='block'){station.macPolicies??={};station.macPolicies[b]=a;}
   else if(a==='add'){const seconds=num(body.split(' ')[3],1,2592000);if(s.held)s.held+=seconds;else s.end=Math.max(Date.now(),s.end)+seconds*1000;station.adjustments??=[];station.adjustments.push([new Date().toLocaleString(),b,seconds,actor]);}
  else if(a==='pause'){demand(!s.held&&left(s)>0,'Session is not active.');s.held=left(s);s.end=0;}
  else if(a==='resume'){demand(s.held,'Session is not paused.');s.end=Date.now()+s.held*1000;s.held=0;}
  else if(a==='revoke'){s.end=s.held=0;}break;
 }
 case 'chart':return Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),rows=station.sales.filter(s=>new Date(s.stamp).toDateString()===d.toDateString());return [day,rows.length,rows.reduce((n,s)=>n+s.cents,0)].join('|');}).join('\n');
 case 'report-range':{const slot=body.split(' ')[3],rows=station.sales.map((s,i)=>({...s,id:i+1})).filter(s=>{const d=new Date(s.stamp),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return date>=a&&date<=b&&(slot==='all'||s.slot===slot);});return [rows.length+'|'+rows.reduce((n,s)=>n+s.cents,0),...rows.reverse().slice(0,2000).map(s=>[s.id,new Date(s.stamp).toLocaleString(),s.slot,s.pulses,s.cents,s.seconds].join('|'))].join('\n');}
 case 'voucher-batch':{const seconds=num(a,1,2592000),count=num(b,1,100),length=num(body.split(' ')[3]||'12',3,64),rows=[];for(let i=0;i<count;i++){let code;do{code=Array.from(crypto.getRandomValues(new Uint8Array(length)),v=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[v%62]).join('');}while(Object.hasOwn(station.vouchers,code));station.vouchers[code]=seconds;station.issued??={};station.issued[code]={id:Object.keys(station.issued).length+1,seconds,status:'Unused'};rows.push([code,seconds,new Date().toLocaleString()].join('|'));}remember();return rows.join('\n');}
 case 'lamp-get':return station.lamps?.[a]||'0 18:00 06:00';
 case 'lamp-save':station.lamps??={};station.lamps[a]=body.split(' ').slice(2).join(' ');break;
 case 'collection-log':return (station.ends||[]).map(x=>x.join('|')).join('\n');
 case 'adjustment-log':return (station.adjustments||[]).map(x=>x.join('|')).join('\n');
 case 'media-save':{const name=a.split('\n')[0],value=body.slice(body.indexOf('\n')+1).trim();if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(name)||!/^data:(image\/(png|jpeg|webp)|audio\/mpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length>66060288)throw Error('Invalid media name, type or size.');station.mediaLibrary??={};if(!Object.hasOwn(station.mediaLibrary,name)&&Object.keys(station.mediaLibrary).length>=256)throw Error('Media library item limit reached.');if(Object.values(station.mediaLibrary).reduce((n,v)=>n+v.length,0)+value.length-(station.mediaLibrary[name]?.length||0)>66060288)throw Error('Media library full for the simulated writable storage.');station.mediaLibrary[name]=value;remember();return 'Media saved. Apply to a draft, then publish.';}
 case 'media-list':return Object.entries(station.mediaLibrary||{}).map(([n,v])=>n+'|'+v.length).join('\n');
 case 'media-load':if(!station.mediaLibrary?.[a])throw Error('Media not found.');return station.mediaLibrary[a];
 case 'media-delete':delete (station.mediaLibrary||{})[a];remember();return 'Library item deleted. Published designs keep their embedded copy.';
 case 'verify-services':return station.demoServiceFailure?'OFFLINE SIMULATION: customer HTTP listener unavailable.':'OFFLINE SIMULATION: captive DNAT, customer portal and authenticated admin checks passed. No router was contacted.';
 case 'network-diagnostics':return 'OFFLINE SIMULATION - no hardware measured\n'+JSON.stringify({interfaces:station.network.interfaces,vlans:station.network.vlans,devices:station.network.devices,free_overlay_kib:8820,uart:'ttyS0 reserved: system console'},null,2);
 case 'network-info':return 'Offline preview: example guest bridge br-blaze at 12.6.20.1. Connect to a router to inspect its actual network and radios.';
 case 'migration-export':{
  demand(!coinWindow||coinWindow.done||coinWindow.expires<=Date.now(),'Finish coin collection first.');
  const fields=['scheduleRuns','sales','vouchers','issued','voucherPolicies','voucherTerms','customerPolicies','customerPolicyLog','labels','controllerLabels','adjustments','transfers','coinTerms','plans','bonuses','bonusAwards','slotRates','seconds','cents','idle'];const data={};for(const key of fields)if(station[key]!==undefined)data[key]=structuredClone(station[key]);
  data.sessions=station.sessions.map(s=>({...s,held:left(s),end:0,ip:'0.0.0.0'}));
  return JSON.stringify({format:'blaze-preview-financial-v1',created:Date.now(),data});
 }
 case 'migration-review':{
  station.migrationReview=null;
  demand(!station.sales.length&&!station.sessions.some(s=>left(s)>0)&&!Object.keys(station.vouchers).length&&!Object.keys(station.issued||{}).length&&!(station.adjustments||[]).length&&!(station.transfers||[]).length,'Destination has financial records or credit. Use a fresh destination.');
  let pack;try{pack=JSON.parse(body.slice(body.indexOf('\n')+1));}catch{throw Error('Invalid migration JSON.');}
  demand(pack.format==='blaze-preview-financial-v1'&&pack.data&&Array.isArray(pack.data.sessions)&&Array.isArray(pack.data.sales)&&pack.data.vouchers&&typeof pack.data.vouchers==='object','Choose a financial migration exported from this offline preview. Real router backups are handled only by the actual router.');
  const data=structuredClone(pack.data);demand(data.sessions.every(s=>/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(s.mac)&&Number.isSafeInteger(s.held)&&s.held>=0&&s.end===0),'Invalid customer balance.');
  const token=crypto.randomUUID().replaceAll('-','');station.migrationReview={token,actor,data,expires:Date.now()+300000};
  return token+'\nCustomers: '+data.sessions.length+'; frozen credit seconds: '+data.sessions.reduce((n,s)=>n+s.held,0)+'\nSales: '+data.sales.length+'; total centavos: '+data.sales.reduce((n,s)=>n+s.cents,0)+'\nVouchers: '+Object.keys(data.vouchers).length+'\nOffline simulation; source router must stay off.';
 }
 case 'migration-apply':{
  const review=station.migrationReview;demand(review&&review.token===a&&review.actor===actor&&review.expires>=Date.now(),'Review the migration again.');demand(b==='SOURCE-OFF','Confirm source shutdown.');demand(!station.sales.length&&!station.sessions.some(s=>left(s)>0)&&!Object.keys(station.vouchers).length&&!Object.keys(station.issued||{}).length&&!(station.adjustments||[]).length&&!(station.transfers||[]).length,'Destination is no longer empty.');
  const destinationRuns=station.scheduleRuns||[];
  for(const key of ['sessions','scheduleRuns','sales','vouchers','issued','voucherPolicies','voucherTerms','customerPolicies','customerPolicyLog','labels','controllerLabels','adjustments','transfers','coinTerms','plans','bonuses','bonusAwards','slotRates','seconds','cents','idle'])if(review.data[key]!==undefined)station[key]=review.data[key];
  station.scheduleRuns=[...(station.scheduleRuns||[]),...destinationRuns.filter(r=>!(station.scheduleRuns||[]).some(s=>s.id===r.id&&s.day===r.day))];
  delete station.migrationReview;station.migrationStatus='completed: customer credit paused; source must stay offline';remember();return station.migrationStatus;
 }
 case 'migration-status':return station.migrationStatus||'No migration applied.';
 case 'backup-export':return btoa(unescape(encodeURIComponent(JSON.stringify(mockBackup()))));
 case 'restore-review':{
  let data;try{data=JSON.parse(decodeURIComponent(escape(atob(a))));}catch{throw Error('Choose a preview settings JSON exported from this offline dashboard.');}
  validateMockBackup(data);demand(!coinWindow||coinWindow.done||coinWindow.expires<=Date.now(),'Finish active coin purchases before restoring settings.');
  station.restoreReview={data,token:Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join(''),actor,before:JSON.stringify(mockBackup()),expires:Date.now()+300000};remember();return station.restoreReview.token+'\nValidated preview settings.\nExisting demo credit, sales, issued vouchers and accounts are preserved.';
 }
 case 'restore-apply':case 'restore-cancel':{
  const review=station.restoreReview;demand(review&&review.token===a&&review.actor===actor,'Review the archive again.');
  if(op==='restore-apply'){demand(review.expires>Date.now()&&review.before===JSON.stringify(mockBackup()),'Review expired or settings changed. Review the archive again.');demand(!coinWindow||coinWindow.done||coinWindow.expires<=Date.now(),'Finish active coin purchases before restoring settings.');validateMockBackup(review.data);Object.assign(station,structuredClone(review.data.settings));}
  delete station.restoreReview;remember();return op==='restore-apply'?'Preview settings restored. Credit and sales preserved.':'Restore cancelled.';
 }
 case 'theme':return JSON.stringify(station.theme);
 case 'publish':station.theme=JSON.parse(body.slice(8));break;
 case 'summary':return [station.seconds+'|'+station.cents,station.sales.length+'|'+station.sales.reduce((n,s)=>n+s.cents,0),...station.sessions.map(s=>[s.mac,s.ip,left(s),s.held].join('|'))].join('\n');
 case 'overview':return ['Full','Demo station','12.6.20.1',10080,'42 of 128 MiB','18 MiB free',...Object.entries(station.slots).map(([id,m])=>id+'|'+m+'|online')].join('\n');
 case 'rate':{const seconds=num(a,1,86400),cents=num(b,1,100000);Object.assign(station,{seconds,cents});break;}
 case 'remote-lamp':station.lamps??={};station.lamps[a]='0 18:00 06:00';break;
 case 'remote-pending':return 'vendo-demo|12.6.20.170';
 case 'remote-approve':station.slots[a]='esp';return 'Approved';
 case 'remote-get':return station.remote?.[a]||'E0 B3 12 13 1 1 40 400 4 5 39 16 2 14 16 1 -1 0';
 case 'remote-save':station.remote??={};station.remote[a]='E'+body.split(' ')[2]+' B3 '+body.split(' ').slice(3).join(' ');return 'Saved';
 case 'slot-details':return Object.entries(station.slots).map(([id,mode])=>{const sales=station.sales.filter(s=>s.slot===id);return [id,mode,'online',sales.length,sales.reduce((n,s)=>n+s.cents,0)].join('|');}).join('\n');
 case 'slot-delete':{demand(Object.hasOwn(station.slots,a),'Coin slot not found.');demand(a!=='slot1','Keep at least one demo slot.');delete station.slots[a];if(station.slotRates)delete station.slotRates[a];return 'Slot '+a+' removed. Historical sales remain in the ledger.';}
 case 'slot-devices':return 'esp wireless\nnative modem\nserial /dev/ttyS2\nusb /dev/ttyUSB0\ngpio /dev/gpiochip0';
 case 'serial-settings':return 'mapping='+(station.serialMappings?.[a]||station.slots[a]||'unconfigured')+'\ncapture='+(station.serialFaults?.[a]?'fault — reconcile physical coins':'simulated online')+'\npending_batches=0';
 case 'serial-reset':demand(!coinWindow||coinWindow.done||coinWindow.slot!==a,'Close the active purchase first.');if(station.serialFaults)delete station.serialFaults[a];break;
 case 'map-slot':{
  demand(/^[A-Za-z0-9_-]{1,32}$/.test(a)&&!Object.hasOwn(Object.prototype,a),'Enter a valid slot name.');demand(['esp','serial','usb','gpio'].includes(b),'Select a connection.');
  demand(!coinWindow||coinWindow.done||coinWindow.slot!==a,'Finish the active purchase first.');
  const f=body.split(' ').slice(2);
  if(['usb','serial'].includes(b)){
   demand((b==='usb'?/^\/dev\/tty(USB|ACM)[0-9]+$/:/^\/dev\/tty(S|AMA)[0-9]+$/).test(f[1])&&f[1]!=='/dev/ttyS0','Select an available non-console port.');
   if(f[2]==='modem')demand(f.length===10&&['dsr','cts','dcd','ri'].includes(f[3])&&['rising','falling'].includes(f[4])&&['rts','dtr'].includes(f[5])&&['0','1'].includes(f[6])&&['keep','0','1'].includes(f[7])&&+f[8]>=5&&+f[8]<=500&&+f[9]>=50&&+f[9]<=2000&&+f[9]>+f[8],'Invalid pulse/control pin settings.');
   else demand(f.length===3&&['9600','19200','38400','57600','115200'].includes(f[2]),'Select a supported baud rate.');
   for(const [key,mapping] of Object.entries(station.serialMappings||{}))demand(key===a||mapping.split(' ')[1]!==f[1],'Serial port already assigned to another slot.');
  }
  station.serialMappings??={};station.serialMappings[a]=f.join(' ');station.slots[a]=b;break;
 }
 case 'pair':return '0'.repeat(64);
 case 'revoke':{const s=station.sessions.find(s=>s.mac===a.toLowerCase());demand(s,'Select a sample device from the table.');s.end=s.held=0;break;}
 case 'bandwidth':station.band=[num(a,0,1000000),num(b,0,1000000)];break;
 case 'history':return [...station.sales].reverse().map(s=>[new Date(s.stamp).toLocaleString(),s.slot,s.pulses,s.cents,s.seconds].join('|')).join('\n');
 case 'periods':{
  const day=new Date();day.setHours(0,0,0,0);const week=new Date(day);week.setDate(day.getDate()-(day.getDay()+6)%7);
  return [['Today',day],['This week',week],['This month',new Date(day.getFullYear(),day.getMonth(),1)],['This year',new Date(day.getFullYear(),0,1)]].map(([label,start])=>{const sales=station.sales.filter(s=>s.stamp>=start);return [label,sales.length,sales.reduce((n,s)=>n+s.cents,0)].join('|');}).join('\n');
 }
 case 'vouchers':{
  const cursor=Number(body.split(' ')[3]);const list=Object.entries(station.issued||{}).reverse().map(([code,v])=>{const p=station.voucherPolicies?.[code]||{};return [code,{...v,status:v.status==='Used'?'Used':p.revoked?'Revoked':p.expires&&p.expires*1000<=Date.now()?'Expired':'Unused'}];});
  return list.filter(([code,v])=>(a==='all'||v.status.toLowerCase()===a)&&(b==='-'||code.startsWith(b))&&(!cursor||v.id<cursor)).slice(0,51).map(([code,v])=>[v.id,code,v.seconds,v.status].join('|')).join('\n');
 }
 case 'daily':{const days={};for(const s of station.sales){const date=new Date(s.stamp).toLocaleDateString();const d=days[date]||[0,0];d[0]++;d[1]+=s.cents;days[date]=d;}return Object.entries(days).map(([d,v])=>[d,...v].join('|')).join('\n');}
 case 'voucher':{const seconds=num(a,1,2592000);let code;do{code=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');}while(Object.hasOwn(station.vouchers,code));station.vouchers[code]=seconds;station.issued??={};station.issued[code]={id:Object.keys(station.issued).length+1,seconds,status:"Unused"};remember();return code;}
 case 'health':return 'Sample diagnostics\nGuest portal and dashboard available\nLedger check passed\n'+Object.keys(station.slots).length+' simulated controllers online';
 default:throw Error('This action is unavailable in the mock.');
 }
 remember();return 'Saved in the mock';
}
function guestCommand(action){
 const [op,arg]=action.split(' '),s=customer(),now=Date.now();
 if(op==='session-policy')return policyRow(s);
 if(op==='resume')policyEligible(demoMac);
 if(['collect','open','begin'].includes(op)){const bound=station.network?.vendoBindings?.[arg];demand(!bound||bound==='0'||bound===String(station.demoVlan||0),'This coin slot belongs to another customer VLAN.');}
 if(op==='collect')policyEligible(demoMac,...(coinWindow?.slot===arg&&!coinWindow.done&&coinWindow.expires>now?coinWindow.terms||[0,0]:coinTerms(arg)));
 if(op==='redeem')policyEligible(demoMac,...(station.voucherTerms?.[arg]||[0,0]));
 if(op==='offers')return demoVisibleSlots().map(id=>[id,station.controllerLabels?.[id]||id,...(coinWindow?.slot===id&&!coinWindow.done&&coinWindow.expires>Date.now()?[coinWindow.seconds,coinWindow.cents]:station.slotRates?.[id]||[station.seconds,station.cents]),...(coinWindow?.slot===id&&!coinWindow.done&&coinWindow.expires>Date.now()?coinWindow.terms:coinTerms(id))].join('|')).join('\n');
 if(op==='promotions')return (arg?(coinWindow?.id===arg?coinWindow.bonuses||[]:[]):station.bonuses||[]).map(r=>r.join('|')).join('\n');
 if(op==='identity')return s.ip+'|'+s.mac;
 if(op==='status')return [left(s)+'|'+s.held,station.seconds+'|'+station.cents,...demoVisibleSlots()].join('\n');
 if(op==='collect'){
  demand(Object.hasOwn(station.slots,arg),'Choose a sample slot.');
  if(coinWindow?.expires>now&&!coinWindow.done)return coinWindow.id;
  coinWindow={id:'demo'+(++sequence),slot:arg,expires:now+(station.idle||60)*1000,cents:station.slotRates?.[arg]?.[1]||station.cents,seconds:station.slotRates?.[arg]?.[0]||station.seconds,done:false,pulses:0,terms:[...coinTerms(arg)],started:0,bonuses:structuredClone(station.bonuses||[]),bonus:0};remember();return coinWindow.id;
 }
 if(op==='finish'){if(coinWindow?.id===arg){coinWindow.done=true;station.ends??=[];station.ends.push([new Date().toLocaleString(),coinWindow.slot,'done']);remember();}return 'Done';}
 if(op==='collection-progress'){
  if(!coinWindow||coinWindow.id!==arg)return '0|0|0|0|closed';
  const w=coinWindow;return [w.done?0:Math.max(0,Math.ceil((w.expires-now)/1000)),w.pulses,w.pulses*w.cents,w.pulses*w.seconds+(w.bonus||0),w.done||w.expires<=now?'closed':'open'].join('|');
 }
 if(op==='pulse'){
  demand(coinWindow&&!coinWindow.done&&coinWindow.expires>now,'Open a coin slot first.');
  const n=num(arg||'1',1,255),w=coinWindow;w.pulses+=n;if(!w.started)w.started=now;grantAccess(demoMac,w.terms?.[0]||0,(w.terms?.[1]||0)*n,w.started);w.expires=now+(station.idle||60)*1000;credit(w.seconds*n);const bonus=Math.max(0,...(w.bonuses||[]).filter(r=>r[0]<=w.pulses*w.cents).map(r=>r[1]));credit(Math.max(0,bonus-(w.bonus||0)));w.bonus=bonus;const validity=Math.max(0,...(w.bonuses||[]).filter(r=>r[0]<=w.pulses*w.cents).map(r=>r[2]||0));grantAccess(demoMac,validity,0,w.started);if(bonus){station.bonusAwards??=[];const award={id:w.id,stamp:now,slot:w.slot,cents:w.pulses*w.cents,seconds:bonus,deadline:validity?Math.floor(w.started/1000)+validity:0},existing=station.bonusAwards.find(a=>a.id===w.id);if(existing)Object.assign(existing,award);else station.bonusAwards.push(award);}station.sales.push({slot:w.slot,stamp:now,pulses:n,cents:w.cents*n,seconds:w.seconds*n});
 }else if(op==='pause'){demand(!s.held&&left(s)>0,'No running session.');s.held=left(s);s.end=0;
 }else if(op==='resume'){demand(s.held,'No paused session.');s.end=now+s.held*1000;s.held=0;
 }else if(op==='redeem'){const code=Object.hasOwn(station.vouchers,arg)?arg:String(arg||'').toLowerCase();demand(Object.hasOwn(station.vouchers,code),'Voucher unavailable or already used.');const policy=station.voucherPolicies?.[code];demand(!policy?.revoked&&(!policy?.expires||policy.expires*1000>now),'Voucher unavailable or expired.');credit(station.vouchers[code]);grantAccess(demoMac,...(station.voucherTerms?.[code]||[0,0]));delete station.vouchers[code];if(station.issued?.[code])Object.assign(station.issued[code],{status:"Used",used:demoMac});}
 else throw Error('Unknown demo action.');
 remember();refresh();return op==='redeem'?'Voucher applied':op==='pulse'?'Demo coin received':'Session updated';
}

const backupFields=['seconds','cents','slots','slotRates','customerLabels','controllerLabels','plans','bonuses','idle','appearance','band','theme','coinTerms','domains'];
function mockBackup(){const settings={slotRates:{},customerLabels:{},controllerLabels:{},plans:{},bonuses:[],idle:60,appearance:['#087da4','#12273c','#eef4fa','comfortable']};for(const key of backupFields)if(station[key]!==undefined)settings[key]=structuredClone(station[key]);return {format:'blaze-preview-settings-1',settings};}
function validateMockBackup(data){
 const object=v=>v&&typeof v==='object'&&!Array.isArray(v),integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
 demand(object(data)&&data.format==='blaze-preview-settings-1'&&object(data.settings),'Invalid preview settings file.');const s=data.settings;
 demand(Object.keys(s).every(k=>backupFields.includes(k))&&integer(s.seconds,1,86400)&&integer(s.cents,1,100000),'Invalid rate settings.');
 demand(object(s.slots)&&Object.entries(s.slots).every(([id,mode])=>/^[A-Za-z0-9_-]{1,32}$/.test(id)&&!Object.hasOwn(Object.prototype,id)&&station.slots[id]===mode),'Controller mappings differ. Restore on the matching station.');
 for(const key of ['customerLabels','controllerLabels'])if(s[key]!==undefined)demand(object(s[key])&&Object.entries(s[key]).every(([id,label])=>(key==='customerLabels'?/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(id):Object.hasOwn(s.slots,id))&&typeof label==='string'&&new TextEncoder().encode(label).length<=192&&!/[|\n\r\0]/.test(label)),'Invalid display names.');
 if(s.slotRates!==undefined)demand(object(s.slotRates)&&Object.entries(s.slotRates).every(([id,v])=>Object.hasOwn(s.slots,id)&&Array.isArray(v)&&v.length===2&&integer(v[0],1,86400)&&integer(v[1],1,100000)),'Invalid controller rates.');
 if(s.plans!==undefined)demand(object(s.plans)&&Object.keys(s.plans).length<=20&&Object.entries(s.plans).every(([id,v])=>/^[A-Za-z0-9_-]{1,32}$/.test(id)&&!Object.hasOwn(Object.prototype,id)&&Array.isArray(v)&&(v.length===3||v.length===5)&&(!v[3]||integer(v[3],0,31536000))&&(!v[4]||integer(v[4],0,1099511627776))&&integer(v[0],1,2592000)&&integer(v[1],0,3650)&&integer(v[2],0,10000000)),'Invalid voucher templates.');
 if(s.domains!==undefined)demand(Array.isArray(s.domains)&&s.domains.length<=32&&s.domains.every(r=>typeof r.name==='string'&&r.name.length<=253&&r.name.split('.').length>1&&r.name.split('.').every(l=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))&&['allow','block'].includes(r.mode)&&[0,1].includes(r.enabled)&&Array.isArray(r.addresses)&&r.addresses.every(a=>/^203\.0\.113\.[0-9]{1,3}$/.test(a))&&integer(r.stamp,0,4102444800)),'Invalid domain rules.');
 if(s.coinTerms!==undefined)demand(object(s.coinTerms)&&Object.entries(s.coinTerms).every(([id,v])=>(id==='default'||Object.hasOwn(s.slots,id))&&Array.isArray(v)&&v.length===2&&integer(v[0],0,31536000)&&integer(v[1],0,1073741824)),'Invalid coin terms.');
 if(s.bonuses!==undefined)demand(Array.isArray(s.bonuses)&&s.bonuses.length<=10&&s.bonuses.every((r,i)=>Array.isArray(r)&&[2,3].includes(r.length)&&integer(r[2]||0,0,31536000)&&integer(r[0],1,10000000)&&integer(r[1],1,2592000)&&(!i||(r[0]>s.bonuses[i-1][0]&&r[1]>=s.bonuses[i-1][1]&&(r[2]||0)>=(s.bonuses[i-1][2]||0)))),'Invalid bonus tiers.');
 if(s.idle!==undefined)demand(integer(s.idle,30,600),'Invalid inactivity window.');
 if(s.appearance!==undefined)demand(Array.isArray(s.appearance)&&s.appearance.length===4&&s.appearance.slice(0,3).every(c=>/^#[a-f0-9]{6}$/i.test(c))&&['compact','comfortable'].includes(s.appearance[3]),'Invalid appearance.');
 if(s.band!==undefined)demand(Array.isArray(s.band)&&s.band.length===2&&s.band.every(n=>integer(n,0,1000000)),'Invalid bandwidth.');
 demand(object(s.theme)&&Object.keys(s.theme).every(k=>Object.hasOwn(factoryTheme,k)&&typeof s.theme[k]==='string')&&new TextEncoder().encode(JSON.stringify(s.theme)).length<=33554432,'Invalid portal design.');
}

function simulateDomainAccess(host,owner=demoMac,port=443){
 const address='203.0.113.'+(1+[...host].reduce((n,c)=>n+c.charCodeAt(0),0)%200),rules=(station.domains||[]).filter(r=>r.enabled&&r.addresses.includes(address));
 if(rules.some(r=>r.mode==='block'))return 'Blocked by domain destination rule.';
 if([80,443].includes(+port)&&rules.some(r=>r.mode==='allow'&&r.stamp>Date.now()/1000-180))return 'Allowed before payment (simulated).';
 const s=station.sessions.find(s=>s.mac===owner),p=customerPolicy(owner);
 return s&&left(s)>0&&!s.held&&(!p.deadline||p.deadline*1000>Date.now())&&(!p.quota||p.used<p.quota)?'Allowed by paid session (simulated).':'Payment required (simulated).';
}

function demoVisibleSlots(){return Object.keys(station.slots).filter(id=>!station.network?.vendoBindings?.[id]||station.network.vendoBindings[id]==='0'||station.network.vendoBindings[id]===String(station.demoVlan||0));}

// Offline pulse demonstration uses the saved debounce/edge settings and the same
// simulated purchase accounting as the customer portal. It never talks to hardware.
function simulateSerialEdges(slot,events){
 const f=station.serialMappings?.[slot]?.split(' ');if(!f||f[2]!=='modem')throw Error('Save a modem-pin mapping first.');
 if(station.serialFaults?.[slot])throw Error('Controller disconnected/faulted.');
 if(!coinWindow||coinWindow.done||coinWindow.slot!==slot)throw Error('Open one Insert Coin purchase for this controller first.');
 let previous=f[4]==='rising'?0:1,last=-Infinity,count=0;
 for(const [ms,level] of events){if(level!==previous&&level===(f[4]==='rising'?1:0)&&ms-last>=+f[8]){count++;last=ms;}previous=level;}
 if(count)guestCommand('pulse '+count);return count;
}
