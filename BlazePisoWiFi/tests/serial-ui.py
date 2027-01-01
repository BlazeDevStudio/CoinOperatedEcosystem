from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1360,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#slots')
 p.locator('#mode option[value=usb]').wait_for(state='attached');p.locator('#mode').select_option('usb')
 p.locator('#map-protocol').select_option('modem');p.locator('#serial-input').select_option('dsr')
 p.locator('#map-confirm').check();p.locator('#map-save').click()
 p.wait_for_function("station.serialMappings?.slot1==='usb /dev/ttyUSB0 modem dsr falling rts 1 keep 40 400'")
 p.reload();p.locator('#mode option[value=usb]').wait_for(state='attached');p.locator('#mode').select_option('usb');p.locator('#serial-load').click()
 p.wait_for_function("document.getElementById('map-protocol').value==='modem'")
 assert p.locator('#serial-group').input_value()=='400'
 p.evaluate("guestCommand('collect slot1')")
 p.locator('#demo-serial-count').fill('21');p.locator('#demo-serial-send').click()
 p.locator('#demo-serial-result').filter(has_text='21 pulses credited').wait_for()
 assert p.evaluate('left(customer())')>=12595
 assert p.evaluate('!coinWindow.done')
 p.evaluate("guestCommand('finish '+coinWindow.id)")
 p.locator('#demo-serial-disconnect').click();p.locator('#map-confirm').check();p.locator('#serial-reset').click()
 p.wait_for_function('!station.serialFaults.slot1')
 p.locator('#map-protocol').select_option('packet');p.locator('#map-speed').select_option('115200');p.locator('#map-save').click()
 p.wait_for_function("station.serialMappings.slot1==='usb /dev/ttyUSB0 115200'")
 p.locator('#map-protocol').select_option('modem');p.locator('#map-save').click();p.locator('#map-serial').scroll_into_view_if_needed()
 p.screenshot(path=str(out/'Admin-Serial-Control.png'))
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors;b.close()
print('SERIAL_PREVIEW_MAPPING_PERSISTENCE_CONTINUOUS_PURCHASE_AND_FAULT_PASSED')
