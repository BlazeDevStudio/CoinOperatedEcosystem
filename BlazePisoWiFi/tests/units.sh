#!/bin/sh
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
lib=/usr/lib/blazepiso;data=/etc/blazepiso
mkdir -p "$data/web" /tmp/blazepiso-webauth /etc/config
sh "$lib/apply-schema" "$data/ledger.db" "$lib/schema.sql" >/dev/null
. "$lib/common"
echo realm > "$data/web/realm";cp "$data/web/realm" /tmp/blazepiso-webauth/active;touch "$data/admin.key"
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448 CONTENT_TYPE=application/vnd.blazepiso.command REQUEST_METHOD=POST
api(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$lib/admin/cgi-bin/manage"; }
saved(){ result=$(api "$1");! printf '%s' "$result" | grep -q '403 Forbidden'; }
db "INSERT INTO slot(id,mode) VALUES('slot1','esp');INSERT INTO session VALUES('02:00:00:00:00:21','192.0.2.21',unixepoch()+3600,0);"
# These are the exact commands captured from the packaged unit controls.
sqlite3 :memory: "SELECT value FROM json_each(readfile('/unit-commands'));" > /tmp/unit-commands
while IFS= read -r body;do saved "$body";done < /tmp/unit-commands
[ "$(db 'SELECT seconds||"|"||cents FROM rate')" = '91|101' ]
[ "$(db 'SELECT seconds||"|"||cents FROM slot_rate WHERE slot="slot1"')" = '900|50' ]
[ "$(db 'SELECT upload_kib||"|"||download_kib FROM session_policy')" = '244|1220' ]
saved 'bandwidth 1220 244'
nft list table inet blazepiso_bw | grep -q 'limit rate over 1220 kbytes/second'
nft list table inet blazepiso_bw | grep -q 'limit rate over 244 kbytes/second'
saved 'bandwidth 0 0'
! nft list table inet blazepiso_bw | grep -q 'limit rate over'
api 'rate 1.5 100' | grep -q '403 Forbidden'
api 'bandwidth 0.1 0' | grep -q '403 Forbidden'
saved 'rate 120 100';saved 'slot-rate-reset slot1'
owner=02:00:00:00:00:22
purchase=$(new_window slot1 "$owner" 192.0.2.22 multi)
target=$(db 'SELECT target FROM slot WHERE id="slot1"')
# Changing the default while coins are being inserted cannot alter this purchase.
saved 'rate 180 200'
commit_event slot1 abcdef0123456789 "$target" 5 esp >/dev/null
[ "$(db 'SELECT seconds||"|"||cents FROM receipt LIMIT 1')" = '600|500' ]
commit_event slot1 abcdef0123456789 "$target" 5 esp >/dev/null
[ "$(db 'SELECT count(*) FROM receipt')" = 1 ]
db 'UPDATE collection SET closed=unixepoch()-60;UPDATE slot SET target=NULL,until_at=0'
saved 'slot-rate-save slot1 900 50'
purchase=$(new_window slot1 "$owner" 192.0.2.22 multi)
target=$(db 'SELECT target FROM slot WHERE id="slot1"')
commit_event slot1 abcdef0123456790 "$target" 1 esp >/dev/null
[ "$(db 'SELECT sum(seconds)||"|"||sum(cents) FROM receipt')" = '1500|550' ]
echo UNITS_NATIVE_ACCOUNTING_AND_BANDWIDTH_TESTS_PASSED
