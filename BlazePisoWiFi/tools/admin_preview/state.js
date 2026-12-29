const stateKey='blaze-review-station-v1', notesKey='blaze-review-notes-v1';
const demoMac='02:00:00:00:00:21';
function getSaved(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
let storageOK=true;
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{storageOK=false;}}
function fresh(){
 const now=Date.now();
 const sales=[['slot1',3,360],['slot1',2,110],['slot2',5,80],['slot1',1,12]].map(([slot,n,minutes])=>({slot,stamp:now-minutes*60000,pulses:n,cents:n*100,seconds:n*600}));
 return {seconds:600,cents:100,theme:{...factoryTheme},slots:{slot1:'esp',slot2:'usb'},sales,
 sessions:[{mac:demoMac,ip:'12.6.20.21',end:0,held:0},{mac:'02:00:00:00:00:32',ip:'12.6.20.32',end:now+1340000,held:0},{mac:'02:00:00:00:00:45',ip:'12.6.20.45',end:0,held:720}],vouchers:{},band:[0,0]};
}
let station=getSaved(stateKey,null)||fresh();
let actor='admin', users=new Map([['admin','review123']]);
let coinWindow=getSaved('blaze-review-purchase',null), sequence=Date.now();
const remember=()=>{persist(stateKey,station);persist('blaze-review-purchase',coinWindow);};
const left=s=>s.held||Math.max(0,Math.ceil((s.end-Date.now())/1000));
function num(x,min,max){const n=Number(x);if(!/^\d+$/.test(x)||!Number.isSafeInteger(n)||n<min||n>max)throw Error('Enter a whole number from '+min+' to '+max+'.');return n;}
function demand(condition,message){if(!condition)throw Error(message);}
const customer=()=>station.sessions.find(s=>s.mac===demoMac);
function credit(n){const s=customer();if(s.held)s.held+=n;else s.end=Math.max(s.end,Date.now())+1000*n;}
function changeAccount(body){
 const [a,current,old,name,pass]=body.split('\n');
 if(a==='accounts')return [actor,...users.keys()].join('\n');
 demand(users.get(actor)===current,'Enter your current demo password.');
 demand(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,31}$/.test(name),'Choose a valid demo username.');
 if(a==='accounts remove'){demand(old!==actor,'You are currently using this account.');demand(users.delete(old),'Account unavailable.');return 'Removed';}
 demand(a==='accounts add'||users.has(old),'Account unavailable.');
 demand((a==='accounts edit'&&name===old)||!users.has(name),'That username is already in use.');
 demand((!pass&&a==='accounts edit')||(pass.length>=8&&pass.length<=128),'Use 8–128 characters.');
 const value=pass||users.get(old);if(a==='accounts edit'){users.delete(old);if(actor===old)actor=name;}
 users.set(name,value);return 'Saved';
}
async function mockAdmin(body){
 if(body.startsWith('themes-')){station.themes??={};const [head,...rest]=body.split('\n'),[op,name]=head.split(' ');if(op==='themes-list')return Object.keys(station.themes).join('\n');if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/.test(name||''))throw Error('Invalid theme name');if(op==='themes-load'){if(!Object.hasOwn(station.themes,name))throw Error('Theme unavailable');return JSON.stringify(station.themes[name]);}if(op==='themes-delete'){delete station.themes[name];remember();return 'Saved theme deleted.';}if(op==='themes-save'){if(!Object.hasOwn(station.themes,name)&&Object.keys(station.themes).length>=3)throw Error('Keep up to three themes.');const draft=JSON.parse(rest.join('\n'));const all={...station.themes,[name]:draft};if(new TextEncoder().encode(JSON.stringify(all)).length>393216)throw Error('Theme library limit is 384 KiB.');station.themes=all;remember();return 'Theme saved. Publish separately.';}}

 if(body.startsWith('net-'))return mockNetwork(body);
 const [op,a,b]=body.split(' ');
 if(body==='accounts'||body.startsWith('accounts '))return changeAccount(body);
 switch(op){
 case 'system-get':return [...(station.system||['Blaze-Demo','PST-8','1']),new Date().toLocaleString(),'Offline preview lab.12'].join('\n');
 case 'system-save':station.system=body.split(' ').slice(1);break;
 case 'bandwidth-get':return station.band.join(' ');
 case 'appearance-get':return (station.appearance||['#087da4','#12273c','#eef4fa','comfortable']).join(' ');
 case 'appearance-save':station.appearance=body.split(' ').slice(1);break;
 case 'coin-policy-get':return String(station.idle||60);
 case 'coin-policy-save':station.idle=num(a,30,600);break;
 case 'session-manage':{
  const s=station.sessions.find(s=>s.mac===b);demand(s,'Choose a session.');
  if(a==='add'){const seconds=num(body.split(' ')[3],1,2592000);if(s.held)s.held+=seconds;else s.end=Math.max(Date.now(),s.end)+seconds*1000;station.adjustments??=[];station.adjustments.push([new Date().toLocaleString(),b,seconds,actor]);}
  else if(a==='pause'){demand(!s.held&&left(s)>0,'Session is not active.');s.held=left(s);s.end=0;}
  else if(a==='resume'){demand(s.held,'Session is not paused.');s.end=Date.now()+s.held*1000;s.held=0;}
  else if(a==='revoke'){s.end=s.held=0;}break;
 }
 case 'chart':return Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),rows=station.sales.filter(s=>new Date(s.stamp).toDateString()===d.toDateString());return [day,rows.length,rows.reduce((n,s)=>n+s.cents,0)].join('|');}).join('\n');
 case 'report-range':{const slot=body.split(' ')[3],rows=station.sales.map((s,i)=>({...s,id:i+1})).filter(s=>{const d=new Date(s.stamp),date=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return date>=a&&date<=b&&(slot==='all'||s.slot===slot);});return [rows.length+'|'+rows.reduce((n,s)=>n+s.cents,0),...rows.reverse().slice(0,2000).map(s=>[s.id,new Date(s.stamp).toLocaleString(),s.slot,s.pulses,s.cents,s.seconds].join('|'))].join('\n');}
 case 'voucher-batch':{const seconds=num(a,1,2592000),count=num(b,1,100),rows=[];for(let i=0;i<count;i++){const code=await mockAdmin('voucher '+seconds);rows.push([code,seconds,new Date().toLocaleString()].join('|'));}return rows.join('\n');}
 case 'lamp-get':return station.lamps?.[a]||'0 18:00 06:00';
 case 'lamp-save':station.lamps??={};station.lamps[a]=body.split(' ').slice(2).join(' ');break;
 case 'collection-log':return (station.ends||[]).map(x=>x.join('|')).join('\n');
 case 'adjustment-log':return (station.adjustments||[]).map(x=>x.join('|')).join('\n');
 case 'network-info':return 'Offline preview: example guest bridge br-blaze at 12.6.20.1. Connect to a router to inspect its actual network and radios.';
 case 'backup-export':throw Error('Configuration backups require a connected router. The offline preview contains no controller keys.');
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
 case 'slot-devices':return 'esp wireless\nserial /dev/ttyS2\nusb /dev/ttyUSB0\ngpio /dev/gpiochip0';
 case 'map-slot':
 case 'pair':if(op==='pair')return '0'.repeat(64);demand(/^[A-Za-z0-9_-]{1,32}$/.test(a)&&!Object.hasOwn(Object.prototype,a),'Enter a valid slot name.');demand(['esp','serial','usb','gpio'].includes(b),'Select a connection.');station.slots[a]=b;break;
 case 'revoke':{const s=station.sessions.find(s=>s.mac===a.toLowerCase());demand(s,'Select a sample device from the table.');s.end=s.held=0;break;}
 case 'bandwidth':station.band=[num(a,0,1000000),num(b,0,1000000)];break;
 case 'history':return [...station.sales].reverse().map(s=>[new Date(s.stamp).toLocaleString(),s.slot,s.pulses,s.cents,s.seconds].join('|')).join('\n');
 case 'periods':{
  const day=new Date();day.setHours(0,0,0,0);const week=new Date(day);week.setDate(day.getDate()-(day.getDay()+6)%7);
  return [['Today',day],['This week',week],['This month',new Date(day.getFullYear(),day.getMonth(),1)],['This year',new Date(day.getFullYear(),0,1)]].map(([label,start])=>{const sales=station.sales.filter(s=>s.stamp>=start);return [label,sales.length,sales.reduce((n,s)=>n+s.cents,0)].join('|');}).join('\n');
 }
 case 'vouchers':{
  const cursor=Number(body.split(' ')[3]);const list=Object.entries(station.issued||{}).reverse();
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
 if(op==='identity')return s.ip+'|'+s.mac;
 if(op==='status')return [left(s)+'|'+s.held,station.seconds+'|'+station.cents,...Object.keys(station.slots)].join('\n');
 if(op==='collect'){
  demand(Object.hasOwn(station.slots,arg),'Choose a sample slot.');
  if(coinWindow?.expires>now&&!coinWindow.done)return coinWindow.id;
  coinWindow={id:'demo'+(++sequence),slot:arg,expires:now+(station.idle||60)*1000,cents:station.cents,seconds:station.seconds,done:false,pulses:0};remember();return coinWindow.id;
 }
 if(op==='finish'){if(coinWindow?.id===arg){coinWindow.done=true;station.ends??=[];station.ends.push([new Date().toLocaleString(),coinWindow.slot,'done']);remember();}return 'Done';}
 if(op==='collection-progress'){
  if(!coinWindow||coinWindow.id!==arg)return '0|0|0|0|closed';
  const w=coinWindow;return [w.done?0:Math.max(0,Math.ceil((w.expires-now)/1000)),w.pulses,w.pulses*w.cents,w.pulses*w.seconds,w.done||w.expires<=now?'closed':'open'].join('|');
 }
 if(op==='pulse'){
  demand(coinWindow&&!coinWindow.done&&coinWindow.expires>now,'Open a coin slot first.');
  const n=num(arg||'1',1,255),w=coinWindow;w.pulses+=n;w.expires=now+(station.idle||60)*1000;credit(w.seconds*n);station.sales.push({slot:w.slot,stamp:now,pulses:n,cents:w.cents*n,seconds:w.seconds*n});
 }else if(op==='pause'){demand(!s.held&&left(s)>0,'No running session.');s.held=left(s);s.end=0;
 }else if(op==='resume'){demand(s.held,'No paused session.');s.end=now+s.held*1000;s.held=0;
 }else if(op==='redeem'){const code=Object.hasOwn(station.vouchers,arg)?arg:String(arg||'').toLowerCase();demand(Object.hasOwn(station.vouchers,code),'Voucher unavailable or already used.');credit(station.vouchers[code]);delete station.vouchers[code];if(station.issued?.[code])station.issued[code].status="Used";}
 else throw Error('Unknown demo action.');
 remember();refresh();return op==='redeem'?'Voucher applied':op==='pulse'?'Demo coin received':'Session updated';
}
