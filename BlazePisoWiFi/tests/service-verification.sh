#!/bin/sh
set -eu
mkdir -p /tmp/verify-bin /etc/config /etc/blazepiso/web/12.6.20.1
touch /etc/config/network
uci set network.bpz=interface
uci set network.bpz.ipaddr=12.6.20.1
uci commit network
printf fixture > /etc/blazepiso/web/12.6.20.1/server.crt
cat > /tmp/verify-bin/nft <<'EOF'
#!/bin/sh
if [ "$2" = chain ];then
 [ "${CASE:-}" != chain ] || exit 1
 if [ "${CASE:-}" = legacy ];then echo 'ip daddr 12.6.20.1 tcp dport 80 redirect to :8088';exit;fi
 echo 'iifname @guest_links ip daddr @portal_addresses tcp dport 80 dnat ip to 12.6.20.1:8088'
 [ "${CASE:-}" = https-rule ] || echo 'iifname @guest_links ip daddr @portal_addresses tcp dport 443 dnat ip to 12.6.20.1:8448'
else
 [ "${CASE:-}" != address ] || exit 0
 echo 'elements = { 12.6.20.1 }'
fi
exit 0
EOF
cat > /tmp/verify-bin/wget <<'EOF'
#!/bin/sh
case "$*:" in *8088* ) [ "${CASE:-}" != portal ];; *8488* ) [ "${CASE:-}" != admin ];; *)exit 1;;esac
EOF
cat > /tmp/verify-bin/openssl <<'EOF'
#!/bin/sh
cat >/dev/null
case "${CASE:-}" in tls)exit 1;;public)printf 'HTTP/1.1 200 OK\r\n';;*)printf 'HTTP/1.1 401 Unauthorized\r\n';;esac
EOF
chmod +x /tmp/verify-bin/*
export PATH=/tmp/verify-bin:$PATH
sh /usr/lib/blazepiso/check-web
for CASE in chain legacy https-rule address portal admin tls public;do
 export CASE
 if sh /usr/lib/blazepiso/check-web >/tmp/check-result 2>&1;then echo "Unexpected verification success: $CASE";exit 1;fi
 grep -q 'Verification failed:' /tmp/check-result
 echo "PASS rejects $CASE"
done
echo VERIFIER_DNAT_ENDPOINT_TLS_FAILURE_TESTS_PASSED
