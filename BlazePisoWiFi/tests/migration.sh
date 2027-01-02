#!/bin/sh
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
lib=/usr/lib/blazepiso;data=/etc/blazepiso
printf '#!/bin/sh\necho "$1" >> /tmp/migration-service\nexit 0\n' > /etc/init.d/blazepiso
chmod +x /etc/init.d/blazepiso
mkdir -p "$data/keys" "$data/web" "$data/serial" /etc/config
sh "$lib/apply-schema" "$data/ledger.db" "$lib/schema.sql" >/dev/null
sqlite3 "$data/ledger.db" "INSERT INTO receipt VALUES(1,'oldslot','nonce','target',5,'02:00:00:00:00:01','12.6.20.5',600,500,unixepoch());INSERT INTO session VALUES('02:00:00:00:00:02','12.6.20.6',0,333);INSERT INTO voucher VALUES('USED',600,'02:00:00:00:00:01');INSERT INTO voucher VALUES('NEW',900,NULL);INSERT INTO voucher_issue VALUES('NEW',unixepoch(),'batch');"
sqlite3 "$data/ledger.db" "INSERT INTO schedule_run VALUES('source-rule',date('now','localtime'),'free_time','all:300',unixepoch(),'applied',1,'admin')"
sh "$lib/migration" export > /tmp/move.json
sqlite3 :memory: "SELECT json_valid(readfile('/tmp/move.json'))" | grep -qx 1
if sh "$lib/migration" review < /tmp/move.json;then exit 1;fi
sqlite3 "$data/ledger.db" "INSERT INTO slot(id,mode,until_at) VALUES('busy','esp',unixepoch()+60)"
if sh "$lib/migration" export;then exit 1;fi
mv "$data/ledger.db" /tmp/source.db
sh "$lib/apply-schema" "$data/ledger.db" "$lib/schema.sql" >/dev/null
sqlite3 "$data/ledger.db" "INSERT INTO slot(id,mode) VALUES('destination','esp');"
sqlite3 "$data/ledger.db" "INSERT INTO schedule_run VALUES('destination-rule',date('now','localtime'),'set_rate','default:120:100',unixepoch(),'applied',1,'admin')"
echo local-key > "$data/keys/destination";echo local-account > "$data/web/realm"
if printf '{"format":"wrong"}' | sh "$lib/migration" review;then exit 1;fi
sqlite3 :memory: "SELECT json_set(readfile('/tmp/move.json'),'$.tables.session[0][3]',-5);" > /tmp/bad.json
if sh "$lib/migration" review < /tmp/bad.json;then exit 1;fi
mkdir -p /tmp/migration-low-space
printf '#!/bin/sh\necho "disk 100 100 0 100%% /etc/blazepiso"\n' > /tmp/migration-low-space/df;chmod +x /tmp/migration-low-space/df
if PATH=/tmp/migration-low-space:$PATH sh "$lib/migration" review < /tmp/move.json;then exit 1;fi
sh "$lib/migration" review < /tmp/move.json > /tmp/review
token=$(head -n1 /tmp/review)
test "${#token}" = 32
if sh "$lib/migration" apply "$token";then exit 1;fi
if REMOTE_USER=other sh "$lib/migration" apply "$token" SOURCE-OFF;then exit 1;fi
# A change after review cannot overwrite newly committed sales.
sqlite3 "$data/ledger.db" "INSERT INTO operator_adjustment VALUES(1,'02:00:00:00:00:03',1,'admin',unixepoch())"
if sh "$lib/migration" apply "$token" SOURCE-OFF;then exit 1;fi
sqlite3 "$data/ledger.db" 'DELETE FROM operator_adjustment'
sh "$lib/migration" apply "$token" SOURCE-OFF
for wait in $(seq 1 20);do grep -q '^completed' "$data/migration-status" && break;sleep 1;done
grep -q '^completed' "$data/migration-status" || { cat "$data/migration-worker.log";exit 1; }
[ "$(sqlite3 "$data/ledger.db" 'SELECT sum(cents) FROM receipt')" = 500 ]
[ "$(sqlite3 "$data/ledger.db" "SELECT paused FROM session WHERE owner='02:00:00:00:00:02'")" = 333 ]
[ "$(sqlite3 "$data/ledger.db" "SELECT count(*) FROM session WHERE paused>0 AND until_at=0 AND ip='0.0.0.0'")" = 2 ]
[ "$(sqlite3 "$data/ledger.db" 'SELECT count(*) FROM slot WHERE id="destination"')" = 1 ]
[ "$(cat "$data/keys/destination")" = local-key ]
[ "$(cat "$data/web/realm")" = local-account ]
[ "$(sqlite3 "$data/ledger.db" "SELECT used FROM voucher WHERE code='USED'")" = 02:00:00:00:00:01 ]
[ "$(sqlite3 "$data/ledger.db" 'PRAGMA integrity_check')" = ok ]
[ "$(sqlite3 "$data/ledger.db" 'SELECT count(*) FROM schedule_run')" = 2 ]
# Receipt identity survives; a duplicate cannot grant time on the new router.
before=$(sqlite3 "$data/ledger.db" 'SELECT sum(paused) FROM session')
if sqlite3 -bail "$data/ledger.db" "INSERT INTO receipt SELECT seq+10,slot,nonce,target,pulses,owner,ip,seconds,cents,stamp FROM receipt WHERE seq=1";then exit 1;fi
[ "$(sqlite3 "$data/ledger.db" 'SELECT sum(paused) FROM session')" = "$before" ]
if sh "$lib/migration" apply "$token" SOURCE-OFF;then exit 1;fi
[ -f "$data/ledger-before-migration.db" ]
mkdir -p "$data/web/roles";echo viewer > "$data/web/roles/reader"
if REMOTE_USER=reader sh "$lib/access-policy" migration-apply;then exit 1;fi
# The migrated unused short voucher is redeemable once through the real customer API.
mkdir -p /tmp/migration-bin
printf '#!/bin/sh\necho "192.0.2.21 dev lo lladdr 02:00:00:00:00:21 REACHABLE"\n' > /tmp/migration-bin/ip
chmod +x /tmp/migration-bin/ip
export PATH=/tmp/migration-bin:$PATH REQUEST_METHOD=POST REMOTE_ADDR=192.0.2.21
public(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$lib/customer/cgi-bin/api"; }
# A real returning customer must see and resume the imported credit on a new IP.
sed -i 's/00:21/00:01/' /tmp/migration-bin/ip
public status | grep -q '|1'
public resume | grep -qx Resumed
[ "$(sqlite3 "$data/ledger.db" "SELECT count(*) FROM session WHERE owner='02:00:00:00:00:01' AND ip='192.0.2.21' AND paused=0 AND until_at>unixepoch()")" = 1 ]
sed -i 's/00:01/00:21/' /tmp/migration-bin/ip
public 'redeem NEW' | grep -qx Credited
public 'redeem NEW' | grep -q '403 Forbidden'
mkdir -p /tmp/blazepiso-webauth
cp "$data/web/realm" /tmp/blazepiso-webauth/active
touch "$data/admin.key"
export REMOTE_USER=admin HTTPS=on SERVER_PORT=8448 CONTENT_TYPE=application/vnd.blazepiso.command
admin(){ printf '%s' "$1" | CONTENT_LENGTH=${#1} sh "$lib/admin/cgi-bin/manage"; }
admin 'migration-status' | grep -q '^completed'
admin 'vouchers all N 0' | grep -q 'NEW'
admin 'migration-export' | grep -q 'blaze-financial-v1'
sleep 3
echo MIGRATION_NATIVE_TESTS_PASSED
