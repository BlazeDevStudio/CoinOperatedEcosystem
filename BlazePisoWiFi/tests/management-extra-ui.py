from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#sessions')
 p.locator('#alias-mac').fill('02:00:00:00:00:21');p.locator('#alias-name').fill("Ana's Café")
 p.locator('#alias-form button').click();p.locator('#alias-rows').filter(has_text="Ana's Café").wait_for()
 p.reload();p.locator('#alias-rows').filter(has_text="Ana's Café").wait_for()
 p.locator('nav a[href="#subvendos"]').click()
 p.locator('#controller-name-id').fill('slot1');p.locator('#controller-name-label').fill('Downstairs')
 p.locator('#controller-name-form button').click();p.locator('#controller-name-rows').filter(has_text='Downstairs').wait_for()
 p.locator('nav a[href="#rates"]').click()
 p.locator('#rate-slot').select_option('slot1');p.locator('#slot-seconds').fill('90');p.locator('#slot-cents').fill('200')
 p.locator('#slot-rate-form button').first.click();p.locator('#slot-rate-rows').filter(has_text='Controller override').wait_for()
 p.evaluate("() => guestCommand('collect slot1')")
 p.locator('#slot-seconds').fill('120');p.locator('#slot-rate-form button').first.click()
 p.wait_for_function("() => station.slotRates.slot1[0]===120")
 p.evaluate("() => guestCommand('pulse 5')")
 assert p.evaluate('station.sales.at(-1).seconds')==450
 p.evaluate("() => guestCommand('finish '+coinWindow.id)")
 p.locator('nav a[href="#customer"]').click()
 frame=p.frame_locator('#guest-demo');frame.locator('#lpb-portal [data-target="#multicoinslot"]').click();frame.locator('#lpb-portal [data-target="#zxcv"]').click();frame.locator('#lpb-portal .insert_coin_button[value="zxcv"]').click()
 frame.locator('#rate').filter(has_text='2 minutes').wait_for(state='attached')
 assert 'Downstairs' in frame.locator('#slot').inner_text()
 frame.locator('#done').click()
 p.locator('nav a[href="#reports"]').click()
 p.locator('[data-report-view="issue"]').click()
 p.locator('#plan-name').fill('Weekend');p.locator('#plan-minutes').fill('60');p.locator('#plan-days').fill('7');p.locator('#plan-price').fill('500')
 p.locator('#plan-form button').first.click();p.locator('#plan-select').select_option('Weekend')
 p.locator('#plan-count').fill('3');p.locator('#plan-issue button').click();p.locator('#plan-issued').filter(has_text='3 tickets').wait_for()
 p.wait_for_function("() => document.querySelector('#tokens-rows').rows.length===3")
 p.locator('[data-report-view="ledger"]').click()
 codes=p.evaluate('Object.keys(station.issued)');code=codes[0]
 p.locator('#policy-code').fill(code);p.locator('#policy-revoked').check();p.locator('#policy-price').fill('600')
 deadline=p.evaluate('(c)=>station.voucherPolicies[c].expires',code)
 p.locator('#voucher-policy button').click();p.locator('#tokens-rows').filter(has_text='Revoked').wait_for()
 assert p.evaluate('(c)=>station.voucherPolicies[c].expires',code)==deadline
 assert p.evaluate("(c)=>{try{guestCommand('redeem '+c);return false;}catch{return true;}}",code)
 p.locator('#policy-revoked').uncheck();p.locator('#voucher-policy button').click()
 p.wait_for_function('(c)=>!station.voucherPolicies[c].revoked',arg=code)
 p.evaluate('(c)=>guestCommand("redeem "+c)',code)
 assert p.evaluate("async(c)=>{try{await mockAdmin('voucher-policy-save '+c+' 0 100 1');return false;}catch{return true;}}",code)
 p.locator('#tokens-refresh').click();p.locator('#tokens-rows').filter(has_text='Used').wait_for()
 p.evaluate('() => window.print=()=>{window.printCalled=true}')
 p.locator('#tokens-print').click();assert p.locator('#ticket-sheet section').count()==2
 assert p.evaluate('window.printCalled')
 p.locator('#tokens-filter').select_option('Used');assert p.locator('#tokens-rows tr').count()==1
 p.screenshot(path=str(out/'Admin-Voucher-Management.png'),full_page=True)
 p.locator('nav a[href="#accounts"]').click()
 p.evaluate("() => mockAdmin('accounts add\\nreview123\\ncashier\\ncashier\\nTestOnly123\\nend')")
 p.locator('#role-name').fill('cashier');p.locator('#role-value').select_option('viewer');p.locator('#role-password').fill('review123')
 p.locator('#role-form button').click();p.locator('#role-rows').filter(has_text='viewer').wait_for()
 assert p.locator('#role-password').input_value()==''
 p.screenshot(path=str(out/'Admin-Account-Permissions.png'),full_page=True)
 p.locator('#demo-role').select_option('viewer');p.wait_for_function("() => document.body.dataset.role==='viewer'")
 assert p.locator('nav a[href="#accounts"]').is_hidden()
 assert p.evaluate("async()=>{try{await mockAdmin('rate 90 100');return false;}catch{return true;}}")
 p.locator('nav a[href="#sessions"]').click();assert p.locator('#session-form button').is_disabled()
 p.locator('#demo-role').select_option('operator');p.wait_for_function("() => document.body.dataset.role==='operator'")
 assert p.locator('#session-form button').is_enabled()
 assert p.evaluate("async()=>{try{await mockAdmin('backup-export');return false;}catch{return true;}}")
 awaitable=p.evaluate("() => mockAdmin('voucher-batch 300 2')");assert len(awaitable.splitlines())==2
 p.locator('#demo-role').select_option('admin');p.wait_for_function("() => document.body.dataset.role==='admin'")
 p.set_viewport_size({'width':390,'height':844})
 for tab in ['accounts','sessions','rates','subvendos','reports']:
  p.locator('nav a[href="#'+tab+'"]').click()
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tab
 assert not errors,errors
 print('PASS names, controller prices, ongoing-purchase snapshots, template batches, voucher deadlines/revocation/printing, account roles and mobile layouts')
 b.close()
