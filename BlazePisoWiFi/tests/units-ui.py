from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys

out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#rates')
 p.wait_for_function("document.getElementById('seconds').value==='10'")
 p.evaluate("window.unitCommands=[];const original=mockAdmin;mockAdmin=async function(body){if(/^(rate |slot-rate-save |bandwidth |session-policy-save )/.test(body))unitCommands.push(body);return original(body)};void 0")
 p.locator('#seconds-unit').select_option('minutes');p.locator('#seconds').fill('2');p.locator('#cents').fill('1')
 p.locator('[data-form="rate seconds cents"]').click();p.wait_for_function('station.seconds===120&&station.cents===100')
 assert '10 minutes' in p.locator('#rate-example').inner_text()
 p.locator('#cents').fill('1.01');p.locator('[data-form="rate seconds cents"]').click();p.wait_for_function('station.cents===101')
 # Reject fractional centavos and fractional seconds; never silently round money/time.
 for field,value in [('cents','0.001'),('seconds','0.333')]:
  p.locator('#'+field).fill(value);before=p.evaluate('unitCommands.length');p.locator('[data-form="rate seconds cents"]').click();assert p.evaluate('unitCommands.length')==before
  p.locator('#'+field).fill('1.01' if field=='cents' else '2')
 p.locator('#rate-slot').select_option('slot1');p.locator('#slot-seconds-unit').select_option('hours');p.locator('#slot-seconds').fill('0.25');p.locator('#slot-cents').fill('0.50');p.locator('#slot-rate-form button:not([type=button])').click()
 p.wait_for_function('station.slotRates?.slot1?.[0]===900&&station.slotRates.slot1[1]===50')
 # A non-round legacy value survives display, unit switching and a save.
 p.evaluate("BlazeUnits.set('seconds',91)");assert p.evaluate("BlazeUnits.read('seconds')")== '91'
 p.locator('#seconds-unit').select_option('hours');p.locator('[data-form="rate seconds cents"]').click();p.wait_for_function('station.seconds===91')
 p.locator('nav a[href="#network"]').click();p.locator('#totalrate').fill('10');p.locator('#clientrate').fill('2');p.locator('[data-form^="bandwidth "]').click();p.wait_for_function('station.band[0]===1220&&station.band[1]===244')
 for invalid in ['0.001','1e3','-1','NaN']:
  p.locator('#totalrate').fill(invalid);before=p.evaluate('unitCommands.length');p.locator('[data-form^="bandwidth "]').click();assert p.evaluate('unitCommands.length')==before
 p.locator('#totalrate').fill('0');p.locator('#clientrate').fill('0');p.locator('[data-form^="bandwidth "]').click();p.wait_for_function('station.band.every(n=>n===0)')
 p.locator('nav a[href="#sessions"]').click();p.locator('#customer-policy-owner').select_option('02:00:00:00:00:21')
 p.locator('#customer-policy-up').fill('2');p.locator('#customer-policy-down').fill('10');p.locator('#customer-policy-form button').click();p.wait_for_function('customerPolicy(demoMac).up===244&&customerPolicy(demoMac).down===1220')
 commands=p.evaluate('unitCommands');(out/'Units-Commands.json').write_text(json.dumps(commands),encoding='utf-8')
 p.reload();p.locator('#customer-policy-owner').wait_for();assert p.evaluate('customerPolicy(demoMac).up')==244
 p.locator('nav a[href="#rates"]').click();p.wait_for_function("document.getElementById('seconds-unit').value==='hours'");assert p.evaluate("BlazeUnits.read('seconds')")=='91'
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 # The compact edition uses the same converters and original wire protocol.
 u=b.new_page();u.goto((out/'BlazePisoWiFi-UltraLight-Preview.html').as_uri()+'#rates');u.locator('#seconds-unit').select_option('minutes');u.locator('#seconds').fill('2');u.locator('#cents').fill('1');u.locator('#rate-form button').click();u.wait_for_function('station.seconds===120&&station.cents===100')
 b.close();print('PASS unit conversions, exact money/time, legacy value preservation, speed floor/refusals, persistence, compact edition and mobile layout')
