"""Exercise packaged customer code against a deterministic local API fixture."""
import io,json,sys,tarfile,zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]).resolve()
with zipfile.ZipFile(out/'BlazePisoWiFi-Full.zip') as z,tarfile.open(fileobj=io.BytesIO(z.read('overlay.tar.gz'))) as t:
 files={m.name.removeprefix('payload/customer/'):t.extractfile(m).read() for m in t if m.isfile() and m.name.startswith('payload/customer/')}
 theme=json.loads(t.extractfile('payload/default-theme.json').read())
s={'open':False,'pulses':0,'left':60,'collects':0,'finishes':0};token='a'*32;calls=[]
def api(action):
 calls.append(action)
 if action=='session-policy':return ''
 if action=='identity':return '192.0.2.21|02:00:00:00:00:21'
 if action=='status':return str(s['pulses']*600)+'|0\n600|100\nslot1'
 if action=='offers':return 'slot1|Main coin slot|600|100'
 if action=='collect slot1':s.update(open=True,collects=s['collects']+1);return token
 if action=='collection-progress '+token:return '|'.join(map(str,[s['left'],s['pulses'],s['pulses']*100,s['pulses']*600,'open' if s['open'] else 'closed']))
 if action=='finish '+token:s.update(open=False,finishes=s['finishes']+1);return 'Done'
 raise AssertionError(action)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':430,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  from urllib.parse import urlparse
  u=urlparse(r.request.url)
  if u.netloc!='blaze.test':r.abort();return
  path=u.path.lstrip('/') or 'index.html'
  if path=='cgi-bin/api':r.fulfill(content_type='text/plain',body=api(r.request.post_data));return
  if path=='cgi-bin/theme':r.fulfill(content_type='application/json',body=json.dumps(theme));return
  if path not in files:r.fulfill(status=404,body='');return
  kind='application/javascript' if path.endswith('.js') else 'text/css' if path.endswith('.css') else 'image/gif' if path.endswith('.gif') else 'text/html'
  r.fulfill(content_type=kind,body=files[path])
 p.route('**/*',route);p.goto('http://blaze.test/');p.wait_for_function("() => document.querySelector('#slot').options.length===1")
 p.locator('#lpb-portal .insert_coin_button').first.click();p.wait_for_function("() => sessionStorage.getItem('blaze-purchase')!==null")
 for count in [1,5,5,10]:
  s['left']=1;p.evaluate('() => refresh()');s['pulses']+=count;s['left']=60;p.evaluate('() => refresh()')
  assert s['open'] and s['finishes']==0
  assert '60s idle timeout' in p.locator('#message').text_content(),(p.locator('#message').text_content(),calls[-6:],errors)
 assert s['collects']==1 and s['pulses']==21
 # Simulate captive-browser dismissal after internet is first authorized.
 p.evaluate("dispatchEvent(new PageTransitionEvent('pagehide',{persisted:false}))")
 assert s['finishes']==0
 p.reload();p.wait_for_function("() => document.querySelector('#message').textContent.includes('21.00')")
 p.locator('#lpb-portal .insert_coin_button').first.click();assert s['collects']==1
 p.locator('#done').click();p.wait_for_function("() => sessionStorage.getItem('blaze-purchase')===null")
 assert s['finishes']==1 and s['pulses']==21
 assert not errors,errors
 print('PASS packaged portal: 1+5+5+10 in one purchase, idle refresh, no implicit Done on pagehide, reload recovery and one explicit Done')
 b.close()
