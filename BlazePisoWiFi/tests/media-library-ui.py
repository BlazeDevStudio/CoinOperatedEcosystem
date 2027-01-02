from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,base64
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe');p=b.new_page(viewport={'width':1400,'height':1000},accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#designer')
 p.locator('#media-name').fill('shop-logo')
 raw=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=')
 p.locator('#media-upload').set_input_files({'name':'pixel.png','mimeType':'image/png','buffer':raw})
 p.locator('#media-status').filter(has_text='Media saved').wait_for()
 p.locator('#media-target').select_option('image_logo');p.locator('#media-apply').click();p.locator('#media-status').filter(has_text='Applied to draft').wait_for()
 p.locator('#theme-form button[type=submit]').click();p.locator('#theme-status').filter(has_text='Published').wait_for()
 published=p.evaluate('station.theme.image_logo');assert published.startswith('data:image/png')
 p.reload();p.locator('#media-items option[value="shop-logo"]').wait_for(state='attached')
 with p.expect_download() as d:p.locator('#media-export').click()
 d.value.save_as(str(out/'Media-Test-Export.png'));assert (out/'Media-Test-Export.png').read_bytes()==raw
 p.locator('#media-delete').click();p.wait_for_function("!station.mediaLibrary['shop-logo']")
 assert p.evaluate('station.theme.image_logo')==published
 p.locator('nav a[href="#vlans"]').click();p.locator('#vlan-parent option[value="br-uplink"]').wait_for(state='attached');p.locator('#vlan-parent').select_option('br-uplink');p.locator('#vlan-id').fill('20');p.locator('#vlan-role').select_option('guest');p.locator('#vlan-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.wait_for_function("station.network.vlans.some(v=>v.vlan==='20')&&!station.networkPending")
 p.locator('#vlan-rows tr').filter(has_text='20').locator('button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click();p.wait_for_function('station.network.vlans.length===0&&!station.networkPending')
 p.locator('#vlan-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click();p.wait_for_function("station.network.vlans.some(v=>v.vlan==='20')&&!station.networkPending")
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 b.close();print('PASS media upload/publish/persistence/export/delete; shared-bridge VLAN20 add/delete/re-add')
