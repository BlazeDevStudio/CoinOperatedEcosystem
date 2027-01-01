#!/bin/sh
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
export BP_HOME=/usr/lib/blazepiso BP_DATA=/etc/blazepiso
mkdir -p "$BP_DATA/drivers" "$BP_DATA/serial/slot1" /etc/config
sqlite3 "$BP_DATA/ledger.db" < "$BP_HOME/schema.sql" >/dev/null
echo Full > "$BP_HOME/edition"
touch /etc/config/blazepiso
uci set blazepiso.main=blazepiso;uci set blazepiso.main.guest=lo;uci commit blazepiso
. "$BP_HOME/common"
db "INSERT INTO slot(id,mode) VALUES('slot1','usb');INSERT INTO rate_terms VALUES('default',3600,1048576);"
owner=02:00:00:00:00:21
purchase=$(new_window slot1 "$owner" 192.0.2.21 multi)
target=$(db "SELECT target FROM slot WHERE id='slot1'")
[ -n "$purchase" ] && hex32 "$target"
account(){ sh "$BP_HOME/serial-account" slot1 "$@"; }
# 1+5+5+10, multiple independently acknowledged batches, one open purchase.
i=1
for n in 1 5 5 10;do
 nonce=$(printf '%016x' "$i");account coin "$target" "$nonce" "$n" | grep -qx OK
 account coin "$target" "$nonce" "$n" | grep -qx OK
 i=$((i+1))
done
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 21 ]
[ "$(db 'SELECT count(*) FROM receipt')" = 4 ]
[ "$(db "SELECT target FROM slot WHERE id='slot1'")" = "$target" ]
[ "$(db 'SELECT quota_bytes FROM session_policy')" = 22020096 ]
if account coin "$target" 0000000000000001 2;then exit 1;fi
db "UPDATE slot SET until_at=unixepoch()+10 WHERE id='slot1'"
account poll "$target" 1111111111111111 21 >/dev/null
[ "$(db "SELECT until_at-unixepoch()>50 FROM slot WHERE id='slot1'")" = 1 ]
# Late recorded evidence keeps the original owner after portal Done/reassignment.
db "UPDATE collection SET closed=unixepoch();UPDATE slot SET target=NULL,until_at=0;"
account coin "$target" 0000000000000005 5 | grep -qx OK
[ "$(db "SELECT sum(pulses) FROM receipt WHERE owner='$owner'")" = 26 ]
# Journal replay after commit / before file removal cannot double credit.
printf '%s %s %s\n' "$target" 0000000000000005 5 > "$BP_DATA/serial/slot1/0000000000000005.pending"
echo 'hardware test not available' > "$BP_DATA/serial/slot1/fault"
if sh "$BP_HOME/serial-pulses" slot1 /dev/nonexistent dsr falling rts 1 keep 40 100;then exit 1;fi
[ ! -f "$BP_DATA/serial/slot1/0000000000000005.pending" ]
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 26 ]
rm "$BP_DATA/serial/slot1/fault"
# Injected storage error must not produce OK or grant time.
db "CREATE TRIGGER serial_storage_failure BEFORE INSERT ON receipt BEGIN SELECT RAISE(ABORT,'injected disk failure');END;"
if account coin "$target" 0000000000000006 10;then exit 1;fi
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 26 ]
db 'DROP TRIGGER serial_storage_failure;'
# A simulated modem provider drives the REAL event loop; backend remains real SQLite.
db 'UPDATE collection SET closed=unixepoch()-20;'
purchase=$(new_window slot1 "$owner" 192.0.2.21 multi)
/serial-lines-fixture slot1 /dev/null dsr falling rts 1 keep 40 100 "$BP_DATA/serial/slot1" > /tmp/serial-capture.log 2>&1 & capture=$!
sleep 11
kill -TERM "$capture";wait "$capture"
cat /tmp/serial-capture.log
# Drain any final durable batch as after a normal service restart.
for file in "$BP_DATA/serial/slot1"/*.ready "$BP_DATA/serial/slot1"/*.pending;do
 [ -f "$file" ] || continue;read -r t n c < "$file";account coin "$t" "$n" "$c" | grep -qx OK;rm "$file"
done
[ ! -e "$BP_DATA/serial/slot1/fault" ]
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 47 ]
"$BP_HOME/serial-lines" --selftest
db 'UPDATE slot SET target=NULL,until_at=0;UPDATE collection SET closed=unixepoch()-20;'
export BP_SERIAL_SYSFS=/tmp/serial-sysfs
mkdir -p "$BP_SERIAL_SYSFS/ttyUSB0/device" "$BP_SERIAL_SYSFS/ttyAMA1/device" /dev/pts
mount -t devpts devpts /dev/pts
mknod /dev/ttyUSB0 c 188 0
mknod /dev/ttyAMA1 c 204 65
sh "$BP_HOME/configure-driver" slot1 usb /dev/ttyUSB0 modem dsr falling rts 1 keep 40 400
[ "$(cat "$BP_DATA/drivers/slot1")" = 'usb /dev/ttyUSB0 modem dsr falling rts 1 keep 40 400' ]
if sh "$BP_HOME/configure-driver" slot1 usb /dev/ttyUSB0 modem dtr falling rts 1 keep 40 400;then exit 1;fi
if sh "$BP_HOME/configure-driver" slot1 serial /dev/ttyS0 9600;then exit 1;fi
if sh "$BP_HOME/configure-driver" slot2 usb /dev/ttyUSB0 9600;then exit 1;fi
sh "$BP_HOME/configure-driver" slot1 serial /dev/ttyAMA1 115200
[ "$(cat "$BP_DATA/drivers/slot1")" = 'serial /dev/ttyAMA1 115200' ]
sh "$BP_HOME/configure-driver" slot1 usb /dev/ttyUSB0 9600
# The pseudo-terminal changes identity from the synthetic character node.
rm "$BP_DATA/drivers/.slot1.identity"
purchase=$(new_window slot1 "$owner" 192.0.2.21 multi)
/serial-packet-fixture
[ "$(db 'SELECT sum(pulses) FROM receipt')" = 68 ]
mkdir -p "$BP_DATA/web/roles";echo viewer > "$BP_DATA/web/roles/readonly"
if REMOTE_USER=readonly sh "$BP_HOME/access-policy" serial-reset;then exit 1;fi
echo SERIAL_CAPTURE_CONTINUOUS_DURABLE_RETRY_TERMS_AND_FAILURE_PASSED
