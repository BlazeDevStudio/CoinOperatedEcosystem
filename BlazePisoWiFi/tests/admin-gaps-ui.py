from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#rates')
 for amount,minutes,hours in [('5','5','1'),('10','15','2')]:
  p.locator('#bonus-amount').fill(amount);p.locator('#bonus-minutes').fill(minutes);p.locator('#bonus-validity').fill(hours);p.locator('#bonus-form button').click()
 p.wait_for_function('()=>station.bonuses.length===2&&station.bonuses[1][2]===7200')
 p.evaluate("guestCommand('collect slot1');guestCommand('pulse 5')")
 start=p.evaluate('Math.floor(coinWindow.started/1000)')
 assert p.evaluate('customerPolicy(demoMac).deadline')==start+3600
 p.locator('#bonus-validity').fill('3');p.locator('#bonus-form button').click()
 p.wait_for_function('()=>station.bonuses[1][2]===10800')
 p.evaluate("guestCommand('pulse 5');guestCommand('pulse 10');guestCommand('finish '+coinWindow.id)")
 assert p.evaluate('customerPolicy(demoMac).deadline')==start+7200
 p.screenshot(path=str(out/'Admin-Bonus-Validity.png'),full_page=True)
 p.locator('nav a[href="#system"]').click()
 p.wait_for_function("()=>document.querySelector('#system-zone').options.length>400")
 p.locator('#system-name').fill('Blaze-Lab');p.locator('#system-zone').select_option('America/New_York')
 p.locator('#system-servers').fill('time.cloudflare.com\ntime.google.com');p.locator('#system-settings button').click()
 p.wait_for_function("()=>station.systemZone==='America/New_York'")
 assert p.evaluate('station.ntpServers')==['time.cloudflare.com','time.google.com']
 assert p.evaluate('station.system[1]')=='EST5EDT,M3.2.0,M11.1.0'
 p.reload();p.wait_for_function("()=>document.querySelector('#system-zone').value==='America/New_York'")
 assert p.locator('#system-servers').input_value()=='time.cloudflare.com\ntime.google.com'
 p.locator('#system-servers').fill('invalid;name');p.locator('#system-settings button').click()
 p.locator('#system-status').filter(has_text='NTP hostnames').wait_for()
 assert p.evaluate('station.ntpServers')==['time.cloudflare.com','time.google.com']
 p.reload();p.wait_for_function("()=>document.querySelector('#system-zone').value==='America/New_York'")
 assert 'America/New_York' in p.locator('#system-time').inner_text()
 p.screenshot(path=str(out/'Admin-Timezone-NTP.png'),full_page=True)
 p.evaluate("async()=>{try{await mockAdmin('accounts edit\\nDO_NOT_LOG_PASSWORD\\nadmin\\nadmin\\nDO_NOT_LOG_PASSWORD\\nend');}catch{}}")
 p.locator('nav a[href="#logs"]').click();p.locator('#audit-rows tr').first.wait_for()
 assert 'DO_NOT_LOG_PASSWORD' not in p.locator('#audit-rows').inner_text()
 p.locator('#audit-filter').fill('system-save')
 assert p.locator('#audit-rows tr').count()==2
 assert 'denied' in p.locator('#audit-rows').inner_text() and 'completed' in p.locator('#audit-rows').inner_text()
 with p.expect_download() as dl:p.locator('#audit-export').click()
 csv=out/'Test-Admin-Activity.csv';dl.value.save_as(csv)
 assert 'system-save' in csv.read_text() and 'DO_NOT_LOG_PASSWORD' not in csv.read_text()
 p.locator('#audit-filter').fill('');p.screenshot(path=str(out/'Admin-Activity.png'),full_page=True)
 p.locator('#demo-role').select_option('viewer');p.wait_for_function("()=>document.body.dataset.role==='viewer'")
 assert p.evaluate("async()=>{try{await mockAdmin('system-save Bad UTC 1 -');return false;}catch{return true;}}")
 p.locator('nav a[href="#logs"]').click();p.locator('#audit-refresh').click()
 p.wait_for_function("()=>document.querySelector('#audit-rows').textContent.includes('viewer')")
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 print('PASS bonus validity, immutable purchase terms, 400+ named zones, NTP save/reload/validation, audit privacy/filter/export/roles and mobile layout')
 b.close()
