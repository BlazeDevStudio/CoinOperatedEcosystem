from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe');p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)));external=[];p.on('request',lambda r:external.append(r.url) if r.url.startswith('http') else None)
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#designer');p.locator('#layout-example').click();assert p.locator('#custom_html').input_value()
 for panel in ['usb','gpio','scheduler','wan','vlans']:
  p.evaluate('(h)=>location.hash=h','#'+panel);p.wait_for_timeout(350)
 p.evaluate("location.hash='#wan'");p.locator('#speed-quick').click();assert 'No network request' in p.locator('#speed-result').inner_text();assert not external,external
 assert not errors,errors
 text=p.locator('body').inner_text();assert not any(c in text for c in ['\ufffd','Ã','Â'])
 p.screenshot(path=str(out/'Admin27-WAN.png'),full_page=True)
 b.close();print('PASS published portal source; hardware/scheduler/VLAN panels; offline speed sends no requests; UTF-8 visible text')
