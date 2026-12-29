from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#rates')
 p.locator('#edition').filter(has_text='Offline mock').wait_for()
 for amount,minutes in [('5','5'),('10','15')]:
  p.locator('#bonus-amount').fill(amount);p.locator('#bonus-minutes').fill(minutes);p.locator('#bonus-form button').click()
 p.wait_for_function('() => station.bonuses.length===2')
 p.evaluate("() => guestCommand('collect slot1')")
 p.evaluate("() => guestCommand('pulse 5')")
 assert p.evaluate('coinWindow.bonus')==300
 p.locator('#bonus-minutes').fill('20');p.locator('#bonus-form button').click()
 p.wait_for_function('() => station.bonuses[1][1]===1200')
 p.evaluate("() => guestCommand('pulse 5')")
 assert p.evaluate('coinWindow.bonus')==900
 p.evaluate("() => guestCommand('finish '+coinWindow.id)")
 p.locator('#bonus-amount').fill('7.50');p.locator('#bonus-minutes').fill('1');p.locator('#bonus-form button').click();p.locator('#bonus-status').filter(has_text='smaller bonus').wait_for()
 assert p.evaluate('station.bonuses.length')==2
 p.screenshot(path=str(out/'Admin-Purchase-Bonuses.png'),full_page=True)
 p.locator('nav a[href="#logs"]').click()
 p.wait_for_function("() => document.querySelector('#bonus-log-rows').rows.length===1")
 p.locator('nav a[href="#backup"]').click()
 with p.expect_download() as result:p.locator('#backup-download').click()
 archive=out/'Test-Preview-Settings.json';result.value.save_as(archive)
 data=json.loads(archive.read_text(encoding='utf-8'));assert data['format']=='blaze-preview-settings-1'
 assert 'sales' not in data['settings'] and 'sessions' not in data['settings']
 p.evaluate("() => mockAdmin('rate 120 200')")
 before=p.evaluate('JSON.stringify(station.sales)')
 p.locator('#restore-file').set_input_files(archive);p.locator('#restore-form button').click();p.locator('#restore-status').filter(has_text='Validated').wait_for()
 assert p.evaluate('station.seconds')==120
 p.locator('#restore-apply').click();p.locator('#restore-status').filter(has_text='restored').wait_for()
 assert p.evaluate('station.seconds')==600 and p.evaluate('JSON.stringify(station.sales)')==before
 p.locator('#restore-form button').click();p.locator('#restore-review').wait_for(state='visible')
 p.evaluate("() => mockAdmin('rate 90 100')")
 p.locator('#restore-apply').click();p.locator('#restore-status').filter(has_text='settings changed').wait_for()
 assert p.evaluate('station.seconds')==90
 p.screenshot(path=str(out/'Admin-Settings-Restore.png'),full_page=True)
 p.locator('#restore-file').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{"format":"bad"}'})
 p.locator('#restore-form button').click();p.locator('#restore-status').filter(has_text='Invalid').wait_for()
 assert p.evaluate('station.seconds')==90
 p.locator('nav a[href="#system"]').click();p.locator('#system-confirm').fill('wrong');p.locator('#system-action-form button').click();p.locator('#system-action-status').filter(has_text='router name').wait_for()
 p.locator('#system-confirm').fill('Blaze-Demo');p.locator('#system-action-form button').click();p.locator('#system-action-status').filter(has_text='Simulated restart').wait_for()
 assert p.evaluate('station.systemActions.length')==1
 p.locator('#demo-role').select_option('viewer');p.wait_for_function("() => document.body.dataset.role==='viewer'")
 for op in ['bonus-save 100 100','restore-review e30=','system-action reboot Blaze-Demo']:
  assert p.evaluate("async op=>{try{await mockAdmin(op);return false;}catch{return true;}}",op)
 p.locator('#demo-role').select_option('admin');p.set_viewport_size({'width':390,'height':844})
 for tab in ['rates','backup','system','logs']:
  p.locator('nav a[href="#'+tab+'"]').click();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tab
 assert not errors,errors
 print('PASS bonus snapshots, tier validation/history, preview export/review/restore, stale/invalid restore, restart simulation, roles and mobile layouts')
 b.close()
