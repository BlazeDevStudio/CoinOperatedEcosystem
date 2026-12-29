from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#appearance')
 p.locator('#admin-palette').select_option('tanzanite');p.locator('#appearance-form button').first.click();p.reload()
 p.wait_for_function("document.querySelector('#admin-primary').value==='#6656b5'")
 p.locator('#admin-palette').select_option('zircon');p.locator('#appearance-form button').first.click()
 p.locator('nav a[href="#sessions"]').click();p.locator('#session-owner').select_option('02:00:00:00:00:32')
 old=p.evaluate('station.sales.length');p.locator('#session-minutes').fill('15');p.locator('#session-form button').click();p.locator('#session-status').filter(has_text='Saved').wait_for()
 assert p.evaluate('station.sales.length')==old
 p.locator('#session-action').select_option('pause');p.locator('#session-form button').click();p.wait_for_function("station.sessions.find(s=>s.mac.endsWith('32')).held>0")
 p.locator('#session-action').select_option('resume');p.locator('#session-form button').click();p.wait_for_function("station.sessions.find(s=>s.mac.endsWith('32')).held===0")
 p.locator('nav a[href="#rates"]').click();p.locator('#coin-idle').fill('90');p.locator('#coin-policy-form button').click()
 p.locator('nav a[href="#reports"]').click();p.locator('[data-report-view="issue"]').click();p.locator('#batch-count').fill('3');p.locator('#batch-form button').first.click();p.locator('#batch-status').filter(has_text='3 one-use').wait_for()
 assert len(p.locator('#batch-codes').input_value().splitlines())==3
 with p.expect_download() as download:p.locator('#batch-export').click()
 download.value.save_as(out/'Test-Voucher-Export.csv')
 p.locator('[data-report-view="sales"]').click()
 p.locator('#range-from').fill('2020-01-01');p.locator('#range-to').fill('2099-12-31');p.locator('#range-slot').select_option('slot1');p.locator('#range-form button').first.click();p.locator('#range-total').filter(has_text='3 receipts').wait_for()
 p.screenshot(path=str(out/'Admin-Income-and-Vouchers.png'),full_page=True)
 p.locator('nav a[href="#lamp"]').click();p.locator('#lamp-id').select_option('slot1');p.locator('#lamp-on').fill('23:00');p.locator('#lamp-off').fill('05:00');p.locator('#lamp-enabled').check();p.locator('#lamp-form button').first.click();p.locator('#lamp-status').filter(has_text='Saved').wait_for()
 p.locator('nav a[href="#designer"]').click();p.locator('#theme-form fieldset').wait_for();p.wait_for_function("!document.querySelector('#theme-form fieldset').disabled")
 p.locator('details').filter(has=p.locator('#splash-enabled')).locator('summary').click()
 p.locator('#splash-enabled').check();p.locator('#splash-html').fill('<h2>Welcome to Blaze</h2><p>Your local Wi-Fi station</p>');p.locator('#splash-preview').click()
 frame=p.frame_locator('#theme-preview');frame.get_by_role('heading',name='Welcome to Blaze').wait_for();frame.get_by_role('button',name='Continue to Wi-Fi').click()
 p.locator('details').filter(has=p.locator('#sound-loop-open')).locator('summary').click();p.locator('#sound-loop-open').check();p.locator('#theme-form button[type=submit]').click();p.locator('#theme-status').filter(has_text='Published').wait_for()
 p.locator('nav a[href="#logs"]').click();assert '900' in p.locator('#adjustment-log').inner_text()
 p.locator('nav a[href="#appearance"]').click();p.locator('#appearance').wait_for(state='visible');p.screenshot(path=str(out/'Admin-Appearance.png'),full_page=True)
 p.locator('nav a[href="#overview"]').click();p.locator('#sales-chart button').first.wait_for();assert p.locator('#sales-chart button').count()==7;p.screenshot(path=str(out/'Admin-Overview.png'),full_page=True)
 p.set_viewport_size({'width':390,'height':844})
 for tab in ['appearance','reports','sessions','lamp','rates']:
  p.locator('nav a[href="#'+tab+'"]').click();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tab
 assert not errors,errors
 print('PASS persisted palettes, session add/pause/resume, idle settings, voucher batch CSV, filtered income, lamp schedule, splash preview, loop setting, logs and mobile layouts')
 b.close()
