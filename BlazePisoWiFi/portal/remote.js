(()=>{
 const section=document.createElement('section');
 section.innerHTML='<h2>Wireless controller setup</h2><p>Join the controller&#39;s open BlazePwifi-Vendo Wi-Fi and visit 192.168.4.1. Save its router Wi-Fi settings, then approve it below.</p><button id="remote-refresh">Find waiting controllers</button><div id="remote-waiting"></div><form id="remote-form"><h3>Pin configuration</h3><label>Controller<select id="remote-id"></select></label><button type="button" id="remote-load">Load configuration</button><div id="remote-fields"></div><label><input id="remote-enable" type="checkbox">Enable coin acceptance</label><label><input id="remote-confirm" type="checkbox">I verified the pin mapping, voltage compatibility and enable polarity</label><button>Save controller settings</button><button type="button" id="remote-lamp-on">Night light on</button><button type="button" id="remote-lamp-off">Night light off</button></form><output id="remote-status"></output>';
 el('slots').append(section);
 const names=['Coin input','Enable / relay output','Coin falling edge (1=yes)','High level enables acceptor (1=yes)','Debounce milliseconds','Pulse group milliseconds','LCD SDA','LCD SCL','LCD IÂ²C address (decimal)','LCD columns','LCD rows','Cancel button (active low)','Night light','Night light active high (1=yes)','Insert indicator','Indicator active high (1=yes)'];
 const defaults=[12,13,1,1,40,400,4,5,39,16,2,14,16,1,-1,0];
 const pinFields=new Set([0,1,6,7,11,12,14]);
 for(let i=0;i<names.length;i++){
  const label=document.createElement('label');label.textContent=names[i];let input;
  if(pinFields.has(i)){
   input=document.createElement('select');
   for(const [pin,text] of [[-1,'Unused'],[16,'D0 Â· GPIO16'],[5,'D1 Â· GPIO5 (standard SCL)'],[4,'D2 Â· GPIO4 (standard SDA)'],[14,'D5 Â· GPIO14'],[12,'D6 Â· GPIO12'],[13,'D7 Â· GPIO13']])input.add(new Option(text,pin));
  }else if([2,3,13,15].includes(i)){input=document.createElement('select');input.add(new Option(i===2?'Rising edge':'Active low',0));input.add(new Option(i===2?'Falling edge':'Active high',1));}else{input=document.createElement('input');input.type='number';}
  input.id='remote-field-'+i;input.value=defaults[i];label.append(input);el('remote-fields').append(label);
 }
 const message=el('remote-status');
 async function refreshRemote(){
  try{
   const current=el('remote-id').value;
   const rows=(await command('slot-details')).split('\n').filter(Boolean).map(x=>x.split('|')).filter(x=>x[1]==='esp');
   el('remote-id').replaceChildren(...rows.map(x=>new Option(x[0],x[0])));
   if(rows.some(x=>x[0]===current))el('remote-id').value=current;
   el('remote-waiting').replaceChildren();
   const pending=(await command('remote-pending')).split('\n').filter(Boolean);
   if(!pending.length)el('remote-waiting').textContent='No controllers awaiting approval';
   for(const line of pending){
    const [id,ip]=line.split('|'),row=document.createElement('p'),button=document.createElement('button');
    row.append(document.createTextNode(id+' Â· '+ip+' '));button.textContent='Approve';
    button.onclick=async()=>{try{message.textContent=await command('remote-approve '+id);await refreshRemote();el('remote-id').value=id;await load();}catch(e){message.textContent=e.message;}};
    row.append(button);el('remote-waiting').append(row);
   }
  }catch(e){message.textContent=e.message;}
 }
 async function load(){
  try{
   const values=(await command('remote-get '+el('remote-id').value)).split(/\s+/);
   el('remote-enable').checked=values[0]==='E1';
   for(let i=0;i<16;i++)el('remote-field-'+i).value=values[i+2];
   el('remote-confirm').checked=false;
  }catch{message.textContent='No remote configuration saved yet. Review the defaults before enabling.';}
 }
 el('remote-form').onsubmit=async event=>{
  event.preventDefault();
  if(el('remote-enable').checked&&!el('remote-confirm').checked){message.textContent='Confirm the wiring and polarity before enabling.';return;}
  try{message.textContent=await command(['remote-save',el('remote-id').value,el('remote-enable').checked?1:0,...names.map((_,i)=>el('remote-field-'+i).value)].join(' '))+' Â· The controller retrieves this configuration when its coin session is idle.';}
  catch(e){message.textContent=e.message;}
 };
 for(const [id,value] of [['remote-lamp-on',1],['remote-lamp-off',0]])el(id).onclick=async()=>{try{message.textContent=await command('remote-lamp '+el('remote-id').value+' '+value);}catch(e){message.textContent=e.message;}};
 el('remote-refresh').onclick=refreshRemote;el('remote-load').onclick=load;
 window.addEventListener('hashchange',()=>{if(location.hash==='#slots')refreshRemote();});
 if(location.hash==='#slots')refreshRemote();
})();
