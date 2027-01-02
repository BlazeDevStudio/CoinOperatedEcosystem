from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe');p=b.new_page(accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#backup');p.locator('#migration-export').wait_for()
 expected=p.evaluate('({sales:station.sales.length,cents:station.sales.reduce((n,s)=>n+s.cents,0),seconds:station.sessions.reduce((n,s)=>n+left(s),0)})')
 with p.expect_download() as d:p.locator('#migration-export').click()
 backup=out/'Migration-Preview-Test.json';d.value.save_as(backup)
 # Refuse occupied destination before resetting the demonstration only.
 p.locator('#migration-file').set_input_files(backup);p.locator('#migration-result').filter(has_text='Destination has').wait_for()
 p.locator('#migration-demo-empty').click();p.locator('#migration-file').set_input_files([]);p.locator('#migration-file').set_input_files(backup);p.locator('#migration-result').filter(has_text='Review prepared').wait_for();assert p.locator('#migration-apply').is_disabled()
 p.locator('#migration-source-off').check();p.locator('#migration-apply').click();p.locator('#migration-result').filter(has_text='completed').wait_for()
 actual=p.evaluate('({sales:station.sales.length,cents:station.sales.reduce((n,s)=>n+s.cents,0),seconds:station.sessions.reduce((n,s)=>n+left(s),0)})');assert actual==expected,(actual,expected)
 assert p.evaluate('station.sessions.every(s=>s.end===0)')
 p.reload();p.locator('#migration-status').click();p.locator('#migration-result').filter(has_text='completed').wait_for()
 assert not errors,errors
 b.close();print('PASS financial migration export/review/refusal/confirmation/apply; totals and paused balances preserved; reload persistence')
