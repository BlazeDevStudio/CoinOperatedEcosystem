"""Offline UI regression; uses simulated Wi-Fi and save responses."""
from pathlib import Path
import json,urllib.parse,sys
from playwright.sync_api import sync_playwright
base=Path(sys.argv[1]).resolve()
pagehtml=(Path(__file__).resolve().parents[1]/'controller/RemoteCS/SetupPage.h').read_text(encoding='utf-8').split('R"SETUP(',1)[1].split(')SETUP";',1)[0]
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1280,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 posts=[]
 def route(r):
  if r.request.url.endswith("/setup"):
   posts.append(urllib.parse.parse_qs(r.request.post_data));r.fulfill(status=409 if len(posts)==1 else 200,content_type="text/plain",body="Storage requires attention" if len(posts)==1 else "Settings saved");return
  if '/scan' in r.request.url:
   if 'start' in r.request.url:r.fulfill(status=202,body='[]');return
   r.fulfill(content_type='application/json',body=json.dumps([{'ssid':'Blaze Test','bssid':'02:00:00:00:00:01','channel':1,'rssi':-41,'open':True},{'ssid':'Blaze Test','bssid':'02:00:00:00:00:02','channel':6,'rssi':-67,'open':False}]))
  else:r.fulfill(content_type='text/html',body=pagehtml)
 p.route('http://setup.test/**',route);p.goto('http://setup.test/')
 p.locator('.net').nth(1).wait_for();assert p.locator('.net').count()==2
 p.locator('.net').nth(1).click();assert p.locator('#bssid').input_value()=='02:00:00:00:00:02';assert p.locator('#password').is_enabled()
 p.locator('.net').nth(0).click();assert p.locator('#password').is_disabled()
 p.get_by_role('button',name='Scan again').click();p.locator('#status').filter(has_text='2 access points').wait_for()
 assert p.locator('.net[aria-pressed=true]').count()==1
 p.screenshot(path=str(base/'Setup-Scan-Simulated.png'),full_page=True)
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.get_by_role('button',name='Save and restart').click();p.locator('#save-status').filter(has_text='Storage requires attention').wait_for()
 assert p.locator('#ssid').input_value()=='Blaze Test'
 p.get_by_role('button',name='Save and restart').click();p.get_by_role('heading',name='Settings saved').wait_for()
 assert posts[0]['bssid']==['02:00:00:00:00:01'] and posts[1]['ssid']==['Blaze Test']
 assert 'password' not in posts[1]
 print('PASS save posts selected MAC, retains form on storage failure and confirms successful save',flush=True)
 print('PASS auto scan, rescan, duplicate SSID selection by MAC, open/password state, mobile layout (simulated Wi-Fi)',flush=True)
 p.goto((base/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#subvendos')
 p.locator('#remote-field-0').wait_for();p.locator('#remote-id option').first.wait_for(state='attached')
 p.locator('#remote-id').select_option('slot1');p.locator('#remote-load').click()
 assert p.locator('#remote-field-0 option:checked').inner_text()=='D6 · GPIO12'
 assert p.locator('#remote-field-8').input_value()=='39'
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.set_viewport_size({'width':1440,'height':1050});p.screenshot(path=str(base/'Admin-Subvendos-Preview.png'),full_page=True)
 p.locator('nav a[href="#system"]').click();p.locator('#system-name').fill('ReviewStation');p.get_by_role('button',name='Save system settings').click();p.locator('#system-status').filter(has_text='Saved').wait_for()
 p.reload();p.wait_for_function("document.querySelector('#system-name').value==='ReviewStation'")
 assert not errors,errors
 print('PASS offline admin navigation, readable pin labels, responsive controller form and system settings persistence',flush=True)
 b.close()
