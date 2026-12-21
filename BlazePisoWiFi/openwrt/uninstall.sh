#!/bin/sh
set -eu
[ -f /etc/blazepiso/owned ] || { echo 'No managed installation'; exit 1; }
sh /usr/lib/blazepiso/local-admin disable
/etc/init.d/blazepiso disable
/etc/init.d/blazepiso stop
for pair in wireless.bpz dhcp.bpz firewall.bpz firewall.bpz_dns firewall.bpz_dhcp firewall.bpz_web firewall.bpz_guard firewall.bpz_event firewall.bpz_paid network.bpz network.bpzdev;do uci -q delete "$pair" || true;done
for name in network wireless dhcp firewall;do uci commit "$name";done
ubus call network reload >/dev/null
/etc/init.d/dnsmasq restart
/etc/init.d/firewall reload
nft delete table inet blazepiso 2>/dev/null || true
nft delete table inet blazepiso_bw 2>/dev/null || true
rm -rf /usr/lib/blazepiso
rm -f /etc/init.d/blazepiso /etc/config/blazepiso /etc/blazepiso/owned
echo 'Removed product services and guest network. Ledger, keys and pre-install backup retained in /etc/blazepiso.'
