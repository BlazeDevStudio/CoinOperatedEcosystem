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
     const remove=row.insertCell(),button=document.createElement('button');button.type='button';button.textContent='Delete';button.onclick=async()=>{if(!confirm('Remove '+id+'? Historical sales remain.'))return;try{status.textContent=await command('slot-delete '+id);await refresh();await loadControllers();}catch(e){status.textContent=e.message;}};remove.append(button);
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
 const serial=document.createElement('div');serial.id='map-serial';serial.hidden=true;
 serial.innerHTML='<label>Serial control method<select id="map-protocol"><option value="packet">Smart controller messages (TTL or RS232)</option><option value="modem">Direct pulses on modem control pins</option></select></label><div id="map-modem" hidden class="form-grid"><label>Pulse input<select id="serial-input"><option value="dsr">DSR</option><option value="cts">CTS</option><option value="dcd">DCD</option><option value="ri">RI</option></select></label><label>Count edge<select id="serial-edge"><option value="falling">Asserted to deasserted</option><option value="rising">Deasserted to asserted</option></select></label><label>Acceptor enable output<select id="serial-enable"><option value="rts">RTS</option><option value="dtr">DTR</option></select></label><label>Enable when output is<select id="serial-level"><option value="1">Asserted</option><option value="0">Deasserted (requires hardware fail-safe)</option></select></label><label>Other output pin<select id="serial-aux"><option value="keep">Leave unchanged</option><option value="0">Deassert</option><option value="1">Assert</option></select></label><label>Debounce milliseconds<input id="serial-debounce" type="number" min="5" max="500" value="40"></label><label>Batch idle milliseconds<input id="serial-group" type="number" min="50" max="2000" value="400"></label></div><p id="serial-help"></p><p>RS232 and TTL use different electrical levels. DTR and RTS are outputs, not pulse inputs. Use verified isolation/level conversion and a hardware inhibit that stays safe when USB or power is lost. No port is opened by Detect connections.</p><button type="button" id="serial-load">Load saved mapping / status</button><button type="button" id="serial-reset">Acknowledge fault after reconciling coins</button><pre id="serial-status"></pre>';
 el('map-local').prepend(serial);
 function protocolView(){const direct=el('map-protocol').value==='modem';el('map-modem').hidden=!direct;el('map-baud').hidden=direct||!['usb','serial'].includes(mode.value);el('serial-help').textContent=direct?'Counts pulses continuously during one Insert Coin purchase. Each recorded batch is credited once. Outputs inhibit on timeout, fault or Done; rapid pulses do not require more clicks. Driver support and wiring must be verified on hardware.':'Requires a smart controller that sends Blaze POLL, ACTIVITY and COIN messages and retains events until ACK. A bare coin pulse wire on UART RX is not a serial-message controller.';}
 el('map-protocol').onchange=protocolView;
 el('serial-load').onclick=async()=>{try{const text=await command('serial-settings '+el('slot').value.trim());el('serial-status').textContent=text;const fields=text.split('\n')[0].replace(/^mapping=/,'').split(' ');if(['usb','serial'].includes(fields[0])){mode.value=fields[0];choose();device.value=fields[1];el('map-protocol').value=fields[2]==='modem'?'modem':'packet';if(fields[2]==='modem')['input','edge','enable','level','aux','debounce','group'].forEach((k,i)=>el('serial-'+k).value=fields[i+3]);else el('map-speed').value=fields[2];protocolView();}}catch(e){el('serial-status').textContent=e.message;}};
 el('serial-reset').onclick=async()=>{try{if(!el('map-confirm').checked)throw Error('Confirm wiring and reconcile physical coin totals first.');el('serial-status').textContent=await command('serial-reset '+el('slot').value.trim());}catch(e){el('serial-status').textContent=e.message;}};
 let devices=[];
 function choose(){
  const key=mode.value;device.replaceChildren(...devices.filter(d=>d[0]===key).map(d=>new Option(d[1],d[1])));
  el('map-local').hidden=key==='esp'||!key;el('map-baud').hidden=!['serial','usb'].includes(key);
  el('map-gpio').hidden=key!=='gpio';serial.hidden=!['serial','usb'].includes(key);protocolView();el('map-confirm').checked=false;save.disabled=!key;
 }
 async function detect(){
  save.disabled=true;mode.disabled=true;devices=[];mode.replaceChildren();choose();
  try{
   const lines=await command('slot-devices');el('map-protocol').querySelector('[value=modem]').disabled=!lines.split('\n').includes('native modem');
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
   else if(el('map-protocol').value==='modem'){args.push('modem');for(const name of ['input','edge','enable','level','aux','debounce','group'])args.push(el('serial-'+name).value);}else args.push(el('map-speed').value);
  }
  save.disabled=true;
  try{const result=await command(args.join(' '));status.textContent=key==='esp'?'Controller registered. Use the binding panel below to connect it.':result;if(key==='esp'){el('bind-id').value=id;el('bind-key').value=result;el('binding-panel').hidden=false;}await refresh();await loadControllers();}
  catch(e){status.textContent=e.message;}finally{save.disabled=false;}
 };
 window.addEventListener('hashchange',()=>{if(location.hash==='#slots')detect();});if(location.hash==='#slots')detect();
})();
