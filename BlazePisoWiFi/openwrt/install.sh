#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
bootstrap=0
if [ "${2:-}" = bootstrap-stdin ];then IFS= read -r initial_password || exit 1;bootstrap=1;fi
edition=$(cat payload/edition)
case "$edition" in UltraLight|Lite|Full);; *) exit 1;;esac
[ -f /etc/openwrt_release ] && [ "$(id -u)" = 0 ] || exit 1
command -v fw4 >/dev/null && command -v nft >/dev/null || { echo 'Requires firewall4 and nftables'; exit 1; }
for key in flow_offloading flow_offloading_hw;do [ "$(uci -q get firewall.@defaults[0].$key || echo 0)" = 0 ] || { echo 'Guest accounting requires routed traffic without flow offload'; exit 1; };done
for path in etc/config/network etc/config/firewall etc/config/dhcp;do [ -f "/$path" ] || exit 1;done
[ ! -d /etc/blazepiso/network-change ] || { echo "Confirm or restore the pending network change before installation.";exit 1; }
state=/etc/blazepiso
lib=/usr/lib/blazepiso
staged=/usr/lib/blazepiso.next
prior=/usr/lib/blazepiso.previous
mkdir /tmp/blazepiso-install.lock || { echo 'Another installation is active'; exit 1; }
rollback=0
finish() {
 rc=$?
 if [ "$rc" != 0 ] && [ "$rollback" = 1 ];then
  for cfg in firewall network dhcp wireless;do uci -q revert "$cfg" || true;done
  tar -xzf "$backup" -C /
  [ ! -x /etc/init.d/blazepiso ] || { /etc/init.d/blazepiso disable; /etc/init.d/blazepiso stop; }
  rm -f /etc/config/blazepiso /etc/init.d/blazepiso /etc/blazepiso/owned
  rm -rf /usr/lib/blazepiso
  ubus call network reload >/dev/null; /etc/init.d/firewall reload; /etc/init.d/dnsmasq restart
 fi
 if [ "$rc" != 0 ] && [ -d /usr/lib/blazepiso.previous ];then
  rm -rf /usr/lib/blazepiso
  mv /usr/lib/blazepiso.previous /usr/lib/blazepiso
  cp /usr/lib/blazepiso/service /etc/init.d/blazepiso
  chmod 755 /etc/init.d/blazepiso; /etc/init.d/blazepiso restart
 fi
 [ ! -d /usr/lib/blazepiso.next ] || rm -rf /usr/lib/blazepiso.next
 rmdir /tmp/blazepiso-install.lock
}
trap finish EXIT
w=/overlay; [ -d "$w" ] || w=/
required=$(du -sk payload | awk '{print $1}')
estimate=$(cat install-size-kib.txt)
case "$estimate" in ''|*[!0-9]*)exit 1;;esac
[ "$required" -ge "$estimate" ] || required=$estimate
if [ "$edition" = UltraLight ];then
 for name in openssl sqlite3 uhttpd flock jsonfilter;do command -v "$name" >/dev/null || { echo "Ultra Light requires $name already installed in the base OS or external storage. Missing dependencies may exceed 1–2 MiB.";exit 1; };done
 [ ! -f "$state/portal.json" ] || [ "$(wc -c < "$state/portal.json")" -le 8192 ] || { echo 'Export the existing large portal design and switch to the compact design before selecting Ultra Light.';exit 1; }
fi
if [ -f dependencies/install.sh ];then
 dependency_kib=$(sh dependencies/install.sh estimate)
 case "$dependency_kib" in ''|*[!0-9]*)echo 'Invalid offline dependency size';exit 1;;esac
 required=$((required+dependency_kib))
else
 for name in openssl sqlite3 uhttpd flock jsonfilter;do command -v "$name" >/dev/null || required=$((required+3072));done
 [ "$edition" = UltraLight ] || command -v bridge >/dev/null || required=$((required+3072))
