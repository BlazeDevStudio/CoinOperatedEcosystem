from pathlib import Path
import base64,zipfile,tarfile,io,re,json
def build(out):
    d=Path(__file__).resolve().parent
    with zipfile.ZipFile(out/"BlazePisoWiFi-Full.zip") as z,tarfile.open(fileobj=io.BytesIO(z.read("overlay.tar.gz"))) as t:
     files={m.name[8:]:t.extractfile(m).read().decode() for m in t if m.isfile() and m.name.startswith("payload/") and not m.name.endswith((".hash",".gif"))}
     gif="payload/customer/coin-insert.gif"
     animation=base64.b64encode(t.extractfile(gif).read()).decode() if gif in t.getnames() else None
    zone_data=json.dumps([line.split('|') for line in files['timezones'].splitlines() if line])
    def script(s):return '<script>'+s+'</script>'
    def literal(s):return json.dumps(s,ensure_ascii=False).replace('<','\\u003c')
    def child(isDesigner):
     h=files['customer/index.html'].replace('<link rel="stylesheet" href="/customer.css">','<style>'+files['customer/customer.css']+'</style>')
     if animation:
      h=h.replace('src="coin-insert.gif"','src="data:image/gif;base64,'+animation+'"')
     h=h.replace('<a class="operator" href="/admin/">Operator sign-in</a>','')
     h=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>','',h)
     s=files['customer/customer.js'];s=re.sub(r"const preview = [^;]*;","const preview = "+str(isDesigner).lower()+";",s)
     s=s[:s.index('async function call(action)')]+'''async function call(action){return parent.guestCommand(action);}
    '''+s[s.index('function renderStatus'):]
     s=s.replace("event.origin!==location.origin || ",'').replace("fetch('/cgi-bin/theme',{cache:'no-store'}).then(r=>r.json()).then(applyDesign).catch(()=>{});","window.updatePublished=()=>{applyDesign(parent.demoTheme());refresh();};updatePublished();")
     s=s.replace("navigator.sendBeacon('/cgi-bin/api','finish '+activeWindow)", "call('finish '+activeWindow)")
     s=s.replace('byId(\'gateway\').textContent=location.hostname;',"""byId('gateway').textContent='12.6.20.1';""")
     if not isDesigner:
      h=h.replace('<output id="message"', '<label>Simulated pulses<select id="test-pulses"><option>1</option><option>5</option><option>10</option><option>21</option></select></label><button type="button" class="action" id="pulse">Insert test coin</button><output id="message"')
      s+="""\nbyId('pulse').onclick=async()=>{try{await call('pulse '+byId('test-pulses').value);await refresh();}catch(e){byId('message').textContent=e.message;}};"""
     h=h.replace('<script src="/lpb.js"></script>',script(files['customer/lpb.js']))
     return h.replace('<script src="/customer.js"></script>',script(s))
    guest=child(False)
    bootstrap='const factoryZones='+zone_data+';\nconst factoryTheme='+files['default-theme.json']+';\n'+(d/'state.js').read_text(encoding='utf-8-sig')+'\nfunction demoTheme(){return station.theme;}'
    guest=guest.replace('<body>', '<body><aside style="text-align:center;padding:.6rem">Offline customer test · simulated coins</aside>'+script(bootstrap))
    (out/'BlazePisoWiFi-Portal-Preview.html').write_text(guest,encoding='utf-8')
    h=files['admin/index.html'];s=files['admin/admin.js']
    s=s[:s.index('async function command(body)')]+'async function command(body){return mockAdmin(body);}\n'+s[s.index('async function refresh()'):]
    s=s.replace("el('edition').textContent='Blaze PisoWiFi · '+edition","el('edition').textContent='Full edition · Offline mock'")
    accounts=files['admin/accounts.js'];accounts=re.sub(r" if\(location.protocol !== 'https:'\) \{.*?\n \}","",accounts,flags=re.S)
    accounts=re.sub(r"  accountStatus.textContent = old === signedIn.*?\n  if\(old !== signedIn\)setTimeout\(loadAccounts,4500\);","  await loadAccounts();accountStatus.textContent='Saved for this tab. Signed in as '+actor;",accounts,flags=re.S)
    designer=files['admin/designer.js'];start=designer.index('      const defaults=');end=designer.index('saved=JSON.parse',start)
    designer=designer[:start]+'      factory={...factoryTheme};'+designer[end:]
    designer=designer.replace("frame.src=stationBase+'/preview.html'","frame.srcdoc=designerHtml").replace(',location.origin);',",'*');")
    h=h.replace('Station dashboard</title>','Interactive admin mock</title>')
    h=h.replace('<link rel="stylesheet" href="/base.css"><link rel="stylesheet" href="/station.css">','''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-src about:; img-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><style>'''+files['admin/base.css']+files['admin/station.css']+'''
    .station header{gap:.5rem;flex-wrap:wrap}.station header span{margin-right:auto}#notes-button{background:var(--admin-primary);color:var(--admin-button-ink);border-color:var(--admin-primary)}
    .station dialog{background:#fff;color:#172d2c;border:1px solid #bacdc4;border-radius:.7rem;width:min(32rem,94vw);padding:1.5rem}.station dialog::backdrop{background:#10292288}.station dialog h2{margin-top:0}.station dialog textarea{width:100%;min-height:8rem;font:inherit;padding:.7rem}.review-actions{display:flex;flex-wrap:wrap;gap:.6rem;margin:.8rem 0}.station #result{white-space:pre-wrap}
    #customer iframe{display:block;width:min(100%,29rem);height:40rem;border:0;border-radius:1rem;background:#090e18}
    .station aside .mock-controls{border:0;background:transparent;color:#ccdfd6;text-decoration:underline;align-self:flex-start;margin-top:1rem;font-size:.82rem}
    #customer section p,.review-hint{color:#4a6055}#customer section h2{margin-top:0}.station [hidden]{display:none!important}
    </style>''')
    h=h.replace('Download rates, portal design, controller pairing keys and device mappings.', 'Export this preview’s rates, design, names, promotions and voucher templates as JSON. This demo export contains no controller keys.')
    h=h.replace('<p class="device"','<button class="mock-controls" id="reset-demo">Reset demo data</button><p class="device"')
    h=h.replace('<a href="#sessions">Sessions','<a href="#customer">Customer test</a><a href="#sessions">Sessions')
    h=h.replace('<button id="refresh">','<button id="notes-button">Review notes</button><button id="refresh">')
    h=h.replace('<a href="#rates">Set coin rate','<a href="#customer">Try a coin purchase</a><a href="#rates">Set coin rate')
    h=h.replace('<article id="sessions"', '''<article id="customer" hidden><h1>Customer test</h1><section><p>Use the customer portal below. Select <b>Insert Coin</b>, open a slot, then select a pulse value and press <b>Insert test coin</b> repeatedly, then tap <b>Done</b>. Check the resulting time, session and sale in the dashboard.</p><iframe id="guest-demo" title="Test customer portal"></iframe></section><section><h2>Simulated data transfer</h2><p>Tests the sample customer’s validity, data and speed limits without sending network traffic. Uses a one-second transfer window; hardware packet bursts are not simulated.</p><label>Upload MiB<input id="demo-data-up" type="number" min="0" value="1"></label><label>Download MiB<input id="demo-data-down" type="number" min="0" value="1"></label><button id="demo-data-send">Simulate transfer</button><output id="demo-data-result"></output></section></article><article id="sessions"''')
    h=h.replace('<h2>Revoke access</h2>','<h2>Revoke access</h2><p>Select a device in the table to fill its address.</p>')
    h=h.replace('<form id="account-form">','<p class="review-hint">Try account changes with the demo login <b>admin</b> and password <b>review123</b>. Use invented passwords here. Demo accounts last for this tab until reload.</p><form id="account-form" autocomplete="off">').replace('autocomplete="current-password"','autocomplete="off"')
    h=h.replace('</main>', '''<dialog id="notes-dialog"><h2>Review notes</h2><label><b id="note-page"></b><textarea id="note-input" placeholder="What is missing or should change on this screen?"></textarea></label><div class="review-actions"><button id="export-notes">Export all notes (.txt)</button><button id="close-notes">Done</button></div><output id="notes-status" aria-live="polite"></output></dialog></main>''')
    scripts='const factoryZones='+zone_data+';\nconst factoryTheme='+files['default-theme.json']+';\nconst guestHtml='+literal(child(False))+';\nconst designerHtml='+literal(child(True))+';\n'+(d/'state.js').read_text(encoding='utf-8-sig')+'\nfunction demoTheme(){return station.theme;}\n'+files['admin/units.js']+'\n'+s+'\n'+files['admin/scheduler.js']+'\n'+files['admin/slots.js']+'\n'+files['admin/remote.js']+'\n'+accounts+'\n'+files['admin/management.js'].replace('Blaze-settings.tgz','Blaze-preview-settings.json')+'\n'+(d/'network.js').read_text(encoding='utf-8')+'\n'+files['admin/network.js']+'\n'+files['admin/operations.js']+'\n'+files['admin/benefits.js']+'\n'+files['admin/session-policies.js']+'\n'+files['admin/plan-terms.js']+'\n'+files['admin/audit.js']+'\n'+files['admin/access-rules.js']+'\n'+files['admin/studio.js']+'\n'+designer+'\n'+(d/'review.js').read_text(encoding='utf-8-sig')
    scripts+="""\nconst serialDemo=document.createElement('section');serialDemo.innerHTML='<h2>Offline serial pulse test</h2><p>Save a modem-pin mapping and open a customer Insert Coin purchase first. This simulates signals; it does not drive hardware.</p><label>Pulses<input id=demo-serial-count type=number min=1 max=255 value=21></label><button id=demo-serial-send>Send simulated pulse burst</button><button id=demo-serial-disconnect>Simulate disconnect / fault</button><output id=demo-serial-result></output>';document.getElementById('slots').append(serialDemo);document.getElementById('demo-serial-send').onclick=()=>{try{const slot=document.getElementById('slot').value,n=+document.getElementById('demo-serial-count').value;if(!Number.isInteger(n)||n<1||n>255)throw Error('Use 1–255 pulses.');const f=station.serialMappings?.[slot]?.split(' '),active=f?.[4]==='rising'?1:0,events=[];for(let i=0;i<n;i++)events.push([100+i*120,active],[160+i*120,1-active]);document.getElementById('demo-serial-result').textContent=simulateSerialEdges(slot,events)+' pulses credited in the same purchase.';}catch(e){document.getElementById('demo-serial-result').textContent=e.message;}};document.getElementById('demo-serial-disconnect').onclick=()=>{station.serialFaults??={};station.serialFaults[document.getElementById('slot').value]=true;remember();document.getElementById('demo-serial-result').textContent='Simulated capture fault: acceptance inhibited; credit preserved.';};\nconst domainTest=document.createElement('section');domainTest.innerHTML='<h2>Offline rule test</h2><p>Simulated DNS and customer access only. No request is sent to this site.</p><label>Hostname<input id=demo-domain-host value=example.com></label><button id=demo-domain-test>Test customer access</button><output id=demo-domain-result></output>';document.getElementById('domains').append(domainTest);document.getElementById('demo-domain-test').onclick=()=>document.getElementById('demo-domain-result').textContent=simulateDomainAccess(document.getElementById('demo-domain-host').value);\nconst vlanDemo=document.createElement('label');vlanDemo.textContent='Simulated customer VLAN (0 = direct guest)';const vlanInput=document.createElement('input');vlanInput.id='demo-customer-vlan';vlanInput.type='number';vlanInput.min=0;vlanInput.max=4094;vlanInput.value=station.demoVlan||0;vlanInput.onchange=()=>{station.demoVlan=Number(vlanInput.value);remember();};vlanDemo.append(vlanInput);document.getElementById('subvendos').append(vlanDemo);\nconst hardwareButton=document.createElement('button');hardwareButton.id='demo-radio-toggle';hardwareButton.textContent='Simulate remove / insert Wi-Fi card';hardwareButton.onclick=()=>{station.noWifi=!station.noWifi;remember();window.dispatchEvent(new Event('blaze-hardware-change'));};document.querySelector('aside').append(hardwareButton);\ndocument.getElementById('demo-data-send').onclick=()=>{const result=document.getElementById('demo-data-result');try{const r=simulateTraffic(demoMac,+document.getElementById('demo-data-up').value*1048576,+document.getElementById('demo-data-down').value*1048576,1);result.textContent=(r.passed/1048576).toFixed(3)+' MiB admitted; '+(r.blocked/1048576).toFixed(3)+' MiB blocked by limits.';document.getElementById('guest-demo').contentWindow.refresh();}catch(e){result.textContent=e.message;}};"""
    h=h[:h.index('<script src="/units.js">')]+script(scripts)+'</body></html>'
    (out/'BlazePisoWiFi-Interactive-Admin.html').write_text(h,encoding='utf-8')
    build_ultra(out)

