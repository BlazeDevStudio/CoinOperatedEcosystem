from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#vlans')
 p.locator('#vlan-parent option[value="br-lan"]').wait_for(state='attached')
 assert p.locator('#vlan-parent option[value="cpu0"]').count()==0
 rejected=p.evaluate("""async()=>{try{await command('net-review '+JSON.stringify({kind:'vlan',vid:'222',parent:'cpu0',ports:'',role:'ap'}));return false;}catch(e){return e.message.includes('conduit');}}""")
 assert rejected
 p.locator('nav a[href="#network"]').click();p.locator('#path-refresh').click()
 p.locator('#path-report').filter(has_text='OFFLINE SIMULATION').wait_for()
 assert 'ttyS0 reserved' in p.locator('#path-report').inner_text()
 with p.expect_download() as d:p.locator('#path-export').click()
 d.value.save_as(str(out/'Preview-network-report.txt'))
 assert not errors,errors
 p.screenshot(path=str(out/'Admin-Network-Diagnostics.png'),full_page=True)
 b.close()
 print('PASS network report refresh/export and DSA parent rejection')
