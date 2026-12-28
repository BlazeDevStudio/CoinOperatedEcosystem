(() => {
 const panel=document.createElement('section');
 panel.id='binding-panel';panel.hidden=true;
 panel.innerHTML='<h2>Bind wireless sub-vendo</h2><p>Initial setup uses an open BlazePwifi-Vendo Wi-Fi network at 192.168.4.1.</p><p>2. Join the controller’s BlazePwifi-Vendo Wi-Fi network. Open its setup page and enter the router’s 2.4 GHz Wi-Fi name and password.</p><p>The key fields below are available for existing legacy controllers.</p><label>Controller ID<input id="bind-id" readonly></label><label>Server address<input id="bind-server" readonly></label><label>Pairing key<input id="bind-key" type="password" readonly></label><button id="bind-copy">Copy pairing key</button><button id="bind-show">Show / hide key</button><a href="http://192.168.4.1/" target="_blank" rel="noopener">Open controller setup</a><p>New firmware requests approval automatically; configure it in the Sub-vendos tab.</p>';
 el('slots').append(panel);
 const inventory=document.createElement('section');
 inventory.innerHTML='<h2>Sub-vendo management</h2><button id="refresh-vendos">Refresh controllers</button><div class="scroll"><table><thead><tr><th>ID</th><th>Connection</th><th>Status</th><th>Receipts</th><th>Coin sales</th><th>Binding</th></tr></thead><tbody id="vendo-rows"></tbody></table></div>';
 el('slots').prepend(inventory);
 async function loadControllers(){
  const rows=el('vendo-rows');rows.replaceChildren();
  try{
   const data=await command('slot-details');
   for(const line of data.split('\n').filter(Boolean)){
    const [id,mode,state,n,cents]=line.split('|'),row=rows.insertRow();
    for(const value of [id,mode,state,n,cash(cents)])row.insertCell().textContent=value;
    const cell=row.insertCell();
    if(mode==='esp'){
     const setup=document.createElement('button');setup.textContent='Configure pins';setup.onclick=()=>{sessionStorage.setItem('blaze-controller',id);location.hash='#subvendos';};cell.append(setup);
     const bind=document.createElement('button');bind.textContent='Legacy pairing key';cell.append(bind);
     bind.onclick=async()=>{
      try{el('bind-id').value=id;el('bind-key').value=await command('pair '+id+' esp');panel.hidden=false;panel.scrollIntoView({behavior:'smooth'});}
      catch(e){status.textContent=e.message;}
     };
    }
   }
  }catch(e){rows.insertRow().insertCell().textContent=e.message;}
 }
 el('refresh-vendos').onclick=loadControllers;
 window.addEventListener('hashchange',()=>{if(location.hash==='#slots')loadControllers();});
 if(location.hash==='#slots')loadControllers();
 el('bind-show').onclick=()=>el('bind-key').type=el('bind-key').type==='password'?'text':'password';
 el('bind-copy').onclick=async()=>{try{await navigator.clipboard.writeText(el('bind-key').value);}catch{el('bind-key').select();}};
 command('overview').then(info=>el('bind-server').value=info.split('\n')[2]).catch(()=>{});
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
  try{const result=await command(args.join(' '));status.textContent=key==='esp'?'Controller registered. Use the binding panel below to connect it.':result;if(key==='esp'){el('bind-id').value=id;el('bind-key').value=result;el('binding-panel').hidden=false;}await refresh();await loadControllers();}
  catch(e){status.textContent=e.message;}finally{save.disabled=false;}
 };
 window.addEventListener('hashchange',()=>{if(location.hash==='#slots')detect();});if(location.hash==='#slots')detect();
})();
