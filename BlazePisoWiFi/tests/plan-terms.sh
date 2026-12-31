#!/bin/sh
# Disposable VM only: exercises packaged APIs, receipt transactions and recovery.
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
export BP_HOME=${1:-/usr/lib/blazepiso}
BP_DATA=$(mktemp -d);export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. "$BP_HOME/common"
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
mkdir -p "$BP_DATA/web" "$BP_DATA/keys" /tmp/blazepiso-webauth "$BP_DATA/bin"
echo test-realm > "$BP_DATA/web/realm";cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
touch "$BP_DATA/admin.key";printf '%064d' 0 > "$BP_DATA/keys/slot1"
printf '%s\n' '#!/bin/sh' 'echo "192.0.2.21 dev lo lladdr 02:00:00:00:00:21 REACHABLE"' > "$BP_DATA/bin/ip"
chmod +x "$BP_DATA/bin/ip";export PATH="$BP_DATA/bin:$PATH"
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448 REQUEST_METHOD=POST CONTENT_TYPE=application/vnd.blazepiso.command REMOTE_ADDR=192.0.2.21
api(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/admin/cgi-bin/manage"; }
public(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/customer/cgi-bin/api"; }
owner=02:00:00:00:00:21
db "INSERT INTO slot(id,mode) VALUES('slot1','esp')"
api 'coin-terms-save default 3600 1048576' | grep -q 'Purchase terms saved'
api 'coin-terms-save slot1 1800 2097152' | grep -q 'Purchase terms saved'
api coin-terms | grep -qx 'slot1|1800|2097152|1'
api 'coin-terms-reset slot1' >/dev/null
api coin-terms | grep -qx 'slot1|3600|1048576|0'
api 'coin-terms-save default 3600 1073741825' | grep -q '403 Forbidden'
purchase=$(new_window slot1 "$owner" "$REMOTE_ADDR" multi);hex32 "$purchase"
api 'coin-terms-save default 7200 2097152' >/dev/null
public offers | grep -qx 'slot1|slot1|600|100|3600|1048576'
ticket=$(db 'SELECT target FROM slot')
first=$(commit_event slot1 1700000000000001 "$ticket" 5 esp)
deadline=$(db 'SELECT valid_until FROM session_policy')
[ "$(db "SELECT valid_until-started FROM session_policy,purchase_terms WHERE purchase='$purchase'")" = 3600 ]
[ "$(db 'SELECT quota_bytes FROM session_policy')" = 5242880 ]
[ "$(commit_event slot1 1700000000000001 "$ticket" 5 esp)" = "$first" ]
[ "$(db 'SELECT count(*) FROM access_grant')" = 1 ]
before=$(db 'SELECT until_at FROM session')
ticket=$(db 'SELECT target FROM slot')
db "CREATE TRIGGER reject_terms BEFORE INSERT ON access_grant BEGIN SELECT RAISE(ABORT,'test full storage');END;"
if commit_event slot1 1700000000000002 "$ticket" 5 esp 2>/dev/null;then exit 1;fi
[ "$(db 'SELECT count(*) FROM receipt')" = 1 ]
[ "$(db 'SELECT until_at FROM session')" = "$before" ]
db 'DROP TRIGGER reject_terms'
commit_event slot1 1700000000000002 "$ticket" 5 esp >/dev/null
[ "$(db 'SELECT valid_until FROM session_policy')" = "$deadline" ]
[ "$(db 'SELECT quota_bytes FROM session_policy')" = 10485760 ]
ticket=$(db 'SELECT target FROM slot')
public "finish $purchase" | grep -qx Done
commit_event slot1 1700000000000003 "$ticket" 10 esp >/dev/null
[ "$(db 'SELECT quota_bytes FROM session_policy')" = 20971520 ]
[ "$(db 'SELECT valid_until FROM session_policy')" = "$deadline" ]
sh "$BP_HOME/apply-schema" "$DB" "$BP_HOME/schema.sql" >/dev/null
[ "$(db 'SELECT sum(quota) FROM access_grant')" = 20971520 ]
db 'UPDATE collection SET closed=unixepoch()-10;UPDATE session_policy SET valid_until=unixepoch()-1,used_bytes=quota_bytes;'
if sh "$BP_HOME/session-policy" check "$owner" >/dev/null 2>&1;then exit 1;fi
purchase=$(new_window slot1 "$owner" "$REMOTE_ADDR" multi);hex32 "$purchase"
ticket=$(db 'SELECT target FROM slot');commit_event slot1 1700000000000004 "$ticket" 1 esp >/dev/null
[ "$(db 'SELECT quota_bytes-used_bytes FROM session_policy')" = 2097152 ]
sh "$BP_HOME/session-policy" check "$owner"
public "finish $purchase" >/dev/null
api 'voucher-plan-save Day 600 7 100 86400 3145728' | grep -q 'template saved'
api 'voucher-plan-issue Day 1' >/dev/null
code=$(db 'SELECT code FROM voucher');hex32 "$code"
api 'voucher-plan-save Day 1200 1 500 172800 6291456' >/dev/null
api 'voucher-plan-delete Day' >/dev/null
[ "$(db 'SELECT validity,quota FROM voucher_terms')" = '86400|3145728' ]
before=$(db 'SELECT quota_bytes FROM session_policy')
db "CREATE TRIGGER reject_voucher_terms BEFORE INSERT ON access_grant BEGIN SELECT RAISE(ABORT,'test voucher rollback');END;"
public "redeem $code" | grep -q '403 Forbidden'
[ "$(db 'SELECT used IS NULL FROM voucher')" = 1 ]
db 'DROP TRIGGER reject_voucher_terms'
public "redeem $code" | grep -qx Credited
[ "$(db 'SELECT quota_bytes FROM session_policy')" = "$((before+3145728))" ]
validity=$(db "SELECT valid_until-stamp FROM access_grant WHERE id='voucher:$code'")
[ "$validity" = 86400 ]
public "redeem $code" | grep -q '403 Forbidden'
[ "$(db "SELECT count(*) FROM access_grant WHERE id='voucher:$code'")" = 1 ]
api 'voucher-plan-save Keep 600 7 100 1800 1048576' >/dev/null
sh "$BP_HOME/backup" | openssl base64 -d > "$BP_DATA/settings.tgz"
db 'DELETE FROM rate_terms;DELETE FROM voucher_plan_terms;'
BP_DEFER_RESTART=1 sh "$BP_HOME/restore" < "$BP_DATA/settings.tgz" | grep -q 'preserved'
[ "$(db 'SELECT validity,quota FROM rate_terms')" = '7200|2097152' ]
[ "$(db 'SELECT validity,quota FROM voucher_plan_terms')" = '1800|1048576' ]
[ "$(db 'SELECT count(*) FROM receipt')" = 4 ]
sh "$BP_HOME/apply-schema" "$BP_DATA/ultra.db" "$BP_HOME/schema.sql" UltraLight >/dev/null
[ "$(sqlite3 "$BP_DATA/ultra.db" 'PRAGMA page_size')" = 1024 ]
[ "$(wc -c < "$BP_DATA/ultra.db")" -le 90112 ]
echo 'PASS coin and voucher terms, immutable snapshots, multi-coin grants, duplicate receipts, rollback, late receipt, exhausted top-up, restore and compact database'
