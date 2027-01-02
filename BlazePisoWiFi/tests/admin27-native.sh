#!/bin/sh
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
lib=/usr/lib/blazepiso
mkdir -p /etc/blazepiso/remote /etc/config
sh "$lib/apply-schema" /etc/blazepiso/ledger.db "$lib/schema.sql"
sqlite3 /etc/blazepiso/ledger.db "INSERT OR IGNORE INTO slot(id,mode) VALUES('test','esp');"
sh "$lib/scheduler" save lamp lamp_on 08:05 test
grep -q '^05 08 .*test.lamp' /etc/crontabs/root
if sh "$lib/scheduler" save bad reboot '25:00' -;then exit 1;fi
sh "$lib/scheduler" delete lamp
! grep -q 'test.lamp' /etc/crontabs/root
sh "$lib/admin-operations" session-manage allow 02:00:00:00:00:01 1
[ "$(sqlite3 /etc/blazepiso/ledger.db "SELECT action FROM mac_policy")" = allow ]
sh "$lib/admin-operations" session-manage block 02:00:00:00:00:01 1
[ "$(sqlite3 /etc/blazepiso/ledger.db "SELECT action FROM mac_policy")" = block ]
sh "$lib/admin-operations" voucher-batch 600 10 3 > /tmp/codes
[ "$(wc -l < /tmp/codes)" = 10 ]
awk -F '|' 'length($1)!=3 {exit 1}' /tmp/codes
sh "$lib/slot-delete" test
[ "$(sqlite3 /etc/blazepiso/ledger.db "SELECT count(*) FROM slot WHERE id='test'")" = 0 ]
# nft syntax validation uses the actual gate, stopping before the policy loop.
cat > /etc/config/blazepiso <<'EOF'
config blazepiso 'main'
 option guest 'lo'
 option upstream 'eth0'
EOF
cat > /etc/config/network <<'EOF'
config interface 'bpz'
 option ipaddr '12.6.20.1'
EOF
sed '/^while :; do/,$d' "$lib/gate" > /tmp/gate-init
sh /tmp/gate-init
nft list set inet blazepiso allowed_ips
nft list set inet blazepiso mac_allow
echo ADMIN27_NATIVE_TESTS_PASSED
