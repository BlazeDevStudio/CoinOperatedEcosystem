from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#vlans')
 p.locator('#vlan-parent').select_option('br-lan');p.locator('#vlan-port-list input[value=lan1]').check();p.locator('#vlan-role').select_option('ap');p.locator('#vlan-form button').click()
 p.locator('#net-summary').filter(has_text='VLAN 200').wait_for();assert p.evaluate('station.network.vlans.length')==0
 p.locator('#net-apply').click();p.locator('#net-confirm').click();p.wait_for_function("station.network.vlans.length===1&&!station.networkPending")
 p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(out/'Admin-VLANs.png'),full_page=True)
 p.locator('nav a[href="#wifi"]').click();p.locator('#wifi-id').fill('bpw_test');p.locator('#wifi-ssid').fill('Blaze VLAN 200 Test');p.locator('#wifi-network').select_option('bpn200');p.locator('#wifi-password').fill('preview-pass-12');p.locator('#wifi-form button[type=submit]').click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.wait_for_function("station.network.wifi.some(w=>w.network==='bpn200')&&!station.networkPending")
 assert 'preview-pass-12' not in p.evaluate('JSON.stringify(station)')
 p.reload();p.locator('#wifi-rows').filter(has_text='Blaze VLAN 200 Test').wait_for();p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(out/'Admin-WiFi.png'),full_page=True)
 p.locator('#radio-channel').select_option('6');p.locator('#radio-power').fill('17');p.locator('#radio-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click();p.wait_for_function("station.network.radios[0].channel==='6'&&!station.networkPending")
 p.locator('#wifi-profile').select_option('bpw_test');p.locator('#wifi-ssid').fill('Blaze VLAN 200 Updated');p.locator('#wifi-form button[type=submit]').click();p.locator('#net-apply').click();p.locator('#net-confirm').click();p.wait_for_function("station.network.wifi.some(w=>w.ssid==='Blaze VLAN 200 Updated')&&!station.networkPending")
 p.locator('nav a[href="#wan"]').click();p.locator('#wan-proto').select_option('static');p.locator('#wan-ipaddr').fill('192.168.68.60');p.locator('#wan-netmask').fill('255.255.255.0');p.locator('#wan-gateway').fill('192.168.68.1');p.locator('#wan-dns').fill('1.1.1.1');p.locator('#wan-form button').click();p.locator('#net-apply').click();p.locator('#net-rollback').click();p.wait_for_function("station.network.interfaces[0].proto==='dhcp'&&!station.networkPending")
 p.locator('#wan-proto').select_option('pppoe');p.locator('#wan-username').fill('demo-user');p.locator('#wan-password').fill('demo-secret-12');p.locator('#wan-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click();p.wait_for_function("station.network.interfaces[0].proto==='pppoe'&&!station.networkPending")
 assert 'demo-secret-12' not in p.evaluate('JSON.stringify(station)')
 p.evaluate('window.scrollTo(0,0)');p.screenshot(path=str(out/'Admin-WAN.png'),full_page=True)
 # Pending timeout survives preview reload and restores the prior configuration.
 p.locator('#wan-proto').select_option('dhcp');p.locator('#wan-form button').click();p.locator('#net-apply').click();p.evaluate('station.networkPending.expires=1;remember()');p.reload();p.wait_for_function("station.network.interfaces[0].proto==='pppoe'&&!station.networkPending")
 p.locator('nav a[href="#vlans"]').click();p.locator('#vlan-rows button').click();p.locator('#vlan-status').filter(has_text='Remove or rebind').wait_for()
 p.set_viewport_size({'width':390,'height':844})
 for tab in ['wan','wifi','vlans']:
  p.locator('nav a[href="#'+tab+'"]').click();assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),tab
 assert not errors,errors
 print('PASS network review/apply/confirm, persistent SSID-to-VLAN binding, rollback, timeout recovery, DHCP/static/PPPoE preview, secret omission, removal guard, mobile')
 b.close()
