#!/bin/sh
# Run only in a disposable native VM; never on an owner router.
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
export BP_HOME=${1:-/usr/lib/blazepiso}
BP_DATA=$(mktemp -d);export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. "$BP_HOME/common"
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
mkdir -p "$BP_DATA/web/roles" "$BP_DATA/keys" /tmp/blazepiso-webauth "$BP_DATA/bin"
echo test-realm > "$BP_DATA/web/realm";cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
touch "$BP_DATA/admin.key";printf '%064d' 0 > "$BP_DATA/keys/slot1"
printf '%s\n' '#!/bin/sh' 'echo "192.0.2.21 dev lo lladdr 02:00:00:00:00:21 REACHABLE"' > "$BP_DATA/bin/ip"
chmod +x "$BP_DATA/bin/ip";export PATH="$BP_DATA/bin:$PATH"
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448 REQUEST_METHOD=POST CONTENT_TYPE=application/vnd.blazepiso.command REMOTE_ADDR=192.0.2.21
api(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/admin/cgi-bin/manage"; }
public(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$BP_HOME/customer/cgi-bin/api"; }
owner=02:00:00:00:00:21
db "INSERT INTO slot(id,mode) VALUES('slot1','esp')"
api 'bonus-save 500 300 3600' | grep -q 'Promotion saved'
api 'bonus-save 1000 900 7200' | grep -q 'Promotion saved'
purchase=$(new_window slot1 "$owner" "$REMOTE_ADDR" multi)
ticket=$(db 'SELECT target FROM slot')
commit_event slot1 1800000000000001 "$ticket" 5 esp >/dev/null
started=$(db "SELECT started FROM purchase_terms WHERE purchase='$purchase'")
[ "$(db 'SELECT valid_until FROM session_policy')" = "$((started+3600))" ]
api 'bonus-save 1000 1200 10800' >/dev/null
ticket=$(db 'SELECT target FROM slot')
before=$(db 'SELECT until_at FROM session')
db "CREATE TRIGGER fail_bonus_validity BEFORE INSERT ON access_grant WHEN NEW.id LIKE 'bonus:%' BEGIN SELECT RAISE(ABORT,'injected validity write failure');END;"
if commit_event slot1 1800000000000002 "$ticket" 5 esp 2>/dev/null;then exit 1;fi
[ "$(db 'SELECT until_at FROM session')" = "$before" ]
[ "$(db 'SELECT count(*) FROM receipt')" = 1 ]
db 'DROP TRIGGER fail_bonus_validity'
commit_event slot1 1800000000000002 "$ticket" 5 esp >/dev/null
commit_event slot1 1800000000000002 "$ticket" 5 esp >/dev/null
[ "$(db 'SELECT valid_until FROM session_policy')" = "$((started+7200))" ]
[ "$(db 'SELECT count(*) FROM access_grant')" = 2 ]
ticket=$(db 'SELECT target FROM slot');public "finish $purchase" >/dev/null
commit_event slot1 1800000000000003 "$ticket" 1 esp >/dev/null
[ "$(db 'SELECT valid_until FROM session_policy')" = "$((started+7200))" ]
api 'bonus-save 1500 1200 3600' | grep -q '403 Forbidden'
api bonus-list | grep -qx '1000|1200|10800'
api bonus-log | grep -q "|900|$((started+7200))"
sh "$BP_HOME/backup" | openssl base64 -d > "$BP_DATA/settings.tgz"
api 'bonus-delete 1000' >/dev/null
BP_DEFER_RESTART=1 sh "$BP_HOME/restore" < "$BP_DATA/settings.tgz" >/dev/null
api bonus-list | grep -qx '1000|1200|10800'
# A settings review must also detect edits to newly added purchase terms.
encoded=$(openssl base64 -A -in "$BP_DATA/settings.tgz")
response=$(api "restore-review $encoded")
token=$(printf '%s\n' "$response" | tail -n+5 | head -n1);hex32 "$token"
api 'coin-terms-save default 86400 0' >/dev/null
api "restore-apply $token" | grep -q 'settings changed'
response=$(api "restore-review $encoded")
token=$(printf '%s\n' "$response" | tail -n+5 | head -n1);hex32 "$token"
api 'bonus-save 1000 1200 14400' >/dev/null
api "restore-apply $token" | grep -q 'settings changed'
# Administrative changes are recorded, failed/denied calls are distinguishable.
api 'rate 600 100' | grep -qx Saved
[ "$(db 'SELECT action,state FROM admin_audit ORDER BY seq DESC LIMIT 1')" = 'rate|completed' ]
api 'rate invalid 100' | grep -q '403 Forbidden'
[ "$(db 'SELECT state FROM admin_audit ORDER BY seq DESC LIMIT 1')" = denied ]
echo viewer > "$BP_DATA/web/roles/viewer"
REMOTE_USER=viewer api 'rate 120 100' | grep -q '403 Forbidden'
[ "$(db 'SELECT actor,state FROM admin_audit ORDER BY seq DESC LIMIT 1')" = 'viewer|denied' ]
secret=DO_NOT_STORE_THIS_PASSWORD
body=$(printf 'accounts edit\n%s\nadmin\nadmin\n%s\nend' "$secret" "$secret")
api "$body" | grep -q '403 Forbidden'
[ "$(db 'SELECT action FROM admin_audit ORDER BY seq DESC LIMIT 1')" = accounts-edit ]
if sqlite3 "$DB" .dump | grep -q "$secret";then exit 1;fi
# Synthetic local realm only; verify successful Accounts subprocess outcomes too.
hash=$(printf '%s\n' 'Audit-fixture-password-123' | openssl passwd -6 -stdin)
printf '/admin:admin:%s\n/cgi-bin/manage:admin:%s\n' "$hash" "$hash" > "$BP_DATA/web/realm"
cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
body=$(printf 'accounts add\nAudit-fixture-password-123\noperator2\noperator2\nAudit-fixture-newpass-123\nend')
api "$body" | grep -qx Saved
[ "$(db 'SELECT action,state FROM admin_audit ORDER BY seq DESC LIMIT 1')" = 'accounts-add|completed' ]
cp "$BP_DATA/web/realm" /tmp/blazepiso-webauth/active
body=$(printf 'accounts role\nAudit-fixture-password-123\noperator2\noperator2\nviewer\nend')
api "$body" | grep -q 'role updated'
[ "$(db 'SELECT action,state FROM admin_audit ORDER BY seq DESC LIMIT 1')" = 'accounts-role|completed' ]
if sqlite3 "$DB" .dump | grep -q 'Audit-fixture-';then exit 1;fi
REMOTE_USER=viewer api admin-audit | grep -q '|rate|denied'
db "WITH RECURSIVE n(x) AS(VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<510) INSERT INTO admin_audit(stamp,actor,action,state) SELECT unixepoch(),'fixture','rate','completed' FROM n;"
api 'rate 600 100' >/dev/null
[ "$(db 'SELECT count(*) FROM admin_audit')" = 500 ]
db "CREATE TRIGGER fail_audit BEFORE INSERT ON admin_audit BEGIN SELECT RAISE(ABORT,'injected storage failure');END;"
api 'rate 120 100' | grep -q 'Could not record'
[ "$(db 'SELECT seconds FROM rate')" = 600 ]
db 'DROP TRIGGER fail_audit'
# Real UCI updates, local service fixtures: never change the host or a router.
cat > /etc/config/system <<'CFG'
config system
 option hostname 'BlazeTest'
 option timezone 'UTC0'
 option zonename 'UTC'
config timeserver 'ntp'
 option enabled '1'
 list server '0.openwrt.pool.ntp.org'
CFG
for service in system sysntpd;do printf '#!/bin/sh\nexit 0\n' > "/etc/init.d/$service";chmod +x "/etc/init.d/$service";done
api system-zones | grep -q '^America/New_York|'
[ "$(sh "$BP_HOME/system-settings" zones | wc -l)" -gt 400 ]
response=$(api 'system-save BlazeLab America/New_York 1 time.cloudflare.com,time.google.com');printf '%s\n' "$response"
printf '%s' "$response" | grep -q 'settings saved' || { sh -x "$BP_HOME/system-settings" save BlazeLab America/New_York 1 time.cloudflare.com,time.google.com;exit 1; }
[ "$(uci get system.@system[0].zonename)" = America/New_York ]
[ "$(uci get system.@system[0].timezone)" = 'EST5EDT,M3.2.0,M11.1.0' ]
[ "$(uci get system.ntp.server)" = 'time.cloudflare.com time.google.com' ]
[ "$(TZ="$(uci get system.@system[0].timezone)" date -d '2027-01-15 12:00:00' +%z)" = -0500 ]
[ "$(TZ="$(uci get system.@system[0].timezone)" date -d '2027-07-15 12:00:00' +%z)" = -0400 ]
sha256sum /etc/config/system > "$BP_DATA/system.sha"
api 'system-save Changed Invalid/Zone 1 -' | grep -q '403 Forbidden'
api 'system-save Changed UTC 1 a,,b' | grep -q '403 Forbidden'
api 'system-save Changed UTC 1 999.0.0.1' | grep -q '403 Forbidden'
sha256sum -c "$BP_DATA/system.sha"
printf '#!/bin/sh\nexit 1\n' > /etc/init.d/sysntpd
api 'system-save Changed Asia/Manila 0 replacement.example' | grep -q 'Previous system settings restored'
sha256sum -c "$BP_DATA/system.sha"
echo 'PASS bonus validity snapshots/rollback/late receipts, audit outcomes/privacy/retention/failure, named zones, NTP validation and native UCI rollback'