fi
reserve=$(cat payload/storage-reserve-kib)
required=$((required+reserve))
[ "$(df -Pk "$w" | awk 'END{print $4}')" -ge "$required" ] || { echo "Need $required KiB free including dependency and ledger reserve"; exit 1; }
[ -z "$(uci changes)" ] || { echo 'Save existing uncommitted UCI changes first'; exit 1; }
managed=0; [ ! -f "$state/owned" ] || managed=1
if [ "$managed" = 0 ];then
 for path in "$lib" /etc/init.d/blazepiso /etc/config/blazepiso "$staged" "$prior";do [ ! -e "$path" ] || { echo "Existing unmanaged path $path"; exit 1; };done
 for section in network.bpz network.bpzdev wireless.bpz dhcp.bpz firewall.bpz firewall.bpz_dns firewall.bpz_dhcp firewall.bpz_web firewall.bpz_guard firewall.bpz_event firewall.bpz_paid;do
  if uci -q get "$section" >/dev/null;then echo "Existing unmanaged section $section";exit 1;fi
 done
fi
mkdir -p "$state/keys" "$state/drivers"
chmod 700 "$state" "$state/keys" "$state/drivers"
backup="$state/backup-$(date +%s)-$$.tgz"
tar -czf "$backup" -C / etc/config/network etc/config/dhcp etc/config/firewall $(test ! -e /etc/config/wireless || echo etc/config/wireless)
echo "Configuration backup $backup"
packages=''
[ "$edition" = UltraLight ] || command -v bridge >/dev/null || packages="$packages ip-bridge"
command -v flock >/dev/null || packages="$packages flock"
command -v sqlite3 >/dev/null || packages="$packages sqlite3-cli"
command -v openssl >/dev/null || packages="$packages openssl-util"
command -v uhttpd >/dev/null || packages="$packages uhttpd"
command -v jsonfilter >/dev/null || packages="$packages jsonfilter"
if [ -n "$packages" ];then
 if [ -f dependencies/install.sh ];then sh dependencies/install.sh install
 elif command -v apk >/dev/null;then apk update && apk add $packages;else opkg update && opkg install $packages;fi
fi
[ "$(sqlite3 :memory: 'SELECT unixepoch()>0')" = 1 ] || { echo 'SQLite 3.38 or newer required'; exit 1; }
[ ! -e "$staged" ] || { echo 'Prior staging directory exists, inspect it before retrying'; exit 1; }
mkdir "$staged"; cp -a payload/. "$staged/"
if [ "$bootstrap" = 1 ];then
 printf '%s\n' "$initial_password" | BP_HOME="$staged" BP_DATA="$state" sh ./bootstrap-admin
 unset initial_password
fi
cpu=$(uname -m)
case "$cpu" in
 x86_64|aarch64)native=$cpu;;i?86)native=i386;;armv[5-8]*|arm)native=arm;;
 mips|mipsel)endian=$(hexdump -s 5 -n 1 -e '1/1 "%u"' /bin/busybox);native=mips;[ "$endian" != 1 ] || native=mipsel;;
 *)native=unsupported;;
