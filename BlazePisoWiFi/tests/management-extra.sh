#!/bin/sh
# Run against a packaged payload in an isolated Linux/OpenWrt test environment.
set -eu
export BP_HOME=${1:-/usr/lib/blazepiso}
BP_DATA=$(mktemp -d);export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. "$BP_HOME/common"
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
mkdir -p "$BP_DATA/web" /tmp/blazepiso-webauth
printf '%s\n' 'LabOnly-pass123' > "$BP_DATA/web/password"
sh "$BP_HOME/accounts" initialize
cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
touch "$BP_DATA/admin.key"
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448 REQUEST_METHOD=POST CONTENT_TYPE=application/vnd.blazepiso.command REMOTE_ADDR=192.0.2.21
api(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/admin/cgi-bin/manage"; }
public(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/customer/cgi-bin/api"; }
acct(){ printf '%s\n' "$@" | sh "$BP_HOME/accounts"; }
db "INSERT INTO slot(id,mode) VALUES('slot1','esp'),('slot2','esp');"
api 'customer-label-save 02:00:00:00:00:21 416e61277320436166c3a9' | grep -q 'Display name saved'
api customer-labels | grep -q "Ana's Caf"
api 'customer-label-save invalid 41' | grep -q '403 Forbidden'
api 'customer-label-save 02:00:00:00:00:21 417c42' | grep -q '403 Forbidden'
api 'customer-label-save 02:00:00:00:00:21 410042' | grep -q '403 Forbidden'
api 'controller-label-save slot2 5570737461697273' | grep -q 'Display name saved'
api controller-labels | grep -q 'slot2|Upstairs'
api 'controller-label-save missing 41' | grep -q '403 Forbidden'

# An override is frozen for the entire collection, including later batch tickets.
api 'slot-rate-save slot1 90 200' | grep -q 'Controller rate saved'
purchase=$(new_window slot1 02:00:00:00:00:21 192.0.2.21 multi)
ticket=$(db "SELECT target FROM slot WHERE id='slot1'")
api 'slot-rate-save slot1 120 300' >/dev/null
api 'rate 700 100' >/dev/null
commit_event slot1 1000000000000001 "$ticket" 5 esp >/dev/null
next=$(db "SELECT target FROM slot WHERE id='slot1'")
commit_event slot1 1000000000000002 "$next" 10 esp >/dev/null
commit_event slot1 1000000000000002 "$next" 10 esp >/dev/null
[ "$(db 'SELECT count(*),sum(seconds),sum(cents) FROM receipt')" = '2|1350|3000' ]
public offers | grep -q 'slot1|slot1|90|200'
public "finish $purchase" | grep -qx Done
db 'UPDATE collection SET closed=unixepoch()-10'
purchase=$(new_window slot1 02:00:00:00:00:21 192.0.2.21 multi)
[ "$(db "SELECT seconds,cents FROM slot WHERE id='slot1'")" = '120|300' ]
api 'slot-rate-reset slot1' >/dev/null
public "finish $purchase" >/dev/null
db 'UPDATE collection SET closed=unixepoch()-10'
new_window slot1 02:00:00:00:00:21 192.0.2.21 multi >/dev/null
[ "$(db "SELECT seconds,cents FROM slot WHERE id='slot1'")" = '700|100' ]
api 'slot-rate-save slot1 0 100' | grep -q '403 Forbidden'
api 'session-manage add 02:00:00:00:00:21 60' | grep -q '403 Forbidden'
purchase=$(db "SELECT id FROM collection WHERE slot='slot1'")
public "finish $purchase" | grep -qx Done

api 'voucher-plan-save Week 3600 7 500' | grep -q 'template saved'
api 'voucher-plan-issue Week 3' > /tmp/vouchers14
[ "$(db 'SELECT count(*) FROM voucher')" = 3 ]
[ "$(db 'SELECT count(*) FROM voucher_policy WHERE face_cents=500 AND expires>unixepoch()+6*86400')" = 3 ]
code=$(db 'SELECT code FROM voucher LIMIT 1')
deadline=$(db "SELECT expires FROM voucher_policy WHERE code='$code'")
api "voucher-policy-save $code keep 600 1" | grep -q 'policy saved'
[ "$(db "SELECT expires FROM voucher_policy WHERE code='$code'")" = "$deadline" ]
before=$(db 'SELECT sum(until_at+paused) FROM session')
public "redeem $code" | grep -q '403 Forbidden'
[ "$(db 'SELECT sum(until_at+paused) FROM session')" = "$before" ]
api "voucher-policy-save $code 1 600 0" >/dev/null
db "UPDATE voucher_policy SET expires=unixepoch()-1 WHERE code='$code'"
public "redeem $code" | grep -q '403 Forbidden'
api voucher-ledger | grep -q "$code|3600|Expired"
api "voucher-policy-save $code 0 600 0" >/dev/null
public "redeem $code" | grep -qx Credited
after=$(db 'SELECT sum(until_at+paused) FROM session')
public "redeem $code" | grep -q '403 Forbidden'
api "voucher-policy-save $code 1 500 1" | grep -q '403 Forbidden'
[ "$(db 'SELECT sum(until_at+paused) FROM session')" = "$after" ]
[ "$(db 'SELECT sum(cents) FROM receipt')" = 3000 ]
api 'voucher-plan-save Week 7200 1 1000' >/dev/null
api 'voucher-plan-delete Week' >/dev/null
[ "$(db 'SELECT count(*) FROM voucher WHERE seconds=3600')" = 3 ]
[ "$(db 'SELECT count(*) FROM voucher_policy WHERE face_cents=500')" = 2 ]

acct 'accounts add' LabOnly-pass123 cashier cashier Other-test123 end | grep -qx Saved
cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
acct 'accounts role' wrong cashier cashier viewer end | grep -q '403 Forbidden'
acct 'accounts role' LabOnly-pass123 admin admin viewer end | grep -q '403 Forbidden'
acct 'accounts role' LabOnly-pass123 cashier cashier viewer end | grep -q 'role updated'
REMOTE_USER=cashier
api whoami | grep -qx 'cashier|viewer'
api voucher-ledger | grep -q "$code|3600|Used"
for op in 'rate 100 100' 'accounts' 'backup-export' 'pair slot1' 'net-inventory' 'voucher 600' 'session-manage add 02:00:00:00:00:21 60' 'voucher-plan-issue Week 1';do api "$op" | grep -q '403 Forbidden';done
acct accounts | grep -q '403 Forbidden'
REMOTE_USER=admin
acct 'accounts role' LabOnly-pass123 cashier cashier operator end | grep -q 'role updated'
acct 'accounts edit' LabOnly-pass123 cashier renamed '' end | grep -q '403 Forbidden'
REMOTE_USER=cashier
api 'session-manage add 02:00:00:00:00:21 60' | grep -q 'Session updated'
api 'voucher-batch 600 2' | grep -q '|600|'
api 'customer-label-save 02:00:00:00:00:21 416e61' | grep -q 'Display name saved'
for op in 'rate 100 100' 'accounts role' 'backup-export' 'remote-save slot1' 'slot-rate-save slot1 90 200' 'voucher-plan-save Week 600 1 100';do api "$op" | grep -q '403 Forbidden';done
REMOTE_USER=admin
acct 'accounts role' LabOnly-pass123 cashier cashier admin end | grep -q 'role updated'
REMOTE_USER=cashier
api whoami | grep -qx 'cashier|admin'
api 'rate 600 100' | grep -qx Saved
REMOTE_USER=admin
acct 'accounts remove' LabOnly-pass123 cashier cashier '' end | grep -qx Saved
cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
[ ! -e "$BP_DATA/web/roles/cashier" ]
sh "$BP_HOME/apply-schema" "$DB" "$BP_HOME/schema.sql" >/dev/null
[ "$(db 'PRAGMA integrity_check')" = ok ]
[ "$(db 'SELECT count(*) FROM voucher')" = 5 ]
# Settings round trip must restore new metadata without restoring financial state.
mkdir -p "$BP_DATA/keys"
for slot in slot1 slot2;do printf '%064d' 0 > "$BP_DATA/keys/$slot";done
api 'slot-rate-save slot2 180 100' | grep -q 'Controller rate saved'
api 'voucher-plan-save Standard 600 7 100' | grep -q 'template saved'
sh "$BP_HOME/backup" | openssl base64 -d > "$BP_DATA/settings.tgz"
before=$(db 'SELECT count(*)||":"||sum(cents) FROM receipt')
db 'DELETE FROM slot_rate;DELETE FROM customer_label;DELETE FROM controller_label;DELETE FROM voucher_plan;'
sh "$BP_HOME/restore" < "$BP_DATA/settings.tgz" | grep -q 'Existing receipts and session balances preserved'
[ "$(db "SELECT seconds,cents FROM slot_rate WHERE slot='slot2'")" = '180|100' ]
[ "$(db "SELECT label FROM controller_label WHERE slot='slot2'")" = Upstairs ]
[ "$(db 'SELECT name FROM voucher_plan')" = Standard ]
[ "$(db 'SELECT count(*)||":"||sum(cents) FROM receipt')" = "$before" ]
[ "$(db 'SELECT count(*) FROM voucher WHERE used IS NOT NULL')" = 1 ]
echo 'PASS roles, current-password checks, names, per-slot rate snapshots, voucher templates, expiry, revocation and one-use credit'
