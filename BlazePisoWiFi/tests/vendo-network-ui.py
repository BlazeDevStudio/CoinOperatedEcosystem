from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe');p=b.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#subvendos');p.locator('#vendo-slot option').first.wait_for(state='attached')
 p.evaluate("async()=>{const r=JSON.parse(await mockAdmin('net-review '+JSON.stringify({kind:'vlan',vid:'200',parent:'wan',role:'guest',ports:''})));const a=JSON.parse(await mockAdmin('net-apply '+r.token));await mockAdmin('net-confirm '+a.token);}")
 p.reload();p.locator('#vendo-vlan').select_option('200');p.locator('#vendo-form button').first.click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.wait_for_function("()=>station.network.vendoBindings?.slot1==='200'")
 assert p.evaluate("()=>{try{guestCommand('collect slot1');return false;}catch{return true;}}")
 p.locator('#demo-customer-vlan').fill('200');p.locator('#demo-customer-vlan').dispatch_event('change')
 assert p.evaluate("guestCommand('collect slot1')").startswith('demo')
 p.evaluate("guestCommand('pulse 5');guestCommand('finish '+coinWindow.id)")
 assert p.evaluate('left(customer())')>=2998
 p.screenshot(path=str(out/'Admin-Vendo-VLAN.png'),full_page=True)
 assert not errors,errors
 b.close()
print('VENDO_PREVIEW_PURCHASE_TEST_PASSED')
