#!/bin/sh
set -eu
BP_DATA=$(mktemp -d /tmp/blaze-collection.XXXXXX)
export BP_DATA
trap 'rm -rf "$BP_DATA"' EXIT
. /usr/lib/blazepiso/common
sh "$BP_HOME/apply-schema" "$DB" "$BP_HOME/schema.sql" >/dev/null
db "INSERT INTO slot(id,mode) VALUES('slot1','esp')"
purchase=$(new_window slot1 02:00:00:00:00:21 192.0.2.21 multi)
hex32 "$purchase"
index=0
for count in 1 5 5 10;do
 index=$((index+1));nonce=$(printf '%016x' "$index")
 target=$(db "SELECT target FROM slot WHERE id='slot1'")
 first=$(commit_event slot1 "$nonce" "$target" "$count" esp)
 [ "$(commit_event slot1 "$nonce" "$target" "$count" esp)" = "$first" ]
done
[ "$(db 'SELECT count(*),sum(pulses),sum(cents),sum(seconds) FROM receipt')" = '4|21|2100|12600' ]
[ "$(db 'SELECT count(DISTINCT purchase) FROM collection_ticket')" = 1 ]
target=$(db "SELECT target FROM slot WHERE id='slot1'")
db "BEGIN IMMEDIATE;UPDATE slot SET target=NULL,until_at=0;UPDATE collection SET closed=unixepoch();COMMIT;"
commit_event slot1 0000000000000005 "$target" 5 esp >/dev/null
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 26 ]
[ -z "$(db 'SELECT target FROM slot')" ]
sh "$BP_HOME/apply-schema" "$DB" "$BP_HOME/schema.sql" >/dev/null
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 26 ]
[ "$(db 'PRAGMA integrity_check')" = ok ]
echo 'PASS multi-coin accumulation, duplicate retry, delayed final batch and persistent credit'
