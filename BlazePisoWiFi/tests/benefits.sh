#!/bin/sh
set -eu
export BP_HOME=${1:-/usr/lib/blazepiso}
BP_DATA=$(mktemp -d);export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. "$BP_HOME/common"
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
mkdir -p "$BP_DATA/web" "$BP_DATA/keys" /tmp/blazepiso-webauth
echo test-realm > "$BP_DATA/web/realm";cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
touch "$BP_DATA/admin.key"
printf '%064d' 0 > "$BP_DATA/keys/slot1"
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448 REQUEST_METHOD=POST CONTENT_TYPE=application/vnd.blazepiso.command REMOTE_ADDR=192.0.2.21
api(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/admin/cgi-bin/manage"; }
public(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/customer/cgi-bin/api"; }
db "INSERT INTO slot(id,mode) VALUES('slot1','esp')"
api 'bonus-save 500 300' | grep -q 'Promotion saved'
api 'bonus-save 1000 900' | grep -q 'Promotion saved'
revision=$(db 'SELECT revision FROM bonus_config')
api 'bonus-save 750 100' | grep -q '403 Forbidden'
[ "$(db 'SELECT revision FROM bonus_config')" = "$revision" ]
purchase=$(new_window slot1 02:00:00:00:00:21 192.0.2.21 multi)
ticket=$(db 'SELECT target FROM slot')
first=$(commit_event slot1 1500000000000001 "$ticket" 5 esp)
[ "$(db "SELECT awarded FROM purchase_bonus WHERE purchase='$purchase'")" = 300 ]
before=$(db 'SELECT until_at FROM session')
[ "$(commit_event slot1 1500000000000001 "$ticket" 5 esp)" = "$first" ]
[ "$(db 'SELECT until_at FROM session')" = "$before" ]
api 'bonus-save 1000 1200' | grep -q 'Promotion saved'
ticket=$(db 'SELECT target FROM slot')
# A failed bonus write must roll back the receipt AND base credit, then retry once.
db "CREATE TRIGGER reject_bonus BEFORE UPDATE ON purchase_bonus BEGIN SELECT RAISE(ABORT,'test storage failure');END;"
if commit_event slot1 1500000000000002 "$ticket" 5 esp 2>/dev/null;then exit 1;fi
[ "$(db 'SELECT count(*) FROM receipt')" = 1 ]
[ "$(db 'SELECT until_at FROM session')" = "$before" ]
db 'DROP TRIGGER reject_bonus'
commit_event slot1 1500000000000002 "$ticket" 5 esp >/dev/null
[ "$(db "SELECT awarded FROM purchase_bonus WHERE purchase='$purchase'")" = 900 ]
[ "$(db 'SELECT until_at FROM session')" = "$((before+3600))" ]
ticket=$(db 'SELECT target FROM slot')
public "finish $purchase" | grep -qx Done
# Pending authenticated receipt can arrive after Done and still belongs to this purchase.
commit_event slot1 1500000000000003 "$ticket" 10 esp >/dev/null
public "collection-progress $purchase" | grep -q '|20|2000|12900|closed'
[ "$(db 'SELECT sum(cents),sum(seconds) FROM receipt')" = '2000|12000' ]
api bonus-log | grep -q '|2000|900'
db 'UPDATE collection SET closed=unixepoch()-10'
next=$(new_window slot1 02:00:00:00:00:21 192.0.2.21 multi)
ticket=$(db 'SELECT target FROM slot')
commit_event slot1 1500000000000004 "$ticket" 10 esp >/dev/null
[ "$(db "SELECT awarded FROM purchase_bonus WHERE purchase='$next'")" = 1200 ]
public "finish $next" >/dev/null
api 'bonus-delete 500' | grep -q 'Promotion saved'
api 'bonus-delete 1000' | grep -q 'Promotion saved'
[ "$(db "SELECT awarded FROM purchase_bonus WHERE purchase='$purchase'")" = 900 ]
api 'bonus-save 500 300' >/dev/null
sh "$BP_HOME/backup" > "$BP_DATA/backup64"
encoded=$(tr -d '\n' < "$BP_DATA/backup64")
snapshot=$(db 'SELECT count(*)||":"||sum(cents)||":"||sum(seconds) FROM receipt')
response=$(api "restore-review $encoded");printf '%s\n' "$response" | grep -q 'Validated settings backup'
token=$(printf '%s\n' "$response" | tail -n+5 | head -n1);hex32 "$token"
api 'bonus-save 1000 900' >/dev/null
api "restore-apply $token" | grep -q '403 Forbidden'
response=$(api "restore-review $encoded");token=$(printf '%s\n' "$response" | tail -n+5 | head -n1)
api "restore-apply $token" | grep -q 'Existing receipts and session balances preserved'
if new_window slot1 02:00:00:00:00:21 192.0.2.21 multi;then exit 1;fi
sleep 3
[ "$(db 'SELECT count(*)||":"||sum(cents)||":"||sum(seconds) FROM receipt')" = "$snapshot" ]
[ "$(db 'SELECT count(*) FROM bonus_rule WHERE revision=(SELECT revision FROM bonus_config)')" = 1 ]
api "restore-apply $token" | grep -q '403 Forbidden'
api 'restore-review e30=' | grep -q '403 Forbidden'
heartbeat slot1;health_before=$(cat /tmp/blazepiso-health/slot1)
sh "$BP_HOME/configure-driver" slot1 esp | grep -q 'mapping already current'
[ "$(cat /tmp/blazepiso-health/slot1)" = "$health_before" ]
# A malformed late archive member must fail before changing rates or portal files.
mkdir "$BP_DATA/bad-backup"
openssl base64 -d -in "$BP_DATA/backup64" > "$BP_DATA/good.tgz"
tar -xzf "$BP_DATA/good.tgz" -C "$BP_DATA/bad-backup"
printf '180|200\n' > "$BP_DATA/bad-backup/rate"
printf 'invalid bandwidth\n' > "$BP_DATA/bad-backup/bandwidth"
cp "$BP_HOME/default-theme.json" "$BP_DATA/bad-backup/portal.json"
tar -czf "$BP_DATA/bad.tgz" -C "$BP_DATA/bad-backup" rate slots keys drivers coin-idle slot-rates customer-names controller-names voucher-plans bonus-tiers bandwidth portal.json
before=$(db 'SELECT seconds,cents FROM rate')
if sh "$BP_HOME/restore" < "$BP_DATA/bad.tgz" >/dev/null 2>&1;then exit 1;fi
[ "$(db 'SELECT seconds,cents FROM rate')" = "$before" ]
[ ! -f "$BP_DATA/portal.json" ]
host=$(uci -q get system.@system[0].hostname)
api 'system-action restart wrong-name' | grep -q '403 Forbidden'
api 'system-action --worker 1' | grep -q '403 Forbidden'
db 'UPDATE collection SET closed=unixepoch()-10'
pending=$(new_window slot1 02:00:00:00:00:21 192.0.2.21 multi)
api "system-action reboot $host" | grep -q '403 Forbidden'
public "finish $pending" >/dev/null
api "system-action restart $host" | grep -q 'Request queued'
if new_window slot1 02:00:00:00:00:21 192.0.2.21 multi;then exit 1;fi
sleep 3
api system-action-log | grep -q 'Restart command completed'
api "system-action reboot $host" | grep -q 'Request queued'
sleep 3
[ "$(cat /tmp/test-reboot)" = requested ]
mkdir -p "$BP_DATA/web/roles";echo viewer > "$BP_DATA/web/roles/admin"
for op in 'bonus-save 100 10' "restore-review $encoded" 'restore-apply aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' "system-action restart $host";do api "$op" | grep -q '403 Forbidden';done
api bonus-list | grep -q '500|300'
[ "$(db 'PRAGMA integrity_check')" = ok ]
echo 'PASS bonus tier snapshots, retry/rollback, late settlement, separate sales, browser restore review, stale-review rejection and preserved credit'
