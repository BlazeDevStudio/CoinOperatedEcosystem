#!/bin/sh
# Disposable VM only. Real SQLite and nftables; neighbor/DNS/radio fixtures.
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
export BP_HOME=/usr/lib/blazepiso
BP_DATA=$(mktemp -d);export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. "$BP_HOME/common"
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
mkdir -p "$BP_DATA/bin" "$BP_DATA/web/roles" "$BP_DATA/keys"
cat > "$BP_DATA/bin/ip" <<'SH'
#!/bin/sh
if [ "$1" = neigh ];then cat /tmp/test-peers;else /sbin/ip "$@";fi
SH
cat > "$BP_DATA/bin/nslookup" <<'SH'
#!/bin/sh
[ ! -f /tmp/test-dns-failure ] || exit 1
case "$1" in example.com|shared.example.com)address=203.0.113.19;;private.example.com)address=192.168.1.1;;*)exit 1;;esac
printf 'Server: 127.0.0.1\nAddress: 127.0.0.1#53\n\nName: %s\nAddress: %s\n' "$1" "$address"
SH
chmod +x "$BP_DATA/bin/"*;export PATH="$BP_DATA/bin:$PATH"
printf '192.0.2.21 dev lo lladdr 02:00:00:00:00:21 REACHABLE\n192.0.2.22 dev lo lladdr 02:00:00:00:00:22 REACHABLE\n' > /tmp/test-peers
source=02:00:00:00:00:21;destination=02:00:00:00:00:22
export REMOTE_USER=admin
move(){ sh "$BP_HOME/session-transfer" "$@"; }
domains(){ sh "$BP_HOME/domain-rules" "$@"; }
db "INSERT INTO session VALUES('$source','192.0.2.21',unixepoch()+600,0);INSERT INTO slot(id,mode) VALUES('slot1','esp');"
sh "$BP_HOME/session-policy" save "$source" "$(($(date +%s)+3600))" 10485760 16 32 >/dev/null
sh "$BP_HOME/session-policy" sync >/dev/null
# The reserved 4MiB must be settled, not charged when a zero-traffic session moves.
[ "$(db 'SELECT used_bytes FROM session_policy')" = 4194304 ]
review=$(move review "$source" "$destination" 192.0.2.22);token=$(printf '%s\n' "$review" | head -n1)
db "CREATE TRIGGER refuse_transfer BEFORE INSERT ON session_transfer BEGIN SELECT RAISE(ABORT,'injected disk error');END;"
if move apply "$token";then exit 1;fi
[ "$(db "SELECT count(*) FROM session WHERE owner='$destination'")" = 0 ]
db 'DROP TRIGGER refuse_transfer'
move apply "$token" | grep -q 'moved once'
[ "$(db "SELECT until_at+paused FROM session WHERE owner='$source'")" = 0 ]
[ "$(db "SELECT used_bytes FROM session_policy WHERE owner='$destination'")" = 0 ]
[ "$(db "SELECT upload_kib||'|'||download_kib FROM session_policy WHERE owner='$destination'")" = '16|32' ]
if move apply "$token";then exit 1;fi
[ "$(db 'SELECT count(*) FROM session_transfer')" = 1 ]
# Refuse invalid destination, active purchases, existing value and stale review.
if move review "$destination" "$source" 192.0.2.99;then exit 1;fi
db "UPDATE session SET paused=60 WHERE owner='$source';"
if move review "$destination" "$source" 192.0.2.21;then exit 1;fi
db "UPDATE session SET paused=0 WHERE owner='$source';"
review=$(move review "$destination" "$source" 192.0.2.21);token=$(printf '%s\n' "$review" | head -n1)
db "UPDATE session SET until_at=until_at+60 WHERE owner='$destination';"
if move apply "$token";then exit 1;fi
# A pending receipt follows its moved window, preserving nonce deduplication.
db "UPDATE session SET paused=600,until_at=0 WHERE owner='$destination';"
purchase=$(new_window slot1 "$destination" 192.0.2.22 multi)
target=$(db 'SELECT target FROM slot')
if move review "$destination" "$source" 192.0.2.21;then exit 1;fi
db 'UPDATE collection SET closed=1;UPDATE slot SET until_at=unixepoch()-9;'
review=$(move review "$destination" "$source" 192.0.2.21);token=$(printf '%s\n' "$review" | head -n1)
move apply "$token" >/dev/null
[ "$(db "SELECT paused FROM session WHERE owner='$source'")" = 600 ]
commit_event slot1 1900000000000001 "$target" 5 esp >/dev/null
commit_event slot1 1900000000000001 "$target" 5 esp >/dev/null
[ "$(db 'SELECT owner FROM receipt')" = "$source" ]
[ "$(db "SELECT until_at+paused FROM session WHERE owner='$destination'")" = 0 ]
[ "$(db 'SELECT count(*) FROM receipt')" = 1 ]
echo SESSION_TRANSFER_ATOMIC_AND_LATE_RECEIPT_PASSED
# Exact DNS rules, cache expiry and shared IP precedence in real kernel sets.
domains save example.com allow 1 >/dev/null
domains save shared.example.com block 1 >/dev/null
if domains save private.example.com allow 1;then exit 1;fi
if domains save '*.example.com' allow 1;then exit 1;fi
nft 'add table inet blazepiso'
nft 'add set inet blazepiso domain_allow { type ipv4_addr; flags timeout; }'
nft 'add set inet blazepiso domain_block { type ipv4_addr; }'
domains sync
nft list set inet blazepiso domain_allow | grep -q 203.0.113.19
nft list set inet blazepiso domain_block | grep -q 203.0.113.19
touch /tmp/test-dns-failure;domains refresh
db 'UPDATE domain_address SET stamp=unixepoch()-181;'
rm -f /tmp/blazepiso-domain-stamps/*
domains sync
! nft list set inet blazepiso domain_allow | grep -q 203.0.113.19
nft list set inet blazepiso domain_block | grep -q 203.0.113.19
rm /tmp/test-dns-failure
domains refresh;domains sync
domains delete shared.example.com >/dev/null;domains sync
! nft list set inet blazepiso domain_block | grep -q 203.0.113.19
printf '%064d' 0 > "$BP_DATA/keys/slot1"
sh "$BP_HOME/backup" | openssl base64 -d > "$BP_DATA/settings.tgz"
domains delete example.com >/dev/null
BP_DEFER_RESTART=1 sh "$BP_HOME/restore" < "$BP_DATA/settings.tgz" >/dev/null
domains list | grep -q '^example.com|allow|1|203.0.113.19|0$'
echo DOMAIN_RESOLUTION_CACHE_AND_BACKUP_PASSED
# Load the actual gate table, with no authorizations and no external VM NIC.
touch /etc/config/network
uci set network.bpz=interface;uci set network.bpz.ipaddr=12.6.20.1;uci commit network
uci set blazepiso.main.upstream=lo;uci commit blazepiso
uci set network.bpn200=interface;uci set network.bpn200.device=br-bpv200;uci set network.bpn200.ipaddr=10.20.1.1;uci set network.bpn200.blaze_subnet=1;uci commit network
sed '/^trap /,$d' "$BP_HOME/gate" > "$BP_DATA/gate-table"
sh "$BP_DATA/gate-table"
nft list set inet blazepiso guest_links | grep -q br-bpv200
nft list set inet blazepiso portal_addresses | grep -q 10.20.1.1
nft list chain inet blazepiso captive | grep -q 'dnat ip to 12.6.20.1:8088'
nft 'add chain inet blazepiso test_guard'
nft 'add rule inet blazepiso test_guard iifname { "br-blazeguest", "br-bpv*" } meta mark & 0x00400000 == 0 drop'
echo MULTI_SUBNET_NATIVE_CAPTIVE_AND_FIREWALL_RULES_PASSED
printf '100 10\n' > "$BP_DATA/bandwidth"
sh "$BP_HOME/bandwidth"
nft list table inet blazepiso_bw | grep -q br-bpv200
nft list table inet blazepiso_bw | grep -q 'limit rate over 100 kbytes/second'
nft delete table inet blazepiso_bw
echo MULTI_SUBNET_BANDWIDTH_RULES_PASSED
nft list chain inet blazepiso gate > "$BP_DATA/gate-rules"
grep -q '@domain_block drop' "$BP_DATA/gate-rules"
grep -q '@domain_allow tcp dport' "$BP_DATA/gate-rules"
# Actual generated outbound allow/block expressions, exercised using local output.
nft 'add chain inet blazepiso test_output { type filter hook output priority -5; policy accept; }'
sed -n '/iifname.*ip daddr @domain_block/p;/iifname.*ip daddr @domain_allow/p' "$BP_DATA/gate-rules" | sed 's/iifname @guest_links //' | while read -r rule;do nft add rule inet blazepiso test_output $rule;done
ip link set lo up;ip addr add 203.0.113.19/32 dev lo
domains save shared.example.com block 1 >/dev/null;domains refresh;domains sync
if ping -c 1 -W 1 203.0.113.19 >/dev/null 2>&1;then exit 1;fi
domains delete shared.example.com >/dev/null;domains sync
ping -c 1 -W 1 203.0.113.19 >/dev/null
echo DOMAIN_NATIVE_GATE_AND_BLOCK_PACKETS_PASSED
nft delete table inet blazepiso
# A stale UCI radio never means physical radio presence.
export BP_RADIO_SYSFS="$BP_DATA/phys";mkdir -p "$BP_RADIO_SYSFS"
touch /etc/config/wireless;uci set wireless.radio0=wifi-device;uci set wireless.radio0.phy=phy0;uci commit wireless
. "$BP_HOME/radio-hardware"
if radio_phy radio0;then exit 1;fi
[ "$(radio_choose auto)" = none ]
mkdir "$BP_RADIO_SYSFS/phy0";[ "$(radio_phy radio0)" = phy0 ]
[ "$(radio_choose auto)" = radio0 ]
[ "$(radio_choose none)" = none ]
rmdir "$BP_RADIO_SYSFS/phy0";if radio_phy radio0;then exit 1;fi
echo RADIO_HARDWARE_PRESENCE_PASSED
echo viewer > "$BP_DATA/web/roles/limited"
for op in transfer-review transfer-apply domain-save domain-delete;do if REMOTE_USER=limited sh "$BP_HOME/access-policy" "$op";then exit 1;fi;done
echo ACCESS_RULE_TESTS_PASSED
