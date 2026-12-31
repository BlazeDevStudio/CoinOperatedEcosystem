#!/bin/sh
# Run in the isolated Linux VM with nft quota/limit kernel modules loaded.
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || { echo "Run only in an isolated disposable test VM with BP_TEST_VM=1.";exit 1; }
export BP_HOME=${1:-/usr/lib/blazepiso}
export BP_DATA=$(mktemp -d)
trap 'rm -rf "$BP_DATA"' EXIT
. "$BP_HOME/common"
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
mkdir -p /etc/config
touch /etc/config/blazepiso
uci set blazepiso.main=blazepiso
uci set blazepiso.main.guest=lo
uci commit blazepiso
owner=02:00:00:00:00:71
table=bp_user_020000000071
policy(){ sh "$BP_HOME/session-policy" "$@"; }
bounded_ping(){
 ping "$@" & packet_pid=$!
 (sleep 3;kill "$packet_pid" 2>/dev/null) & guard_pid=$!
 result=0;wait "$packet_pid" || result=$?
 kill "$guard_pid" 2>/dev/null || true
 wait "$guard_pid" 2>/dev/null || true
 return "$result"
}
db "INSERT INTO session VALUES('$owner','192.0.2.71',unixepoch()+3600,0);"
future=$(($(date +%s)+3600))
policy save "$owner" "$future" 10485760 16 32 | grep -q saved
policy sync | grep -q "$owner"
nft list table inet "$table" | grep -q 'limit rate over 16 kbytes/second'
nft list table inet "$table" | grep -q 'limit rate over 32 kbytes/second'
[ "$(db 'SELECT used_bytes FROM session_policy')" = 4194304 ]
# Restarting the policy process keeps the same quota object and usage, not a new block.
policy sync >/dev/null
[ "$(db 'SELECT used_bytes FROM session_policy')" = 4194304 ]
[ "$(policy get "$owner" | cut -d'|' -f5)" = 0 ]
# Changing limits settles unused reservation; no data disappears on a normal edit.
policy save "$owner" "$future" 1024 0 0 >/dev/null
[ "$(db 'SELECT used_bytes FROM session_policy')" = 0 ]
policy sync >/dev/null
ip link set lo up
ip addr add 192.0.2.71/32 dev lo
# Exercise the exact generated customer chain using local test output. No VM NIC.
nft "add chain inet $table test_output { type filter hook output priority -3; policy accept; }"
nft "add rule inet $table test_output ip daddr 192.0.2.71 jump customer"
bounded_ping -c 1 -W 1 -s 100 192.0.2.71 >/dev/null
warm=$(policy get "$owner" | cut -d'|' -f5)
[ "$warm" -gt 0 ]
[ "$warm" -lt 1024 ]
policy sync >/dev/null
[ "$(policy get "$owner" | cut -d'|' -f5)" = "$warm" ]
# UDP packets to a closed local port still traverse the quota chain.
for n in 1 2 3 4;do bounded_ping -c 1 -W 1 -s 600 192.0.2.71 >/dev/null 2>&1 || true;done
used=$(policy get "$owner" | cut -d'|' -f5)
[ "$used" = 1024 ]
if policy check "$owner";then exit 1;fi
[ -z "$(policy sync)" ]
# Reset is explicit, logged, and preserves purchased time.
before=$(db 'SELECT until_at FROM session')
policy reset "$owner" >/dev/null
[ "$(db 'SELECT until_at FROM session')" = "$before" ]
policy sync | grep -q "$owner"
[ "$(policy get "$owner" | cut -d'|' -f5)" = 0 ]
# Loss of kernel state cannot refund the last reserved block.
nft delete table inet "$table"
policy sync >/dev/null
[ "$(policy get "$owner" | cut -d'|' -f5)" = 1024 ]
if policy check "$owner";then exit 1;fi
# An expired deadline blocks active and paused sessions, independently of time.
policy save "$owner" "$future" 0 0 0 >/dev/null
db "UPDATE session_policy SET valid_until=unixepoch()-1;"
[ -z "$(policy sync)" ]
if policy check "$owner";then exit 1;fi
db 'UPDATE session SET paused=600,until_at=0;'
if policy check "$owner";then exit 1;fi
if policy save "$owner" 1 0 0 0;then exit 1;fi
if policy save "$owner" "$future" 100000000000000 0 0;then exit 1;fi
[ "$(db 'SELECT count(*) FROM session_policy_log')" = 4 ]
# Exercise the directional limiter with real local packets and a kernel counter.
db 'UPDATE session SET until_at=unixepoch()+600,paused=0;'
policy save "$owner" "$future" 0 16 1 >/dev/null
policy sync >/dev/null
nft "add chain inet $table test_output { type filter hook output priority -3; policy accept; }"
nft "add rule inet $table test_output ip daddr 192.0.2.71 jump customer"
nft add counter inet "$table" admitted
nft add counter inet "$table" offered
nft insert rule inet "$table" test_output counter name offered
nft add rule inet "$table" customer counter name admitted
packet_pids=''
for n in $(seq 1 80);do ping -c 1 -W 1 -s 1000 192.0.2.71 >/dev/null 2>&1 & packet_pids="$packet_pids $!";done
sleep 2
for packet_pid in $packet_pids;do kill "$packet_pid" 2>/dev/null || true;wait "$packet_pid" 2>/dev/null || true;done
bytes=$(nft -j list counter inet "$table" admitted | jsonfilter -e '@.nftables[*].counter.bytes')
[ "$bytes" -gt 0 ]
[ "$bytes" -lt 100000 ]
offered=$(nft -j list counter inet "$table" offered | jsonfilter -e '@.nftables[*].counter.bytes')
[ "$offered" -gt "$bytes" ]
echo DIRECTIONAL_KERNEL_LIMIT_PASSED
mkdir -p "$BP_DATA/web/roles";echo viewer > "$BP_DATA/web/roles/limited"
if REMOTE_USER=limited sh "$BP_HOME/access-policy" session-policy-save;then exit 1;fi
REMOTE_USER=limited sh "$BP_HOME/access-policy" session-policy-list
# Failed durable reservations must never produce an allowance or authorization.
policy save "$owner" "$future" 8388608 0 0 >/dev/null
policy reset "$owner" >/dev/null
db "CREATE TRIGGER fail_reserve BEFORE UPDATE OF used_bytes ON session_policy BEGIN SELECT RAISE(ABORT,'injected storage failure');END;"
if policy sync > /tmp/failed-policy-auth;then exit 1;fi
[ ! -s /tmp/failed-policy-auth ]
if nft list table inet "$table" >/dev/null 2>&1;then exit 1;fi
db 'DROP TRIGGER fail_reserve;'
policy sync >/dev/null
# Pausing normally refunds the unused reservation, rather than charging it.
db 'UPDATE session SET paused=600,until_at=0;'
policy sync >/dev/null
[ "$(db 'SELECT used_bytes FROM session_policy')" = 0 ]
db 'UPDATE session SET paused=0,until_at=unixepoch()+600;'
policy sync >/dev/null
# Simulate a recycled neighbor mapping, keeping all packets inside the VM.
mkdir -p /tmp/recycled-ip
cat > /tmp/recycled-ip/ip <<'IP'
#!/bin/sh
if [ "$1" = neigh ];then echo '192.0.2.71 dev lo lladdr 02:00:00:00:00:72 REACHABLE';else exec /sbin/ip "$@";fi
IP
chmod +x /tmp/recycled-ip/ip
[ -z "$(PATH=/tmp/recycled-ip:$PATH policy sync)" ]
if nft list table inet "$table" >/dev/null 2>&1;then exit 1;fi
policy sync >/dev/null
nft delete table inet "$table"
touch /etc/config/network
uci set network.bpn200=interface;uci set network.bpn200.device=br-bpv200
uci set network.bpn200.ipaddr=10.20.1.1;uci set network.bpn200.blaze_subnet=1;uci commit network
db "UPDATE session SET ip='10.20.1.51';"
policy sync >/dev/null
nft list table inet "$table" | grep -q 'iifname "br-bpv200"'
nft list table inet "$table" | grep -q 'oifname "br-bpv200"'
nft list table inet "$table" | grep -q 'quota name "allowance"'
reserved_before=$(db 'SELECT used_bytes FROM session_policy')
policy sync >/dev/null
[ "$(db 'SELECT used_bytes FROM session_policy')" = "$reserved_before" ]
nft delete table inet "$table"
uci delete network.bpn200;uci commit network
echo DEDICATED_SUBNET_QUOTA_BEFORE_ARP_PASSED
echo SESSION_POLICY_KERNEL_TESTS_PASSED
