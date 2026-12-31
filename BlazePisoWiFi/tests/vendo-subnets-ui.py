from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
out=Path(sys.argv[1]).resolve()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe')
 p=b.new_page(viewport={'width':1440,'height':1000});errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto((out/'BlazePisoWiFi-Interactive-Admin.html').as_uri()+'#vlans')
 p.locator('#hybrid-parent option').first.wait_for(state='attached')
 p.locator('#hybrid-parent').select_option('br-uplink')
 p.locator('#hybrid-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.wait_for_function("station.network.devices.find(d=>d.id==='br-uplink').filtering")
 p.locator('#vlan-parent').select_option('br-uplink');p.locator('#vlan-role').select_option('guest')
 p.locator('#vlan-id').fill('200');p.locator('#vlan-port-list input[value=eth0]').check()
 p.locator('#vlan-form button').first.click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.evaluate("location.hash='#subvendos'");p.locator('#subnet-vid option[value="200"]').wait_for(state='attached')
 p.locator('#subnet-vid').select_option('200');p.locator('#subnet-address').fill('10.20.1.1')
 p.locator('#subnet-form button').click();p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.wait_for_function("station.network.dhcp?.bpn200?.limit===150")
 assert p.evaluate("station.network.interfaces.find(i=>i.id==='bpn200').ipaddr")== '10.20.1.1'
 p.locator('#subnet-address').fill('192.168.68.1');p.locator('#subnet-form button').click()
 p.locator('#subnet-status').filter(has_text='overlaps').wait_for()
 p.locator('#subnet-address').fill('10.20.2.1');p.locator('#subnet-form button').click()
 p.locator('#net-apply').click();p.locator('#net-rollback').click()
 assert p.evaluate("station.network.interfaces.find(i=>i.id==='bpn200').ipaddr")== '10.20.1.1'
 p.locator('#vendo-vlan').select_option('200');p.locator('#vendo-form button').first.click()
 p.locator('#net-apply').click();p.locator('#net-confirm').click()
 p.reload();p.locator('#subnet-list').filter(has_text='10.20.1.1').wait_for()
 assert p.evaluate("station.network.vendoBindings.slot1")=='200'
 p.locator('#subnet-form').scroll_into_view_if_needed();p.screenshot(path=str(out/'Admin-Vendo-Subnets.png'))
 assert not errors,errors
 b.close()
print('VENDO_SUBNET_HYBRID_PREVIEW_PERSISTENCE_ROLLBACK_PASSED')