def build_ultra(out):
    d=Path(__file__).resolve().parent
    with zipfile.ZipFile(out/'BlazePisoWiFi-UltraLight.zip') as z,tarfile.open(fileobj=io.BytesIO(z.read('overlay.tar.gz'))) as t:
        files={m.name[8:]:t.extractfile(m).read().decode() for m in t if m.isfile() and m.name.startswith('payload/') and not m.name.endswith('.hash')}
    h=files['admin/index.html'].replace('<link rel="stylesheet" href="/station.css">','<style>'+files['admin/station.css']+'</style>')
    h=h.replace('<main>','<main><p>Offline Ultra Light preview. All changes are simulated and saved in this browser. Demo account: admin / review123.</p>')
    s=files['admin/admin.js'];a=s.index('async function command(body)');b=s.index('function tableRow',a)
    s=s[:a]+"async function command(body){return mockAdmin(body);}\n"+s[b:]
    s=s.replace("a.download='Blaze-settings.tgz'","a.download='Blaze-preview-settings.json'")
    accounts=re.sub(r" if\(location.protocol !== 'https:'\) \{.*?\n \}",'',files['admin/accounts.js'],flags=re.S)
    accounts=re.sub(r"  accountStatus.textContent = old === signedIn.*?\n  if\(old !== signedIn\)setTimeout\(loadAccounts,4500\);","  await loadAccounts();accountStatus.textContent='Saved for this tab. Signed in as '+actor;",accounts,flags=re.S)
    state=(d/'state.js').read_text(encoding='utf-8').replace("blaze-review-station-v1","blaze-ultra-review-station-v1").replace('blaze-review-purchase','blaze-ultra-review-purchase')
    state=state.replace("['Full','Demo station'", "['UltraLight','Demo station'").replace("'18 MiB free'", "'Compact profile; see measured storage requirements'")
    state=state.replace("slots:{slot1:'esp',slot2:'usb'}","slots:{slot1:'esp'}")
    scripts='const factoryTheme='+files['default-theme.json']+';\n'+state+'\n'+files['admin/units.js']+'\n'+s+'\n'+accounts
    for f in ['remote.js','session-policies.js','plan-terms.js','audit.js','access-rules.js']:scripts+='\n'+files['admin/'+f]
    h=h[:h.index('<script src="/units.js">')]+'<script>'+scripts+'</script></body></html>'
    (out/'BlazePisoWiFi-UltraLight-Preview.html').write_text(h,encoding='utf-8')
