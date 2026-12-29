from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,json,base64
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe');p=b.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#designer');p.locator('#studio-name').fill('Weekend');p.locator('#custom_html').fill('<h2 class="promotion">Weekend welcome</h2>');p.locator('#custom_css').fill('.promotion { color: #ff8800; }');p.locator('#studio-save').click();p.locator('#theme-status').filter(has_text='Theme saved').wait_for();assert 'Weekend welcome' not in (p.evaluate('station.theme.custom_html') or '')
 p.locator('#custom_html').fill('Changed draft');p.locator('#studio-load').click();p.wait_for_function("() => document.querySelector('#custom_html').value.includes('Weekend welcome')")
 p.locator('#studio-width').select_option('768');assert p.locator('#theme-preview').evaluate("e=>e.style.width")=='768px'
 with p.expect_download() as d:p.locator('#studio-export').click()
 export=out/'Studio-Test-Export.json';d.value.save_as(export);assert json.loads(export.read_text())['format']=='blaze-portal-v1'
 p.locator('#custom_html').fill('Other draft');p.locator('#studio-import').set_input_files(export);p.wait_for_function("() => document.querySelector('#custom_html').value.includes('Weekend welcome')")
 p.locator('details').filter(has=p.locator('#studio-sound_open_enabled')).locator('summary').click();p.locator('#studio-sound_open_enabled').uncheck()
 image=out/'Studio-Test-Pixel.png';image.write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII='));p.locator('#studio-image_logo').set_input_files(image);p.locator('#theme-status').filter(has_text='Logo added').wait_for()
 p.locator('#theme-form button[type=submit]').click();p.locator('#theme-status').filter(has_text='Published').wait_for();assert p.evaluate('station.theme.sound_open_enabled')=='0';assert p.evaluate('station.theme.image_logo').startswith('data:image/png;base64,')
 p.reload();p.locator('#studio-name').wait_for();p.locator('#studio-themes').select_option('Weekend');p.locator('#studio-load').click();p.locator('#theme-status').filter(has_text='Theme loaded').wait_for()
 p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(out/'Portal-Studio.png'),full_page=True)
 p.set_viewport_size({'width':390,'height':844});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 print('PASS editor, draft versus publication, named themes, persistence, import/export, mute preservation, preview widths and mobile layout')
 b.close()
