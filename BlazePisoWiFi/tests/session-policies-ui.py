from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#sessions')
 p.locator('#customer-policy-owner').select_option('02:00:00:00:00:21')
 p.locator('#customer-policy-up-unit').select_option('KiBs');p.locator('#customer-policy-down-unit').select_option('KiBs')
 p.locator('#customer-policy-quota').fill('2');p.locator('#customer-policy-up').fill('128');p.locator('#customer-policy-down').fill('256')
 p.locator('#customer-policy-form button').click();p.locator('#customer-policy-status').filter(has_text='saved').wait_for()
 p.evaluate("mockAdmin('session-manage add '+demoMac+' 600')")
 r=p.evaluate('simulateTraffic(demoMac,1048576,1048576,1)');assert r=={'passed':393216,'blocked':1703936},r
 p.locator('#customer-policy-refresh').click();p.wait_for_function("() => document.querySelector('#customer-policy-rows').textContent.includes('0.38')")
 p.reload();p.locator('#customer-policy-owner').wait_for();assert p.evaluate('customerPolicy(demoMac).used')==393216
 p.locator('#customer-policy-owner').select_option('02:00:00:00:00:21');p.locator('#customer-policy-up').fill('0');p.locator('#customer-policy-down').fill('0');p.locator('#customer-policy-form button').click()
 p.wait_for_function('() => customerPolicy(demoMac).up===0')
 r=p.evaluate('simulateTraffic(demoMac,1048576,1048576,1)');assert r['passed']==2097152-393216
 assert p.evaluate("() => {try{guestCommand('collect slot1');return false;}catch(e){return e.message.includes('Data allowance');}}")
 p.locator('#customer-policy-reset').click();p.wait_for_function('() => customerPolicy(demoMac).used===0')
 deadline=p.evaluate("() => {const d=new Date(Date.now()+86400000);return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}")
 p.locator('#customer-policy-deadline').fill(deadline);p.locator('#customer-policy-form button').click();p.wait_for_function('() => customerPolicy(demoMac).deadline>0')
 p.evaluate("() => {guestCommand('pause');station.customerPolicies[demoMac].deadline=Math.floor(Date.now()/1000)-1;remember();}")
 assert p.evaluate("() => {try{guestCommand('resume');return false;}catch(e){return e.message.includes('validity');}}")
 p.locator('#customer-policy-refresh').click();p.screenshot(path=str(out/'Admin-Customer-Limits.png'),full_page=True)
 p.locator('nav a[href="#logs"]').click();p.wait_for_function("() => document.querySelector('#customer-policy-log').rows.length===4")
 p.locator('#demo-role').select_option('viewer');p.wait_for_function("() => document.body.dataset.role==='viewer'")
 assert p.evaluate("async()=>{try{await mockAdmin('session-policy-reset '+demoMac);return false;}catch{return true;}}")
 p.locator('nav a[href="#sessions"]').click();assert p.locator('#customer-policy-reset').is_disabled()
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 print('PASS preview validity while paused, combined quotas, directional speed caps, reset audit, reload persistence, roles and mobile layout')
 b.close()
