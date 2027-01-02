#!/bin/sh
# Runs in an isolated OpenWrt VM. Real UCI/files; service reloads are fixtures.
set -eu
lib=/usr/lib/blazepiso
mkdir -p /etc/config /tmp/net-fixtures
cat > /etc/config/network <<'EOF'
config interface 'wan'
 option proto 'dhcp'
 option device 'eth0'
config interface 'bpz'
 option device 'br-blazeguest'
 option proto 'static'
 option ipaddr '12.6.20.1'
 option netmask '255.255.255.0'
config device 'bpzdev'
 option name 'br-blazeguest'
 option type 'bridge'
EOF
cat > /etc/config/wireless <<'EOF'
config wifi-device 'radio0'
 option type 'mac80211'
 option phy 'phy0'
 option channel '1'
 option band '2g'
config wifi-iface 'existing'
 option device 'radio0'
 option mode 'ap'
 option ssid 'Keep Me'
 option network 'bpz'
 option encryption 'none'
EOF
cat > /etc/config/blazepiso <<'EOF'
config main 'main'
 option upstream 'eth0'
EOF
printf '#!/bin/sh\nexit 0\n' > /tmp/net-fixtures/ubus
printf "config zone 'bpz'\n option name 'bpz'\n option input 'REJECT'\n option output 'ACCEPT'\n option forward 'REJECT'\n list network 'bpz'\n" > /etc/config/firewall
touch /etc/config/dhcp
for service in firewall dnsmasq;do printf '#!/bin/sh\nexit 0\n' > /etc/init.d/$service;chmod +x /etc/init.d/$service;done
printf '#!/bin/sh\nexit 0\n' > /sbin/wifi
chmod +x /tmp/net-fixtures/ubus /sbin/wifi
export PATH=/tmp/net-fixtures:$PATH
net() { sh "$lib/network-settings" "$@"; }
review() { printf '%s' "$1" | net review > /tmp/review.json; token=$(jsonfilter -i /tmp/review.json -e '@.token');[ ${#token} = 32 ]; }
apply() { net apply "$token"; }
waitready() { for i in 1 2 3 4 5 6 7 8;do [ ! -f /etc/blazepiso/network-change/reloaded ] || return 0;sleep 1;done;return 1; }
reject() { if printf '%s' "$1" | net review;then echo 'INVALID REQUEST ACCEPTED';exit 1;fi; }
export BP_RADIO_SYSFS=/tmp/radio-fixture;mkdir -p "$BP_RADIO_SYSFS"
net inventory > /tmp/no-radio.json
[ -z "$(jsonfilter -i /tmp/no-radio.json -e '@.radios[*].id')" ]
mkdir "$BP_RADIO_SYSFS/phy0"
net inventory > /tmp/inventory.json
[ "$(jsonfilter -i /tmp/inventory.json -e '@.wifi[0].ssid')" = 'Keep Me' ]
wifi='{"kind":"wifi","id":"bpw_test","radio":"radio0","network":"bpz","ssid":"Quotes '\'' $() WiFi","encryption":"psk2","password":"test-pass-12","disabled":"0","hidden":"0","isolate":"1"}'
sha256sum /etc/config/network /etc/config/wireless > /tmp/before.sha
review "$wifi"
rmdir "$BP_RADIO_SYSFS/phy0"
if apply;then echo 'REMOVED RADIO ACCEPTED';exit 1;fi
reject "$wifi"
mkdir "$BP_RADIO_SYSFS/phy0";review "$wifi"
sha256sum -c /tmp/before.sha
! grep -q test-pass /tmp/review.json
apply;waitready
[ "$(uci get wireless.bpw_test.network)" = bpz ]
[ "$(uci get wireless.bpw_test.key)" = test-pass-12 ]
[ "$(uci get wireless.existing.ssid)" = 'Keep Me' ]
net inventory > /tmp/inventory.json
! grep -q test-pass /tmp/inventory.json
net rollback "$token"
sha256sum -c /tmp/before.sha
reject '{"kind":"wifi","id":"bpw_bad","radio":"radio0","network":"bpz","ssid":"Test","encryption":"psk2","password":"short","disabled":"0","hidden":"0","isolate":"1"}'
reject '{"kind":"wifi","id":"../../etc","radio":"radio0","network":"bpz","ssid":"Test","encryption":"none","password":"","disabled":"0","hidden":"0","isolate":"1"}'
review "$wifi";uci set wireless.existing.ssid=Changed;uci commit wireless
if apply;then echo 'STALE REVIEW ACCEPTED';exit 1;fi
uci set 'wireless.existing.ssid=Keep Me';uci commit wireless
review "$wifi";apply;waitready;net confirm "$token"
[ "$(uci get wireless.bpw_test.ssid)" = 'Quotes '\'' $() WiFi' ]
# Timeout is exercised without waiting two minutes; the watchdog uses the stored deadline.
review '{"kind":"remove","id":"bpw_test"}';apply;waitready
echo 1 > /etc/blazepiso/network-change/expires
sleep 4
[ "$(uci get wireless.bpw_test)" = wifi-iface ]
[ ! -d /etc/blazepiso/network-change ]
# Boot recovery restores a pending change even if the worker was killed by power loss.
review '{"kind":"remove","id":"bpw_test"}';apply;net recover
[ "$(uci get wireless.bpw_test)" = wifi-iface ]
wan='{"kind":"wan","id":"wan","proto":"static","ipaddr":"192.168.68.60","netmask":"255.255.255.0","gateway":"192.168.68.1","dns":"1.1.1.1 8.8.8.8","metric":"5","mtu":"1500","username":"","password":""}'
review "$wan";apply;waitready
[ "$(uci get network.wan.proto)" = static ]
[ "$(uci get network.wan.dns)" = '1.1.1.1 8.8.8.8' ]
[ "$(uci get network.bpz.ipaddr)" = 12.6.20.1 ]
net confirm "$token"
reject '{"kind":"wan","id":"wan","proto":"static","ipaddr":"12.6.20.2","netmask":"255.255.255.0","gateway":"12.6.20.1","dns":"","metric":"0","mtu":"1500","username":"","password":""}'
reject '{"kind":"wan","id":"wan","proto":"static","ipaddr":"12.6.20.18","netmask":"255.255.255.252","gateway":"12.6.20.17","dns":"","metric":"0","mtu":"1500","username":"","password":""}'
reject '{"kind":"wan","id":"wan","proto":"static","ipaddr":"192.168.68.60","netmask":"255.0.255.0","gateway":"192.168.68.1","dns":"","metric":"0","mtu":"1500","username":"","password":""}'
reject '{"kind":"vlan","vid":"4095","parent":"lo","role":"ap","ports":""}'
review '{"kind":"wan","id":"wan","proto":"dhcp","ipaddr":"","netmask":"","gateway":"","dns":"","metric":"0","mtu":"1500","username":"","password":""}'
apply;waitready;net confirm "$token"
[ "$(uci get network.wan.proto)" = dhcp ]
! uci -q get network.wan.ipaddr
# PPPoE configuration and upstream device selection, using installed-protocol fixtures.
mkdir -p /lib/netifd/proto
touch /lib/netifd/proto/ppp.sh
printf '#!/bin/sh\nexit 0\n' > /tmp/net-fixtures/pppd;chmod +x /tmp/net-fixtures/pppd
review '{"kind":"wan","id":"wan","proto":"pppoe","ipaddr":"","netmask":"","gateway":"","dns":"","metric":"0","mtu":"1492","username":"isp-user","password":"fixture-password"}'
apply;waitready
[ "$(uci get network.wan.username)" = isp-user ]
[ "$(uci get network.wan.password)" = fixture-password ]
[ "$(uci get blazepiso.main.upstream)" = pppoe-wan ]
net inventory > /tmp/inventory.json;! grep -q fixture-password /tmp/inventory.json
net rollback "$token"
[ "$(uci get blazepiso.main.upstream)" = eth0 ]
# Radio settings change only the selected radio, retaining country and width.
printf '#!/bin/sh\necho "2.412 GHz (Channel 1)"\necho "2.437 GHz (Channel 6)"\n' > /tmp/net-fixtures/iwinfo;chmod +x /tmp/net-fixtures/iwinfo
review '{"kind":"radio","id":"radio0","channel":"6","disabled":"0","txpower":"17"}'
apply;waitready
[ "$(uci get wireless.radio0.channel)" = 6 ]
[ "$(uci get wireless.radio0.txpower)" = 17 ]
[ "$(uci get wireless.existing.ssid)" = 'Keep Me' ]
net rollback "$token"
reject '{"kind":"radio","id":"radio0","channel":"149","disabled":"0","txpower":"17"}'
# Failed reload must roll back rather than leave a confirmed partial edit.
review '{"kind":"remove","id":"bpw_test"}'
printf '#!/bin/sh\nexit 1\n' > /tmp/net-fixtures/ubus
apply;sleep 5
[ "$(uci get wireless.bpw_test)" = wifi-iface ]
[ ! -d /etc/blazepiso/network-change ]
reject '{"kind":"lan","port":"lo","remove":"0"}'
# Dedicated Ethernet fixture: no address, route, master, or existing UCI owner.
export BP_NETWORK_SYSFS=/tmp/net-ports
mkdir -p "$BP_NETWORK_SYSFS/eth2/device"
printf '#!/bin/sh\nexit 0\n' > /tmp/net-fixtures/ip;chmod +x /tmp/net-fixtures/ip
printf '#!/bin/sh\nexit 0\n' > /tmp/net-fixtures/ubus
net inventory > /tmp/lan-inventory
[ "$(jsonfilter -i /tmp/lan-inventory -e '@.devices[0].bindable')" = true ]
review '{"kind":"lan","port":"eth2","remove":"0"}';apply;waitready
[ "$(uci get network.bpzdev.ports)" = eth2 ]
[ "$(uci get network.bpzdev.blaze_lan_ports)" = eth2 ]
net confirm "$token"
reject '{"kind":"lan","port":"eth2","remove":"0"}'
review '{"kind":"lan","port":"eth2","remove":"1"}';apply;waitready;net rollback "$token"
[ "$(uci get network.bpzdev.ports)" = eth2 ]
# Hybrid standalone upstream: adding tags must preserve the untagged WAN config.
mkdir -p "$BP_NETWORK_SYSFS/eth9/device"
uci set network.wan.device=eth9;uci commit network
before_wan=$(uci export network | sed -n "/config interface 'wan'/,/^$/p")
review '{"kind":"vlan","vid":"200","parent":"eth9","role":"guest","ports":""}';apply;waitready;net confirm "$token"
[ "$(uci export network | sed -n "/config interface 'wan'/,/^$/p")" = "$before_wan" ]
[ "$(uci get network.bpv200.ifname)" = eth9 ]
mkdir -p /etc/blazepiso
sqlite3 /etc/blazepiso/ledger.db < "$lib/schema.sql" >/dev/null
sqlite3 /etc/blazepiso/ledger.db "INSERT INTO slot(id,mode) VALUES('slot1','esp')"
printf '#!/bin/sh\necho "02:00:00:00:00:21 dev eth9.200 master br-blazeguest"\n' > /tmp/net-fixtures/bridge;chmod +x /tmp/net-fixtures/bridge
uci set blazepiso.main.guest=br-blazeguest;uci commit blazepiso
review '{"kind":"vendo","slot":"slot1","vid":"200"}';apply;waitready;net confirm "$token"
sh "$lib/vendo-network" check slot1 02:00:00:00:00:21
if sh "$lib/vendo-network" check slot1 02:00:00:00:00:22;then exit 1;fi
reject '{"kind":"remove","id":"bpv200"}'
review '{"kind":"vendo","slot":"slot1","vid":"0"}';apply;waitready;net rollback "$token"
[ "$(uci get blazepiso.vendo_slot1.vlan)" = 200 ]
review '{"kind":"vendo","slot":"slot1","vid":"0"}'
sqlite3 /etc/blazepiso/ledger.db "UPDATE slot SET target='20202020202020202020202020202020',owner='02:00:00:00:00:21',ip='192.0.2.21',seconds=600,cents=100,until_at=unixepoch()+60 WHERE id='slot1'"
if apply;then exit 1;fi
echo VENDO_BINDING_HYBRID_AND_ROLLBACK_PASSED
. /subnet-tests
mkdir -p /tmp/dsa-test/cpu0 /tmp/dsa-test/lan2
printf 2 > /tmp/dsa-test/cpu0/ifindex
printf 2 > /tmp/dsa-test/lan2/iflink
printf 00000000 > /tmp/dsa-test/lan2/phys_switch_id
if printf '%s' '{"kind":"vlan","vid":"222","parent":"cpu0","role":"ap","ports":""}' | BP_NETWORK_SYSFS=/tmp/dsa-test sh "$lib/network-settings" review;then exit 1;fi
sqlite3 /etc/blazepiso/ledger.db 'UPDATE slot SET target=NULL,until_at=0'
export BP_NETWORK_SYSFS=/tmp/shared-bridge-test
mkdir -p "$BP_NETWORK_SYSFS/br-shared/bridge"
echo 0 > "$BP_NETWORK_SYSFS/br-shared/bridge/vlan_filtering"
review '{"kind":"vlan","vid":"20","parent":"br-shared","role":"guest","ports":""}';apply;waitready;net confirm "$token"
[ "$(uci get network.bpv20.ifname)" = br-shared ]
review '{"kind":"remove","id":"bpv20"}';apply;waitready;net confirm "$token"
review '{"kind":"vlan","vid":"20","parent":"br-shared","role":"guest","ports":""}';apply;waitready;net confirm "$token"
[ "$(uci get network.bpv20.name)" = br-shared.20 ]
echo NETWORK_SETTINGS_TESTS_PASSED
