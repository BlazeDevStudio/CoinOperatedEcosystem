(() => {
 const mode=el('mode'),device=el('map-device'),save=el('map-save'),status=el('map-status');
 const labels={esp:'Wireless ESP8266',serial:'Onboard UART',usb:'USB serial',gpio:'Onboard GPIO'};
 let devices=[];
 function choose(){
  const key=mode.value;device.replaceChildren(...devices.filter(d=>d[0]===key).map(d=>new Option(d[1],d[1])));
  el('map-local').hidden=key==='esp'||!key;el('map-baud').hidden=!['serial','usb'].includes(key);
  el('map-gpio').hidden=key!=='gpio';el('map-confirm').checked=false;save.disabled=!key;
 }
 async function detect(){
  save.disabled=true;mode.disabled=true;devices=[];mode.replaceChildren();choose();
  try{
   const lines=await command('slot-devices');
   devices=lines.split('\n').map(s=>s.trim().split(/\s+/)).filter(d=>Object.hasOwn(labels,d[0])&&d.length===2);
   for(const key of Object.keys(labels))if(devices.some(d=>d[0]===key))mode.add(new Option(labels[key],key));
   status.textContent='Showing connections supported by the detected devices and installed drivers.';choose();mode.disabled=!devices.length;
  }catch(e){status.textContent=e.message;}
 }
 mode.onchange=choose;el('map-detect').onclick=detect;
 save.onclick=async()=>{
  const key=mode.value,id=el('slot').value.trim();if(!id)return;
  const args=['map-slot',id,key];
  if(key!=='esp'){
   if(!el('map-confirm').checked){status.textContent='Confirm the wiring and port assignment first.';return;}
   args.push(key==='gpio'?device.value.replace('/dev/',''):device.value);
   if(key==='gpio')for(const name of ['input','edge','inhibit','level','debounce','group'])args.push(el('map-'+name).value);
   else args.push(el('map-speed').value);
  }
  save.disabled=true;
  try{const result=await command(args.join(' '));status.textContent=key==='esp'?'Pairing key: '+result:result;await refresh();}
  catch(e){status.textContent=e.message;}finally{save.disabled=false;}
 };
 window.addEventListener('hashchange',()=>{if(location.hash==='#slots')detect();});if(location.hash==='#slots')detect();
})();
