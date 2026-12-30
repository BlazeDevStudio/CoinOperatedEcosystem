"""Run every supplied LPB HTML/CSS pair against packaged guest code and preview."""
import io,json,sys,tarfile,zipfile
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]).resolve();archive=Path(sys.argv[2])
with zipfile.ZipFile(out/'BlazePisoWiFi-Full.zip') as z,tarfile.open(fileobj=io.BytesIO(z.read('overlay.tar.gz'))) as t:
 files={m.name.removeprefix('payload/customer/'):t.extractfile(m).read() for m in t if m.isfile() and m.name.startswith('payload/customer/')}
 factory=json.loads(t.extractfile('payload/default-theme.json').read())
themes=[]
with zipfile.ZipFile(archive) as z:
 for folder in sorted({n.rsplit('/',1)[0] for n in z.namelist() if 'HTML' in n}):
  names=[n for n in z.namelist() if n.rsplit('/',1)[0]==folder]
  html=next(n for n in names if 'HTML' in n);css=next(n for n in names if 'CSS' in n)
  themes.append((folder.split('/')[-1],dict(factory,custom_html=z.read(html).decode('utf-8-sig'),custom_css=z.read(css).decode('utf-8-sig'))))
state={'remaining':600,'paused':False,'pulses':0,'opens':0,'finishes':0,'active':False};token='a'*32;theme=factory;calls=[]
def api(action):
 calls.append(action)
 if action=='session-policy':return ''
 if action=='identity':return '192.0.2.21|02:00:00:00:00:21'
 if action=='status':return f"{state['remaining']}|{int(state['paused'])}\n600|100\nslot1\nslot2"
 if action=='offers':return 'slot1|Lobby|600|100\nslot2|Garden|300|100'
 if action.startswith('collect '):state.update(active=True,opens=state['opens']+1);return token
 if action=='collection-progress '+token:return f"60|{state['pulses']}|{state['pulses']*100}|{state['pulses']*600}|"+('open' if state['active'] else 'closed')
 if action=='finish '+token:state.update(active=False,finishes=state['finishes']+1);return 'Done'
 if action in ('pause','resume'):state['paused']=action=='pause';return action.title()
 if action.startswith('redeem '):state['remaining']+=3600;return 'Credited'
 if action=='promotions':return ''
 raise AssertionError(action)
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe');p=b.new_page(viewport={'width':430,'height':900});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 def route(r):
  u=urlparse(r.request.url)
  if u.netloc!='blaze.test':r.abort();return
  path=u.path.lstrip('/') or 'index.html'
  if path=='cgi-bin/api':r.fulfill(content_type='text/plain',body=api(r.request.post_data));return
  if path=='cgi-bin/theme':r.fulfill(content_type='application/json',body=json.dumps(theme));return
  kind='application/javascript' if path.endswith('.js') else 'text/css' if path.endswith('.css') else 'image/gif' if path.endswith('.gif') else 'text/html'
  r.fulfill(status=200 if path in files else 404,content_type=kind,body=files.get(path,b''))
 p.route('**/*',route)
 for name,theme in themes:
  p.goto('http://blaze.test/');p.wait_for_function("() => document.querySelector('#lpb-portal')?.shadowRoot.querySelector('#rtime')?.textContent.includes(':')")
  p.wait_for_function("() => document.querySelector('#slot').options.length===2")
  issues=p.evaluate('lpb.issues');assert not [i for i in issues if i.startswith(('Unknown','Unsupported template','Unsupported expression','Unclosed'))],(name,issues)
  assert not p.locator('#lpb-portal').inner_text().count('{%'),name
  p.locator('#lpb-portal [data-target="#popup"]').click();assert p.locator('#lpb-portal #popup').is_visible()
  assert '10 minutes' in p.locator('#lpb-portal #popup').inner_text()
  p.locator('#lpb-portal #popup [data-dismiss]').click()
  p.locator('#lpb-portal [data-target="#multicoinslot"]').click()
  p.locator('#lpb-portal [data-target="#blaze-slot-0"]').click()
  p.locator('#lpb-portal .insert_coin_button[value="slot2"]').click();p.wait_for_function("() => sessionStorage.getItem('blaze-purchase')!==null")
  assert calls.count('collect slot2')>0
  previous=state['opens']
  for pulses in [1,5,5,10]:state['pulses']+=pulses;p.evaluate('refresh()');assert state['opens']==previous and state['active']
  p.locator('#done').click();p.wait_for_function("() => sessionStorage.getItem('blaze-purchase')===null")
  pause=p.locator('#lpb-portal #pfunc')
  if pause.count():
   pause.click();p.wait_for_function('() => paused');assert pause.text_content()=='Resume Time';pause.click();p.wait_for_function('() => !paused')
  voucher=p.locator('#lpb-portal #vcode')
  if voucher.count():voucher.fill('b'*32);p.locator('#lpb-portal #sub-voucher').click();p.wait_for_function("() => document.querySelector('#session-msg').textContent==='Credited'")
  assert not errors,(name,errors)
  print('PASS',name,'markup, rates, slot selection, continuous purchase, Done, available pause/voucher controls')
  if name=='15.3 BLUE':p.screenshot(path=str(out/'LPB-Blue-Customer.png'),full_page=True)
 # Untrusted scripts and event handlers cannot execute; template failures are visible.
 p.evaluate("applyDesign({...currentTheme,custom_html:'<div id=\"rtime\">{{getUserremainingTime}}</div><img src=x onerror=\"window.injection=1\"><script>window.injection=2<'+ '/script>'})")
 assert not p.evaluate('Boolean(window.injection)')
 p.evaluate("applyDesign({...currentTheme,custom_html:'{% if insertcoin %}broken'})")
 assert 'Unclosed' in p.locator('#lpb-portal p').inner_text()
 # Same raw file import and renderer in the standalone editor.
 q=b.new_page(viewport={'width':1440,'height':1000});q.on('pageerror',lambda e:errors.append(str(e)))
 q.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#designer');q.locator('#studio-lpb-html').wait_for()
 name,theme=next(x for x in themes if x[0]=='15.3 PINK')
 for kind in ['html','css']:q.locator('#studio-lpb-'+kind).set_input_files({'name':'Pink.'+kind,'mimeType':'text/plain','buffer':theme['custom_'+kind].encode()})
 q.locator('#studio-compatibility').filter(has_text='LPB adapter active').wait_for()
 q.locator('#theme-form button[type=submit]').click();q.locator('#theme-status').filter(has_text='Published').wait_for();assert q.evaluate('station.theme.custom_html')==theme['custom_html'].replace('\r\n','\n')
 q.screenshot(path=str(out/'LPB-Theme-Designer.png'),full_page=True)
 q.locator('nav a[href="#customer"]').click();guest=q.frame_locator('#guest-demo');guest.locator('#lpb-portal [data-target="#multicoinslot"]').wait_for()
 assert not errors,errors
 print('PASS raw editor import/publication, offline guest, no legacy script execution and visible template errors')
 b.close()
