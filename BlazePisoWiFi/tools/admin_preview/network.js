// Offline network model. Same controls and confirmation flow; no network requests.
function demoNetwork(){
 station.network??={upstream:'wan',pppoe:true,guest:true,hardware_phys:['phy0','phy1'],
 backflow:false,interfaces:[{id:'wan',device:'wan',proto:'dhcp',wan:true,metric:'0',mtu:'1500'},{id:'lan',device:'br-lan',proto:'static',ipaddr:'192.168.68.60',netmask:'255.255.255.0'},{id:'bpz',device:'br-blazeguest',proto:'static',ipaddr:'12.6.20.1',netmask:'255.255.255.0'}],
 radios:[{id:'radio0',band:'2g',channel:'1',channels:['1','6','11'],htmode:'HT20',country:'PH',txpower:'20'},{id:'radio1',band:'5g',channel:'36',channels:['36','40','44','48'],htmode:'VHT40',country:'PH',txpower:'20'}],
 wifi:[{id:'bpz',device:'radio0',network:'bpz',ssid:'Blaze PisoWiFi Lab',encryption:'none',disabled:'0',hidden:'0',isolate:'1'}],
 lan_bindings:[],devices:[{id:'cpu0',conduit:true,bridge:false,filtering:false,master:'',ports:[],bindable:false},{id:'eth2',bridge:false,filtering:false,master:'',ports:[],bindable:true},{id:'br-lan',bridge:true,filtering:true,master:'',ports:['lan1','lan2','lan3']},{id:'br-uplink',bridge:true,filtering:false,master:'',ports:['eth0']},{id:'wan',bridge:false,filtering:false,master:'',ports:[]}],vlans:[]};
 if(station.networkPending&&station.networkPending.expires<=Date.now()/1000){station.network=station.networkPending.before;delete station.networkPending;remember();}
 return station.network;
}
let networkReview=null;
function mockNetwork(body){
 const op=body.split(' ')[0],n=demoNetwork(),fail=m=>{throw Error(m);},idOK=s=>/^[A-Za-z0-9_]{1,32}$/.test(s||''),ip=s=>/^\d+\.\d+\.\d+\.\d+$/.test(s||'')&&s.split('.').every(v=>Number(v)<=255&&!/^0\d/.test(v))&&![0,127].includes(Number(s.split('.')[0]))&&Number(s.split('.')[0])<224;
 if(op==='net-inventory')return JSON.stringify({...n,vendo_binding:true,vendo_bindings:Object.keys(station.slots).map(slot=>({slot,vid:n.vendoBindings?.[slot]||'0'})),hardware_phys:station.noWifi?[]:(n.hardware_phys||['phy0','phy1']),radios:station.noWifi?[]:n.radios,wifi:station.noWifi?[]:n.wifi,...(station.networkPending?{pending:{token:station.networkPending.token,expires:station.networkPending.expires}}:{})});
 if(op==='net-review'){
  if(station.networkPending)fail('Confirm or revert the pending network change first.');
  const d=JSON.parse(body.slice(11)),next=structuredClone(n);let summary='';
  if(['wifi','radio'].includes(d.kind)&&station.noWifi)fail('No Wi-Fi hardware detected.');
  if(d.kind==='hybrid'){
   const parent=next.devices.find(v=>v.id===d.parent);
   if(!parent?.bridge||parent.filtering||parent.master||/^br-(blazeguest|bpv|bph)/.test(parent.id)||!Number.isInteger(+d.native)||+d.native<1||+d.native>4094)fail('Select an unfiltered bridge and native VLAN ID 1–4094.');
   if(n.vlans.some(v=>v.device===d.parent)||n.devices.some(v=>v.id==='br-bph'+d.native))fail('Existing VLAN layout requires native review.');
   parent.filtering=true;next.devices.push({id:'br-bph'+d.native,bridge:true,filtering:false,master:'',ports:[d.parent+'.'+d.native]});
   next.vlans.push({id:'bph'+d.native,vlan:d.native,device:d.parent,ports:parent.ports.map(v=>v+':u*').join(' '),role:'existing',managed:false});
   next.interfaces.forEach(i=>{if(i.device===d.parent)i.device='br-bph'+d.native;});if(next.upstream===d.parent)next.upstream='br-bph'+d.native;
   summary='Prepare '+d.parent+' for hybrid traffic. Existing ports stay untagged on native VLAN '+d.native+'. Existing interfaces, DHCP and Wi-Fi bindings are preserved. Add tagged guest VLANs after confirmation.';
  }else if(d.kind==='subnet'){
   const v=next.vlans.find(v=>v.role==='guest'&&(v.vlan||v.vid)===d.vid),a=(d.address||'').split('.').map(Number);
   if(!v||!ip(d.address)||a[3]!==1||!(a[0]===10||(a[0]===172&&a[1]>=16&&a[1]<=31)||(a[0]===192&&a[1]===168)))fail('Select a guest VLAN and a private /24 gateway ending in .1.');
   const num=x=>x.split('.').reduce((a,b)=>a*256+Number(b),0);
   if(next.interfaces.some(i=>{if(i.id==='bpn'+d.vid||!i.ipaddr)return false;const bits=(i.netmask||'255.255.255.0').split('.').reduce((a,v)=>a+Number(v).toString(2).replaceAll('0','').length,0),block=2**(32-Math.min(24,bits));return Math.floor(num(d.address)/block)===Math.floor(num(i.ipaddr)/block);}))fail('The requested subnet overlaps an existing network.');
   v.subnet=d.address;next.interfaces=next.interfaces.filter(i=>i.id!=='bpn'+d.vid);next.interfaces.push({id:'bpn'+d.vid,device:'br-bpv'+d.vid,proto:'static',ipaddr:d.address,netmask:'255.255.255.0'});
   next.dhcp??={};next.dhcp['bpn'+d.vid]={start:50,limit:150,leasetime:'1h'};
   summary='VLAN '+d.vid+': '+d.address+'/24, DHCP .50–.199, one-hour leases. Guest subnets are isolated at the routed firewall. Existing clients must renew their leases.';
  }else if(d.kind==='backflow'){
   if(!['0','1'].includes(String(d.enabled)))fail('Choose whether VLAN ID backflow is enabled.');
   next.backflow=String(d.enabled)==='1';summary=next.backflow?'VLAN ID backflow enabled for the detected WAN/trunk. Future guest tags are carried toward that cable; untagged internet remains unchanged.':'VLAN ID backflow disabled. Untagged WAN routing remains unchanged.';
  }else if(d.kind==='vendo'){
   if(!Object.hasOwn(station.slots,d.slot)||(d.vid!=='0'&&!n.vlans.some(v=>v.role==='guest'&&(v.vlan||v.vid)===d.vid)))fail('Select an existing controller and guest VLAN.');
   if(coinWindow&&!coinWindow.done&&coinWindow.expires>Date.now()-8000&&coinWindow.slot===d.slot)fail('Finish the active coin purchase first.');
   next.vendoBindings??={};next.vendoBindings[d.slot]=d.vid;summary='Controller '+d.slot+': customer VLAN '+d.vid+' (0 means any guest link). Existing credit is preserved.';
  }else if(d.kind==='lan'){
   next.lan_bindings??=[];const device=next.devices.find(p=>p.id===d.port);
   if(d.remove==='1'){if(!next.lan_bindings.includes(d.port))fail('Only Blaze-added direct ports can be removed.');next.lan_bindings=next.lan_bindings.filter(p=>p!==d.port);device.bindable=true;device.master='';}
   else{if(d.remove!=='0'||!device?.bindable)fail('Use an unassigned physical Ethernet port.');next.lan_bindings.push(d.port);device.bindable=false;device.master='br-blazeguest';}
   summary=(d.remove==='1'?'Detach ':'Bind ')+d.port+' to the guest bridge. Other LAN and WAN assignments remain unchanged.';
  }else if(d.kind==='vlan'){
   const parent=n.devices.find(x=>x.id===d.parent);if(!Number.isInteger(Number(d.vid))||Number(d.vid)<2||Number(d.vid)>4094||!parent||!['ap','guest'].includes(d.role))fail('Select VLAN ID 2-4094 and a detected parent.');
   if(parent.conduit||parent.master)fail('Select the VLAN-filtered bridge, not a DSA CPU conduit or enslaved port.');
   if(n.vlans.some(v=>(v.vlan||v.vid)===d.vid))fail('This VLAN already exists; it was not overwritten.');
   if(parent.filtering&&(!d.ports||d.ports.split(' ').some(p=>!parent.ports.includes(p))))fail('Select valid tagged trunk ports.');
   if(!parent.filtering&&d.ports)fail('Port selection is only for VLAN-filtered bridges.');
   next.vlans.push({id:'bpv'+d.vid,vlan:d.vid,device:d.parent,ports:d.ports,role:d.role,managed:true});if(d.role==='ap')next.interfaces.push({id:'bpn'+d.vid,device:'br-bpv'+d.vid,proto:'none'});
   summary='Add VLAN '+d.vid+' on '+d.parent+' ('+d.ports+' tagged), role '+d.role+'. Existing VLANs and untagged assignments remain unchanged. The far end must carry the same ID.';
  }else if(d.kind==='wifi'){
   const old=n.wifi.find(w=>w.id===d.id);if(!idOK(d.id)||(!old&&!d.id.startsWith('bpw_'))||!n.radios.some(r=>r.id===d.radio)||!n.interfaces.some(i=>i.id===d.network))fail('Select a valid profile, radio and network.');
   if(!d.ssid||new TextEncoder().encode(d.ssid).length>32||/[\x00-\x1f\x7f]/.test(d.ssid))fail('SSID must contain 1-32 bytes without control characters.');
   if(!['none','psk2'].includes(d.encryption))fail('Choose Open or WPA2.');
   if(d.encryption==='psk2'&&(!d.password||d.password.length<8||d.password.length>63)&&!(old?.encryption==='psk2'&&old.hasKey&&!d.password))fail('Enter a WPA2 password of 8-63 bytes.');
   const row={id:d.id,device:d.radio,network:d.network,ssid:d.ssid,encryption:d.encryption,disabled:d.disabled,hidden:d.hidden,isolate:d.isolate,hasKey:d.encryption==='psk2',managed:old?old.managed:true};
   next.wifi=next.wifi.filter(w=>w.id!==d.id).concat(row);summary='Wi-Fi profile '+d.id+': SSID '+d.ssid+' on '+d.radio+', network '+d.network+', '+d.encryption+'. Radio settings are retained. Password is not shown.';
  }else if(d.kind==='radio'){
   const row=next.radios.find(r=>r.id===d.id);if(!row||(d.channel!=='auto'&&!row.channels.includes(d.channel))||Number(d.txpower)<0||Number(d.txpower)>30)fail('Choose a detected channel and power from 0-30 dBm.');
   Object.assign(row,{channel:d.channel,txpower:d.txpower,disabled:d.disabled});summary='Radio '+d.id+': channel '+d.channel+', requested power '+d.txpower+' dBm. This affects all SSIDs on this radio; country and width are preserved.';
  }else if(d.kind==='wan'){
   const row=next.interfaces.find(i=>i.id===d.id&&i.wan);if(!row||!['dhcp','static','pppoe'].includes(d.proto))fail('Select a detected upstream and connection type.');
   if(Number(d.mtu)<576||Number(d.mtu)>9000||Number(d.metric)<0||Number(d.metric)>65535)fail('Invalid route metric or MTU.');
   if(d.dns.trim().split(/\s+/).filter(Boolean).some(s=>!ip(s)))fail('Use IPv4 DNS addresses separated by spaces.');
   if(d.proto==='static'&&(!ip(d.ipaddr)||!ip(d.gateway)||!/^255\.(255|254|252|248|240|224|192|128|0)\.(255|254|252|248|240|224|192|128|0)\.(252|248|240|224|192|128|0)$/.test(d.netmask)))fail('Enter valid static IPv4 settings.');
   if(d.proto==='pppoe'&&(!d.username||(!d.password&&!row.hasKey)||Number(d.mtu)>1492))fail('Enter PPPoE credentials and MTU up to 1492.');
   for(const f of ['proto','ipaddr','netmask','gateway','dns','metric','mtu','username'])row[f]=d[f];row.hasKey=d.proto==='pppoe';summary='Upstream '+d.id+': '+d.proto+', metric '+d.metric+', MTU '+d.mtu+'. IPv6 and firewall zones are preserved. Credentials are not shown.';
  }else if(d.kind==='remove'){
   if(d.id.startsWith('bpw_')&&next.wifi.some(w=>w.id===d.id&&w.managed))next.wifi=next.wifi.filter(w=>w.id!==d.id);
   else{const row=next.vlans.find(v=>v.id===d.id);if(!row)fail('Select a Blaze-created profile.');const vid=row.vlan||row.vid;if(Object.values(next.vendoBindings||{}).includes(vid))fail('Unbind its coin-slot controllers before deleting this VLAN.');if(next.wifi.some(w=>w.network==='bpn'+vid))fail('Remove or rebind its SSIDs before removing the VLAN.');if(next.dhcp)delete next.dhcp['bpn'+vid];next.vlans=next.vlans.filter(v=>v.id!==d.id);next.interfaces=next.interfaces.filter(i=>i.id!=='bpn'+vid);}summary='Remove only Blaze-created profile '+d.id+'.';
  }else fail('Unknown network operation.');
  if(['hybrid','subnet'].includes(d.kind)&&coinWindow&&!coinWindow.done&&coinWindow.expires>Date.now()-8000)fail('Finish active coin purchases before changing the network.');
  networkReview={idleRequired:['hybrid','subnet','vendo'].includes(d.kind),requiresRadio:['wifi','radio'].includes(d.kind),token:crypto.randomUUID().replaceAll('-',''),next,baseline:JSON.stringify(n)};return JSON.stringify({token:networkReview.token,summary:summary+' Offline preview: changes affect this demo only.'});
 }
 if(op==='net-apply'){
  if(networkReview?.idleRequired&&coinWindow&&!coinWindow.done&&coinWindow.expires>Date.now()-8000)fail('Finish active coin purchases before changing the network.');
  if(station.networkPending||!networkReview||(networkReview.requiresRadio&&station.noWifi)||body.split(' ')[1]!==networkReview.token||networkReview.baseline!==JSON.stringify(n))fail('Review the settings again.');
  station.networkPending={token:networkReview.token,expires:Math.floor(Date.now()/1000)+120,before:structuredClone(n)};station.network=networkReview.next;remember();return JSON.stringify({token:station.networkPending.token,expires:station.networkPending.expires});
 }
 if(op==='net-confirm'||op==='net-rollback'){
  if(!station.networkPending||body.split(' ')[1]!==station.networkPending.token)fail('No matching pending change.');
  if(op==='net-rollback')station.network=station.networkPending.before;delete station.networkPending;remember();return op==='net-confirm'?'Network settings confirmed in the offline preview.':'Previous demo settings restored.';
 }
 fail('Unknown network operation.');
}
