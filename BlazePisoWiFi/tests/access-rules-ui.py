from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#sessions')
 p.locator('#transfer-source option').first.wait_for(state='attached')
 p.locator('#transfer-source').select_option('02:00:00:00:00:32')
 p.locator('#transfer-destination').select_option('02:00:00:00:00:21|12.6.20.21')
 p.evaluate("station.customerPolicies={'02:00:00:00:00:32':{deadline:Math.floor(Date.now()/1000)+7200,quota:10485760,used:2048,up:16,down:32}}")
 old_end=p.evaluate("station.sessions.find(s=>s.mac.endsWith(':32')).end")
 p.locator('#transfer-form button').first.click();p.locator('#transfer-apply').click()
 p.locator('#transfer-status').filter(has_text='moved once').wait_for()
 assert p.evaluate('customer().end')==old_end
 assert p.evaluate('customerPolicy(demoMac).used')==2048
 assert p.evaluate('customerPolicy(demoMac).up')==16
 assert p.evaluate("left(station.sessions.find(s=>s.mac.endsWith(':32')))")==0
 assert p.evaluate('station.transfers.length')==1
 assert p.evaluate("async()=>{try{await mockAdmin('transfer-apply missing');return false;}catch{return true;}}")
 p.screenshot(path=str(out/'Admin-Session-Transfer.png'),full_page=True)
 p.locator('nav a[href="#domains"]').click()
 p.locator('#domain-name').fill('example.com');p.locator('#domain-mode').select_option('allow');p.locator('#domain-form button').first.click()
 p.locator('#domain-rows tr').first.wait_for()
 assert p.locator('#domain-rows').inner_text().find('example.com')>=0
 p.locator('#domain-name').fill('blocked.example.com');p.locator('#domain-mode').select_option('block');p.locator('#domain-form button').first.click()
 p.wait_for_function('()=>station.domains.length===2')
 p.locator('#domain-name').fill('*.example.com');p.locator('#domain-form button').first.click()
 p.locator('#domain-status').filter(has_text='No URLs or wildcards').wait_for()
 assert p.evaluate('station.domains.length')==2
 assert p.evaluate("simulateDomainAccess('example.com')").startswith('Allowed before payment')
 assert p.evaluate("simulateDomainAccess('blocked.example.com')").startswith('Blocked')
 p.screenshot(path=str(out/'Admin-Domain-Access.png'),full_page=True)
 p.reload();p.locator('#domain-rows tr').first.wait_for();assert p.locator('#domain-rows tr').count()==2
 p.locator('nav a[href="#wifi"]').click();p.locator('#wifi-radio option').first.wait_for(state='attached')
 p.locator('#demo-radio-toggle').click();p.wait_for_function("()=>location.hash==='#vlans'")
 assert not p.locator('nav a[href="#wifi"]').is_visible()
 assert not p.locator('#wifi').is_visible()
 assert p.evaluate("async()=>{try{await mockAdmin('net-review '+JSON.stringify({kind:'radio',id:'radio0',channel:'auto',txpower:'20',disabled:'0'}));return false;}catch{return true;}}")
 p.locator('#lan-port').select_option('eth2');p.locator('#lan-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.wait_for_function("()=>station.network.lan_bindings.includes('eth2')")
 assert p.evaluate("station.network.interfaces.find(i=>i.id==='wan').proto")=='dhcp'
 p.screenshot(path=str(out/'Admin-External-AP-No-Radio.png'),full_page=True)
 p.locator('#demo-radio-toggle').click();p.wait_for_function("()=>document.querySelector('nav a[href=\"#wifi\"]').dataset.radioMissing==='0'")
 assert p.locator('nav a[href="#wifi"]').is_visible()
 # Hardware removal invalidates a reviewed radio edit even before UI polling.
 p.evaluate("async()=>{const review=JSON.parse(await mockAdmin('net-review '+JSON.stringify({kind:'radio',id:'radio0',channel:'auto',txpower:'20',disabled:'0'})));station.noWifi=true;try{await mockAdmin('net-apply '+review.token);throw Error('accepted missing radio');}catch(e){if(e.message==='accepted missing radio')throw e;}station.noWifi=false;}")
 p.locator('#demo-role').select_option('viewer');p.wait_for_function("()=>document.body.dataset.role==='viewer'")
 assert not p.locator('nav a[href="#domains"]').is_visible()
 for cmd in ['domain-save denied.example.com block 1','transfer-review 02:00:00:00:00:21 02:00:00:00:00:32 12.6.20.32']:
  assert p.evaluate("async cmd=>{try{await mockAdmin(cmd);return false;}catch{return true;}}",cmd)
 assert not errors,errors
 p.goto((out/'BlazePisoWiFi-UltraLight-Preview.html').as_uri()+'#sessions')
 p.locator('#transfer-source option').first.wait_for(state='attached')
 p.locator('#transfer-source').select_option('02:00:00:00:00:45')
 p.locator('#transfer-destination').select_option('02:00:00:00:00:21|12.6.20.21')
 p.locator('#transfer-form button').first.click();p.locator('#transfer-apply').click()
 p.locator('#transfer-status').filter(has_text='moved once').wait_for()
 assert p.evaluate('customer().held')==720
 p.locator('nav a[href="#domains"]').click()
 p.locator('#domain-name').fill('example.com');p.locator('#domain-form button').first.click();p.locator('#domain-rows tr').first.wait_for()
 p.reload();p.locator('#domain-rows tr').first.wait_for();assert p.locator('#domains').is_visible()
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.screenshot(path=str(out/'UltraLight-Domain-Access.png'),full_page=True)
 assert not errors,errors
 b.close()
print('ACCESS_RULES_AND_RADIO_UI_PASSED')
