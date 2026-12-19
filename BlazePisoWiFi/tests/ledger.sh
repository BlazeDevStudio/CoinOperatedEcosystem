#!/bin/sh
set -eu
BP_DATA=$(mktemp -d /tmp/blazepiso-test.XXXXXX)
export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. /usr/lib/blazepiso/common
sqlite3 "$DB" < "$BP_HOME/schema.sql" >/dev/null
db "INSERT INTO slot(id,mode) VALUES('test','esp');"
owner=02:00:00:00:00:01
target=$(new_window test "$owner" 192.0.2.10);hex32 "$target"
[ -z "$(new_window test 02:00:00:00:00:02 192.0.2.11)" ]
nonce=1234567890abcdef
if commit_event test "$nonce" "$target" 3 gpio >/dev/null;then exit 1;fi
db "UPDATE slot SET until_at=0 WHERE id='test'"
next=$(new_window test 02:00:00:00:00:02 192.0.2.11)
[ "$target" != "$next" ]
commit_event test "$nonce" "$target" 3 esp > "$BP_DATA/a" & a=$!
commit_event test "$nonce" "$target" 3 esp > "$BP_DATA/b" & b=$!
wait "$a";wait "$b";cmp "$BP_DATA/a" "$BP_DATA/b"
[ "$(db 'SELECT count(*),sum(cents),sum(seconds) FROM receipt')" = '1|300|1800' ]
[ "$(db 'SELECT owner FROM session')" = "$owner" ]
[ "$(db 'SELECT target FROM slot')" = "$next" ]
if commit_event test "$nonce" "$target" 2 esp >/dev/null;then exit 1;fi
if commit_event test "$nonce" "$next" 3 esp >/dev/null;then exit 1;fi
if commit_event test ffffffffffffffff "$target" 3 esp >/dev/null;then exit 1;fi
db "CREATE TRIGGER injected BEFORE UPDATE ON session BEGIN SELECT RAISE(ABORT,'injected storage error'); END;"
db "INSERT INTO session VALUES('02:00:00:00:00:02','192.0.2.11',0,0)"
if commit_event test 1111111111111111 "$next" 2 esp 2>/dev/null;then exit 1;fi
[ "$(db 'SELECT count(*) FROM receipt')" = 1 ]
db 'DROP TRIGGER injected;'
commit_event test 1111111111111111 "$next" 2 esp >/dev/null
[ "$(db 'PRAGMA integrity_check')" = ok ]
echo 'PASS concurrent retry, mode binding, immutable result, delayed delivery to original owner, payload conflict, rollback and recovery'