esac
if [ -f "native/$native/serial-lines" ];then cp "native/$native/serial-lines" "$staged/serial-lines";chmod 755 "$staged/serial-lines";"$staged/serial-lines" --version || exit 1
else echo 'Direct serial modem-pin capture unavailable on this CPU; smart serial messages and ESP remain available.';fi
chmod 755 "$staged/gate" "$staged/driver" "$staged"/*/cgi-bin/*
chmod -R a+rX "$staged/customer" "$staged/admin" "$staged/controller"
mkdir -p "$staged/secure/admin" "$staged/secure/cgi-bin"
for file in index.html base.css customer.js lpb.js customer.css;do [ -f "$staged/customer/$file" ] || continue;ln "$staged/customer/$file" "$staged/secure/$file";done
for file in scheduler.js units.js admin.js station.css designer.js slots.js accounts.js remote.js management.js network.js studio.js operations.js benefits.js session-policies.js plan-terms.js audit.js access-rules.js;do [ -f "$staged/admin/$file" ] || continue;ln "$staged/admin/$file" "$staged/secure/$file";done
for area in secure admin;do
 ln "$staged/customer/index.html" "$staged/$area/preview.html"
 ln "$staged/default-theme.json" "$staged/$area/default-theme.json"
done
for file in customer.js lpb.js customer.css;do [ -f "$staged/customer/$file" ] || continue;ln "$staged/customer/$file" "$staged/admin/$file";done
if [ -f "$staged/customer/coin-insert.gif" ];then
 for area in secure admin uplink;do ln "$staged/customer/coin-insert.gif" "$staged/$area/coin-insert.gif";done
fi
ln "$staged/customer/cgi-bin/theme" "$staged/secure/cgi-bin/theme"
ln "$staged/admin/index.html" "$staged/secure/admin/index.html"
ln "$staged/customer/cgi-bin/api" "$staged/secure/cgi-bin/api"
ln "$staged/admin/cgi-bin/manage" "$staged/secure/cgi-bin/manage"
sed 's|href="/|href="/pisowifiadmin/|g;s|src="/|src="/pisowifiadmin/|g' "$staged/admin/index.html" > "$staged/uplink/dashboard.html"
sed 's|href="/customer.css"|href="/pisowifiadmin/customer.css"|;s|src="/customer.js"|src="/pisowifiadmin/customer.js"|;s|src="/lpb.js"|src="/pisowifiadmin/lpb.js"|' "$staged/customer/index.html" > "$staged/uplink/preview.html"
for file in scheduler.js units.js base.css station.css admin.js designer.js slots.js accounts.js remote.js management.js network.js studio.js operations.js benefits.js session-policies.js plan-terms.js audit.js access-rules.js customer.css customer.js lpb.js default-theme.json;do [ -f "$staged/admin/$file" ] || continue;ln "$staged/admin/$file" "$staged/uplink/$file";done
chmod 755 "$staged/uplink-cgi/access";chmod -R a+rX "$staged/uplink" "$staged/uplink-cgi"
sh "$staged/apply-schema" "$state/ledger.db" "$staged/schema.sql" "$edition" >/dev/null
[ -s "$state/admin.key" ] || openssl rand -hex 32 > "$state/admin.key"
if [ ! -s "$state/keys/slot1" ];then openssl rand -hex 32 > "$state/keys/slot1";fi
sqlite3 -bail -cmd '.timeout 5000' "$state/ledger.db" "INSERT OR IGNORE INTO slot(id,mode) VALUES('slot1','esp')"
if [ "$managed" = 0 ];then
 subnet=''
 for candidate in 12.6.20.1 172.23.73.1 172.23.87.1 172.23.119.1;do
   case "$(ip route get "$candidate" 2>/dev/null | head -1)" in *" via "*) ;; *) continue;; esac
   prefix=${candidate%.*}.0/24
   if { ip -4 route show match "$prefix"; ip -4 route show root "$prefix"; } | grep -v '^default' | grep -q .;then continue;fi
   subnet="$candidate";break
 done
 [ -n "$subnet" ] || { echo 'No unused guest subnet';exit 1; }
 . "$staged/radio-hardware"
 radio=$(radio_choose "${1:-auto}") || { echo 'The selected radio is not physically available';exit 1; }
 [ "$radio" != none ] || echo 'Installing for an external AP. Bind an unused LAN port or VLAN from the admin network panel before admitting customers.'
 upstream=$(ip -4 route show default | awk 'NR==1{for(i=1;i<NF;i++)if($i=="dev"){print $(i+1);exit}}')
 case "$upstream" in ''|*[!a-zA-Z0-9._-]*) echo 'Select a working upstream first';exit 1;;esac
 ip link show br-blazeguest >/dev/null 2>&1 && { echo 'Guest bridge name already used';exit 1; }
 rollback=1
 cat > /etc/config/blazepiso <<CFG
config main 'main'
 option guest 'br-blazeguest'
 option upstream '$upstream'
CFG
 uci batch <<CFG
set network.bpzdev=device
set network.bpzdev.name='br-blazeguest'
set network.bpzdev.type='bridge'
set network.bpzdev.bridge_empty='1'
set network.bpz=interface
set network.bpz.device='br-blazeguest'
set network.bpz.proto='static'
set network.bpz.ipaddr='$subnet'
set network.bpz.netmask='255.255.255.0'
set dhcp.bpz=dhcp
set dhcp.bpz.interface='bpz'
set dhcp.bpz.start='50'
set dhcp.bpz.limit='150'
set dhcp.bpz.leasetime='1h'
set firewall.bpz=zone
set firewall.bpz.name='bpz'
add_list firewall.bpz.network='bpz'
set firewall.bpz.input='REJECT'
set firewall.bpz.output='ACCEPT'
set firewall.bpz.forward='REJECT'
CFG
 if [ "$radio" != none ];then
  uci batch <<CFG
set wireless.bpz=wifi-iface
set wireless.bpz.device='$radio'
set wireless.bpz.mode='ap'
set wireless.bpz.network='bpz'
set wireless.bpz.ssid='Blaze PisoWiFi Lab'
set wireless.bpz.encryption='none'
set wireless.bpz.isolate='1'
CFG
 fi
 for spec in 'dns 53 tcp udp' 'dhcp 67 udp' 'web 8088 tcp' 'event 4455 tcp';do
  set -- $spec; s="firewall.bpz_$1";port=$2;shift 2
  uci set "$s=rule";uci set "$s.src=bpz";uci set "$s.dest_port=$port";uci set "$s.proto=$*";uci set "$s.target=ACCEPT"
 done
 uci set firewall.bpz_paid=rule;uci set firewall.bpz_paid.src=bpz;uci set 'firewall.bpz_paid.dest=*'
 uci set firewall.bpz_paid.proto=all;uci set firewall.bpz_paid.family=ipv4;uci set firewall.bpz_paid.mark='0x00400000/0x00400000';uci set firewall.bpz_paid.target=ACCEPT
 # Set the deny-by-default firewall before enabling the new SSID.
 uci set firewall.bpz_guard=include
 uci set firewall.bpz_guard.type=nftables
 uci set firewall.bpz_guard.path='/etc/blazepiso/forward-guard.nft'
 uci set firewall.bpz_guard.position=chain-pre
 uci set firewall.bpz_guard.chain=forward
 printf '%s\n' 'iifname "br-blazeguest" meta mark & 0x00400000 == 0 drop' > "$state/forward-guard.nft"
 fw4 check
 for cfg in firewall network wireless dhcp;do [ ! -f "/etc/config/$cfg" ] || uci commit "$cfg";done
fi
if [ -d "$lib" ];then /etc/init.d/blazepiso stop; [ ! -d "$prior" ] || { echo 'Retained previous version requires repair';exit 1; };mv "$lib" "$prior";fi
mv "$staged" "$lib"
cp "$lib/service" /etc/init.d/blazepiso;chmod 755 /etc/init.d/blazepiso
# Guard every managed guest link even if the gate process stops.
printf '%s\n' 'iifname { "br-blazeguest", "br-bpv*" } meta mark & 0x00400000 == 0 drop' > "$state/forward-guard.nft"
sh "$lib/web-access"
uci set "firewall.bpz_web.dest_port=8088 8448"
fw4 check
uci commit firewall
/etc/init.d/firewall reload
touch "$state/owned"
if [ "$managed" = 0 ];then
 ubus call network reload >/dev/null
 /etc/init.d/dnsmasq restart
fi
/etc/init.d/blazepiso enable
# A fresh install has no instance; an update explicitly stopped the old one above.
# Starting avoids a redundant procd delete of a service that is already absent.
/etc/init.d/blazepiso start
for i in 1 2 3 4 5 6 7 8;do
 if sh "$lib/check-web";then
  cp "$lib/network-recover" /etc/init.d/blazepiso-netrecover;chmod 755 /etc/init.d/blazepiso-netrecover
  /etc/init.d/blazepiso-netrecover enable

  if ! sh "$lib/local-admin";then echo 'Local management URL unavailable on this web server';fi
  rm -rf "$prior";echo "Verified $edition portal, admin and firewall";exit 0
 fi
 sleep 2
done
echo 'Service verification failed. Run repair or uninstall.' >&2;exit 1
