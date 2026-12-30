from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 for edition,file in [('Full','BlazePisoWiFi-Interactive-Admin.html'),('UltraLight','BlazePisoWiFi-UltraLight-Preview.html')]:
  p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto((out/file).as_uri()+'#rates')
  p.locator('#coin-terms-scope option[value="slot1"]').wait_for(state='attached')
  p.locator('#coin-terms-validity').fill('1');p.locator('#coin-terms-quota').fill('2')
  p.locator('#coin-terms-form button').first.click()
  p.wait_for_function('() => coinTerms("slot1")[0]===3600')
  p.evaluate("guestCommand('collect slot1')")
  p.locator('#coin-terms-validity').fill('2');p.locator('#coin-terms-quota').fill('3')
  p.locator('#coin-terms-form button').first.click()
  p.wait_for_function('() => coinTerms("slot1")[0]===7200')
  p.evaluate("guestCommand('pulse 5')")
  first=p.evaluate('({...customerPolicy(demoMac)})')
  assert first['quota']==10*1048576
  assert p.evaluate('coinWindow.terms')==[3600,2*1048576]
  p.evaluate("guestCommand('pulse 5');guestCommand('pulse 10')")
  assert p.evaluate('customerPolicy(demoMac).quota')==40*1048576
  assert p.evaluate('customerPolicy(demoMac).deadline')==first['deadline']
  p.evaluate("guestCommand('finish '+coinWindow.id)")
  p.reload();assert p.evaluate('customerPolicy(demoMac).quota')==40*1048576
  if edition=='Full':
   p.locator('nav a[href="#reports"]').click()
   p.get_by_role('button',name='Create vouchers',exact=True).click()
   p.locator('#plan-name').fill('Day');p.locator('#plan-minutes').fill('60')
   p.locator('#plan-validity').fill('24');p.locator('#plan-quota').fill('8')
   p.locator('#plan-form button').first.click()
   p.wait_for_function('() => station.plans?.Day?.[3]===86400')
   p.locator('#plan-count').fill('1');p.locator('#plan-issue button').click()
   p.wait_for_function('() => Object.keys(station.voucherTerms||{}).length===1')
   code=p.evaluate('Object.keys(station.voucherTerms)[0]')
   p.locator('#plan-validity').fill('48');p.locator('#plan-quota').fill('16')
   p.locator('#plan-form button').first.click();p.wait_for_function('() => station.plans.Day[3]===172800')
   assert p.evaluate('(code) => station.voucherTerms[code]',code)==[86400,8*1048576]
   p.evaluate("() => {const c=customerPolicy(demoMac);c.used=c.quota;c.deadline=Math.floor(Date.now()/1000)-1;}")
   p.evaluate('(code) => guestCommand("redeem "+code)',code)
   assert p.evaluate('customerPolicy(demoMac).quota-customerPolicy(demoMac).used')==8*1048576
   assert p.evaluate('(code)=>{try{guestCommand("redeem "+code);return false;}catch{return true;}}',code)
   p.screenshot(path=str(out/'Admin-Voucher-Terms.png'),full_page=True)
  else:
   p.locator('nav a[href="#sessions"]').click()
   p.locator('#session-mac').fill('02:00:00:00:00:21');p.locator('#session-seconds').fill('900')
   before=p.evaluate('left(customer())');p.locator('#session-form button').click()
   p.wait_for_function('(before)=>left(customer())>before+890',arg=before)
   p.locator('nav a[href="#subvendos"]').click();p.locator('#remote-id option').wait_for(state='attached')
   p.screenshot(path=str(out/'UltraLight-Controller.png'),full_page=True)
   p.locator('nav a[href="#accounts"]').click();p.wait_for_function("()=>!document.querySelector('#account-fields').disabled")
  p.locator('nav a[href="#rates"]').click();p.screenshot(path=str(out/(edition+'-Coin-Terms.png')),full_page=True)
  p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if edition=='Full':
   p.locator('#demo-role').select_option('viewer');p.wait_for_function("()=>document.body.dataset.role==='viewer'")
   p.wait_for_function("()=>document.querySelector('#coin-terms-validity').disabled")
  assert not errors,errors
  print('PASS',edition,'interactive coin terms, continuous purchases, immutable grants, reload, navigation and mobile layout')
  p.close()
 b.close()
