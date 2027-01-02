#!/bin/sh
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
lib=/usr/lib/blazepiso;data=/etc/blazepiso
. "$lib/common"
mkdir -p "$data/remote" /etc/crontabs /tmp/scheduler-bin
sh "$lib/apply-schema" "$DB" "$lib/schema.sql" >/dev/null
printf '#!/bin/sh\necho "$1" >> /tmp/cron-calls\n[ "$1" != reload ] || [ ! -f /tmp/cron-reload-fail ] || exit 1\nexit 0\n' > /etc/init.d/cron;chmod +x /etc/init.d/cron
printf '#!/bin/sh\necho "$1" >> /tmp/blaze-calls\nexit 0\n' > /etc/init.d/blazepiso;chmod +x /etc/init.d/blazepiso
printf '5 4 * * * echo foreign-job\n' > /etc/crontabs/root
cat > /tmp/scheduler-bin/date <<'EOF'
#!/bin/sh
if [ "$1" = '+%Y-%m-%d|%H:%M|%Z' ];then cat /tmp/scheduler-clock;else exec /bin/date "$@";fi
EOF
cat > /tmp/scheduler-bin/ip <<'EOF'
#!/bin/sh
cat /tmp/scheduler-neighbors
EOF
chmod +x /tmp/scheduler-bin/*;export PATH=/tmp/scheduler-bin:$PATH
echo '2027-01-04|07:00|UTC' > /tmp/scheduler-clock
cat > /tmp/scheduler-neighbors <<'EOF'
192.0.2.21 dev lo lladdr 02:00:00:00:00:21 REACHABLE
192.0.2.21 dev lo lladdr 02:00:00:00:00:21 REACHABLE
192.0.2.22 dev lo lladdr 02:00:00:00:00:22 REACHABLE
192.0.2.23 dev lo lladdr 02:00:00:00:00:23 REACHABLE
192.0.2.24 dev lo lladdr 02:00:00:00:00:24 REACHABLE
192.0.2.25 dev lo lladdr 02:00:00:00:00:25 REACHABLE
192.0.2.26 dev lo lladdr 02:00:00:00:00:26 REACHABLE
192.0.2.27 dev lo lladdr 02:00:00:00:00:27 STALE
EOF
db "INSERT INTO slot(id,mode) VALUES('slot1','esp'),('busy','esp');INSERT INTO session VALUES('02:00:00:00:00:22','192.0.2.22',0,600);
 INSERT INTO mac_policy VALUES('02:00:00:00:00:23','block','admin',unixepoch());
 INSERT INTO session_policy(owner,quota_bytes,used_bytes) VALUES('02:00:00:00:00:24',100,100);
 INSERT INTO session_policy(owner,valid_until) VALUES('02:00:00:00:00:25',1);
 UPDATE slot SET owner='02:00:00:00:00:26',until_at=unixepoch()+3600 WHERE id='busy';"
sched(){ sh "$lib/scheduler" "$@"; }
sched save daily-free free_time 07:00 all:300
grep -q 'foreign-job' /etc/crontabs/root
grep -q '00 07 .*scheduler run daily-free' /etc/crontabs/root
sched run daily-free
[ "$(db 'SELECT count(*) FROM operator_adjustment')" = 2 ]
[ "$(db "SELECT paused FROM session WHERE owner='02:00:00:00:00:22'")" = 900 ]
[ "$(db 'SELECT count(*) FROM receipt')" = 0 ]
sched run daily-free;sched refresh;sched save daily-free free_time 07:00 all:600;sched run daily-free
[ "$(db 'SELECT count(*) FROM operator_adjustment')" = 2 ]
touch /tmp/cron-reload-fail
if sched save daily-free free_time 07:00 all:900;then exit 1;fi
[ "$(db "SELECT argument FROM schedule WHERE id='daily-free'")" = all:600 ]
rm /tmp/cron-reload-fail
sched disable daily-free
if sched run daily-free;then exit 1;fi
sched enable daily-free
echo '2027-01-05|07:00|UTC' > /tmp/scheduler-clock;sched run daily-free
[ "$(db "SELECT paused FROM session WHERE owner='02:00:00:00:00:22'")" = 1500 ]
if sched save invalid set_rate 07:00 default:1.2:100;then exit 1;fi
sched save later free_time 08:00 all:300
if sched run later;then exit 1;fi
# Failed SQL writes cannot retain either gift or daily dedupe record.
sched save failed-free free_time 07:00 all:60
db "CREATE TRIGGER fail_gift BEFORE INSERT ON operator_adjustment BEGIN SELECT RAISE(ABORT,'fixture write failure');END;"
if sched run failed-free;then exit 1;fi
[ "$(db "SELECT count(*) FROM schedule_run WHERE id='failed-free'")" = 0 ]
db 'DROP TRIGGER fail_gift';sched run failed-free
[ "$(db "SELECT count(*) FROM schedule_run WHERE id='failed-free'")" = 1 ]
# Concurrent cron/UI attempts still make a single committed gift batch.
sched save concurrent free_time 07:00 all:60
before_count=$(db 'SELECT count(*) FROM operator_adjustment')
sched run concurrent & first=$!
sched run concurrent & second=$!
wait "$first";wait "$second"
[ "$(db 'SELECT count(*) FROM operator_adjustment')" = "$((before_count+2))" ]
# Price changes preserve the open purchase and apply to future purchases.
purchase=$(new_window slot1 02:00:00:00:00:98 192.0.2.98 multi)
target=$(db 'SELECT target FROM slot WHERE id="slot1"')
sched save promo set_rate 07:00 default:120:50;sched run promo
[ "$(db 'SELECT seconds||"|"||cents FROM rate')" = '120|50' ]
commit_event slot1 abcdef0123456789 "$target" 3 esp >/dev/null
[ "$(db 'SELECT seconds||"|"||cents FROM receipt')" = '1800|300' ]
sched save slot-price set_rate 07:00 slot1:900:25;sched run slot-price
[ "$(db 'SELECT seconds||"|"||cents FROM slot_rate')" = '900|25' ]
if sched save conflicting set_rate 07:00 slot1:100:100;then exit 1;fi
sched disable slot-price
sched save station-back reset_rate 07:00 slot1;sched run station-back
[ "$(db 'SELECT count(*) FROM slot_rate')" = 0 ]
# Controller scope uses the existing ingress validator rather than browser input.
uci set blazepiso.vendo_slot1=vendo;uci set blazepiso.vendo_slot1.vlan=20
touch /etc/config/network
uci set network.bpv20=device;uci set network.bpv20.blaze_role=guest;uci set network.bpv20.ifname=trunk;uci commit
printf '#!/bin/sh\necho "02:00:00:00:00:21 dev trunk.20 master lo"\necho "02:00:00:00:00:22 dev trunk.30 master lo"\n' > /tmp/scheduler-bin/bridge;chmod +x /tmp/scheduler-bin/bridge
sched save scoped free_time 07:00 slot1:60;sched run scoped
[ "$(db "SELECT affected FROM schedule_run WHERE id='scoped'")" = 1 ]
sched save firewall-job firewall 07:00 -;sched run firewall-job;sched run firewall-job
sleep 3
[ "$(grep -c restart /tmp/blaze-calls)" = 1 ]
! grep -q '/gate ' /etc/crontabs/root
mkdir -p "$data/web/roles";echo viewer > "$data/web/roles/reader"
if REMOTE_USER=reader sh "$lib/access-policy" scheduler-run;then exit 1;fi
echo SCHEDULER_FINANCIAL_DEDUPE_AND_PRICE_TESTS_PASSED

# The installer's framed stdin must never execute the supplied password text.
mkdir -p /tmp/password-frame;cd /tmp/password-frame
IFS= read -r bootstrap < /installer-test-input
expected=$bootstrap
cat /installer-test-input | (
 IFS= read -r bootstrap
 tar xzf -
 sha256sum -c MANIFEST.sha256 >/dev/null
 printf '%s\n' "$bootstrap" | BP_HOME="$PWD/payload" BP_DATA="$PWD/account-data" sh bootstrap-admin
)
BP_HOME="$PWD/payload" BP_DATA="$PWD/account-data" sh payload/accounts initialize
hash=$(awk -F: '$1=="/admin"{print $3}' account-data/web/realm)
salt=$(printf '%s' "$hash" | cut -d '$' -f3)
actual=$(printf '%s\n' "$expected" | openssl passwd -6 -salt "$salt" -stdin)
[ "$hash" = "$actual" ]
[ ! -f /tmp/blaze-injected ] && [ ! -f account-data/web/password ]
before=$(sha256sum account-data/web/realm)
printf 'a different SSH fixture\n' | BP_HOME="$PWD/payload" BP_DATA="$PWD/account-data" sh bootstrap-admin
BP_HOME="$PWD/payload" BP_DATA="$PWD/account-data" sh payload/accounts initialize
[ "$before" = "$(sha256sum account-data/web/realm)" ]
echo INSTALLER_SSH_PASSWORD_BOOTSTRAP_TESTS_PASSED
