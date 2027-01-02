#!/bin/sh
set -eu
[ -f /etc/blazepiso/owned ] || { echo 'No managed installation'; exit 1; }
for pending in /etc/blazepiso/serial/*/*.pending /etc/blazepiso/serial/*/*.ready;do
 [ ! -f "$pending" ] || { echo 'Settle recorded serial coin batches before uninstalling.';exit 1; }
done
sh /usr/lib/blazepiso/network-settings recover
/etc/init.d/blazepiso-netrecover disable
rm -f /etc/init.d/blazepiso-netrecover
sh /usr/lib/blazepiso/local-admin disable
/etc/init.d/blazepiso disable
/etc/init.d/blazepiso stop
# Remove only explicitly product-owned new profiles; preserve edited pre-existing ones.
for section in $(uci show wireless | sed -n 's/^wireless\.\([^.=]*\)=wifi-iface$/\1/p');do
 [ "$(uci -q get wireless.$section.blaze_owned || true)" != 1 ] || uci delete "wireless.$section"
done
for section in $(uci show network | sed -n 's/^network\.\(bpv[0-9][0-9]*\)=.*/\1/p');do
 [ -n "$(uci -q get network.$section.blaze_role || true)" ] || continue
 id=${section#bpv};uci -q delete "dhcp.bpn$id" || true;uci -q delete "network.$section" || true;uci -q delete "network.bpvb$id" || true;uci -q delete "network.bpn$id" || true
done
for pair in wireless.bpz dhcp.bpz firewall.bpz firewall.bpz_dns firewall.bpz_dhcp firewall.bpz_web firewall.bpz_guard firewall.bpz_event firewall.bpz_paid network.bpz network.bpzdev;do uci -q delete "$pair" || true;done
for name in network wireless dhcp firewall;do [ ! -f "/etc/config/$name" ] || uci commit "$name";done
ubus call network reload >/dev/null
/etc/init.d/dnsmasq restart
/etc/init.d/firewall reload
nft delete table inet blazepiso 2>/dev/null || true
nft delete table inet blazepiso_bw 2>/dev/null || true
for table in $(nft list tables | awk '$1=="table" && $2=="inet" && $3 ~ /^bp_user_[0-9a-f]+$/ {print $3}');do nft delete table inet "$table";done
if [ -f /etc/crontabs/root ];then
 tmp=$(mktemp /etc/crontabs/blaze.XXXXXX)
 sed '/# BEGIN BLAZE PISOWIFI SCHEDULES/,/# END BLAZE PISOWIFI SCHEDULES/d' /etc/crontabs/root > "$tmp"
 chmod 600 "$tmp";mv "$tmp" /etc/crontabs/root;killall -HUP crond 2>/dev/null || true
fi
rm -rf /usr/lib/blazepiso
rm -f /etc/init.d/blazepiso /etc/config/blazepiso /etc/blazepiso/owned
echo 'Removed product services and guest network. Confirmed native hybrid LAN/WAN layout retained. Ledger, keys and pre-install backup retained in /etc/blazepiso.'
