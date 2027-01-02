#!/bin/sh
# Run only in the isolated disposable OpenWrt VM, never on a physical router.
set -eu
[ "${BP_TEST_VM:-}" = 1 ] || exit 1
mkdir -p /tmp/offline-test/bin
cd /tmp/offline-test
cp /offline-helper install.sh
printf 'DISTRIB_RELEASE=25.12.2\nDISTRIB_ARCH=mips_24kc\n' > /etc/openwrt_release
printf '25.12.2 mips_24kc apk\n' > profile
printf 'missing|1|100|base/missing.apk|unused\n' > sizes.tsv
printf 'libc\n' > inventory
cat > bin/apk <<'EOF'
#!/bin/sh
echo "$*" >> /tmp/offline-test/calls
case "$1" in
 info)cat /tmp/offline-test/inventory;;
 verify)[ ! -f /tmp/offline-test/untrusted ];;
 *)
  case " $* " in *' --no-network '*) ;;*)exit 1;;esac
  case " $* " in
   *' --simulate '*)
    [ ! -f /tmp/offline-test/solver-failure ] || exit 1
    if [ -f /tmp/offline-test/upgrade ];then echo '(1/1) Upgrading libc (1 -> 2)';else echo '(1/1) Installing missing (1)';fi;;
   *)touch /tmp/offline-test/installed;;
  esac;;
esac
EOF
chmod +x bin/apk
export PATH="$PWD/bin:$PATH"
manifest(){ sha256sum profile sizes.tsv install.sh > SHA256SUMS; }
refuse(){ if sh install.sh "$1";then echo 'Unexpected acceptance';exit 1;fi;[ ! -f installed ]; }
manifest
[ "$(sh install.sh estimate)" = 100 ]
sh install.sh check
[ ! -f installed ]
touch untrusted;refuse check;rm untrusted
touch solver-failure;refuse install;rm solver-failure
touch upgrade;refuse install;rm upgrade
: > inventory;refuse estimate
printf 'libc\nmissing\n' > inventory
[ "$(sh install.sh estimate)" = 0 ]
printf 'libc\n' > inventory
printf '24.10.1 mips_24kc apk\n' > profile;manifest;refuse install
printf '25.12.2 mipsel_24kc apk\n' > profile;manifest;refuse install
printf '25.12.2 mips_24kc apk\n' > profile;manifest
printf 'changed\n' >> sizes.tsv;refuse install
printf 'missing|1|100|base/missing.apk|unused\n' > sizes.tsv;manifest
refuse invalid
sh install.sh install
[ -f installed ]
echo OFFLINE_DEPENDENCY_GUARDS_TESTS_PASSED
