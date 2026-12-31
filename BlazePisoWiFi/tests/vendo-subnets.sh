#!/bin/sh
# Sourced by network-settings.sh in an isolated OpenWrt VM. Native UCI/SQLite;
# link discovery and reload commands are fixtures, not physical hardware tests.
sqlite3 /etc/blazepiso/ledger.db "UPDATE slot SET until_at=0"
before_all=$(sha256sum /etc/config/network /etc/config/dhcp /etc/config/firewall /etc/config/blazepiso)
review '{"kind":"subnet","vid":"200","address":"10.20.1.1"}'
# A purchase starting after review must prevent applying a disruptive change.
sqlite3 /etc/blazepiso/ledger.db "UPDATE slot SET until_at=unixepoch()+60"
if apply;then echo ACTIVE_PURCHASE_NETWORK_CHANGED;exit 1;fi
sqlite3 /etc/blazepiso/ledger.db "UPDATE slot SET until_at=0"
apply;waitready
[ "$(uci get network.bpn200.ipaddr)" = 10.20.1.1 ]
[ "$(uci get network.bpn200.blaze_subnet)" = 1 ]
[ "$(uci get network.bpvb200.ports)" = eth9.200 ]
[ "$(uci get network.bpzdev.ports)" = eth2 ]
[ "$(uci get dhcp.bpn200.interface)" = bpn200 ]
[ "$(uci get dhcp.bpn200.start)" = 50 ]
[ "$(uci get dhcp.bpn200.limit)" = 150 ]
[ "$(uci get firewall.bpz.network)" = 'bpz bpn200' ]
[ "$(uci get firewall.bpz.device)" = br-bpv200 ]
net rollback "$token"
[ "$(sha256sum /etc/config/network /etc/config/dhcp /etc/config/firewall /etc/config/blazepiso)" = "$before_all" ]
reject '{"kind":"subnet","vid":"200","address":"12.6.21.1"}'
reject '{"kind":"subnet","vid":"200","address":"10.20.1.2"}'
review '{"kind":"subnet","vid":"200","address":"10.20.1.1"}';apply;waitready;net confirm "$token"
# Neighbor identity on the separate bridge selects the correct vendo.
cat > /tmp/net-fixtures/ip <<'EOF'
#!/bin/sh
case "$*" in
 *'dev br-bpv200')echo '10.20.1.51 dev br-bpv200 lladdr 02:00:00:00:00:21 REACHABLE';;
esac
EOF
sh "$lib/vendo-network" check slot1 02:00:00:00:00:21
if sh "$lib/vendo-network" check slot1 02:00:00:00:00:22;then exit 1;fi
. "$lib/common"
[ "$(guest_interfaces | sort | tr '\n' ' ')" = 'br-blazeguest br-bpv200 ' ]
[ "$(guest_link 10.20.1.51)" = br-bpv200 ]
REMOTE_ADDR=10.20.1.51;identity;[ "$mac" = 02:00:00:00:00:21 ]
review '{"kind":"subnet","vid":"200","address":"10.20.2.1"}';apply;waitready;net confirm "$token"
[ "$(uci get network.bpvb200.ports)" = eth9.200 ]
[ "$(uci get firewall.bpz.network)" = 'bpz bpn200' ]
review '{"kind":"vlan","vid":"201","parent":"eth9","role":"guest","ports":""}';apply;waitready;net confirm "$token"
reject '{"kind":"subnet","vid":"201","address":"10.20.2.1"}'
review '{"kind":"subnet","vid":"201","address":"10.21.1.1"}';apply;waitready;net confirm "$token"
[ "$(uci get dhcp.bpn201.interface)" = bpn201 ]
review '{"kind":"remove","id":"bpv201"}';apply;waitready;net confirm "$token"
! uci -q get dhcp.bpn201
! uci -q get network.bpn201
! uci get firewall.bpz.network | grep -q bpn201
# Existing bridged upstream plus local Wi-Fi, retaining logical network names.
mkdir -p "$BP_NETWORK_SYSFS/br-lan/bridge" "$BP_NETWORK_SYSFS/br-lan/brif/wan" "$BP_NETWORK_SYSFS/br-lan/brif/lan1"
echo 0 > "$BP_NETWORK_SYSFS/br-lan/bridge/vlan_filtering"
uci set network.landev=device;uci set network.landev.name=br-lan;uci set network.landev.type=bridge
uci add_list network.landev.ports=wan;uci add_list network.landev.ports=lan1
uci set network.lan=interface;uci set network.lan.device=br-lan;uci set network.lan.proto=static
uci set network.lan.ipaddr=192.168.68.59;uci set network.lan.netmask=255.255.252.0
uci set network.wan.device=br-lan
uci set wireless.existing.network=lan
uci set dhcp.lan=dhcp;uci set dhcp.lan.interface=lan;uci set dhcp.lan.ignore=1
uci set blazepiso.main.upstream=br-lan
for cfg in network wireless dhcp blazepiso;do uci commit "$cfg";done
before_all=$(sha256sum /etc/config/network /etc/config/dhcp /etc/config/firewall /etc/config/blazepiso /etc/config/wireless)
review '{"kind":"hybrid","parent":"br-lan","native":"1"}';apply;waitready
[ "$(uci get network.bph1.ports)" = 'wan:u* lan1:u*' ]
[ "$(uci get network.lan.device)" = br-bph1 ]
[ "$(uci get network.wan.device)" = br-bph1 ]
[ "$(uci get network.lan.ipaddr)" = 192.168.68.59 ]
[ "$(uci get network.wan.proto)" = dhcp ]
[ "$(uci get dhcp.lan.ignore)" = 1 ]
[ "$(uci get wireless.existing.network)" = lan ]
[ "$(uci get blazepiso.main.upstream)" = br-bph1 ]
net rollback "$token"
[ "$(sha256sum /etc/config/network /etc/config/dhcp /etc/config/firewall /etc/config/blazepiso /etc/config/wireless)" = "$before_all" ]
review '{"kind":"hybrid","parent":"br-lan","native":"1"}';apply;waitready;net confirm "$token"
echo 1 > "$BP_NETWORK_SYSFS/br-lan/bridge/vlan_filtering"
review '{"kind":"vlan","vid":"300","parent":"br-lan","role":"guest","ports":"wan lan1"}';apply;waitready;net confirm "$token"
[ "$(uci get network.bpv300.ports)" = 'wan:t lan1:t' ]
[ "$(uci get network.bph1.ports)" = 'wan:u* lan1:u*' ]
[ "$(uci get network.lan.device)" = br-bph1 ]
reject '{"kind":"subnet","vid":"300","address":"192.168.69.1"}'
review '{"kind":"subnet","vid":"300","address":"10.30.1.1"}';apply;waitready;net confirm "$token"
net inventory > /tmp/subnets.json
grep -q 10.30.1.1 /tmp/subnets.json
echo SEPARATE_SUBNETS_HYBRID_NATIVE_PRESERVATION_AND_ROLLBACK_PASSED
