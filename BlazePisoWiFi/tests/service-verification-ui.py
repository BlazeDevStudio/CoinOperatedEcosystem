from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#system')
 p.locator('#verify-services').click()
 p.locator('#verify-services-result').filter(has_text='checks passed').wait_for()
 p.evaluate('station.demoServiceFailure=true')
 p.locator('#verify-services').click()
 p.locator('#verify-services-result').filter(has_text='unavailable').wait_for()
 assert not errors,errors
 p.screenshot(path=str(out/'Admin-Service-Verification.png'),full_page=True)
 b.close()
 print('PASS service verification success/failure preview')
