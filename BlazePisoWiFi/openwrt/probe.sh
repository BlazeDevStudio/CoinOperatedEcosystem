#!/bin/sh
set -eu
[ -f /etc/openwrt_release ] && [ "$(id -u)" = 0 ] || { echo 'Authenticated OpenWrt root required'; exit 1; }
. /etc/openwrt_release
echo "release=$DISTRIB_RELEASE"
echo "architecture=$(uname -m)"; echo "kernel=$(uname -r)"
echo "model=$(cat /tmp/sysinfo/model 2>/dev/null || echo unknown)"
pkg=none; command -v opkg >/dev/null && pkg=opkg; command -v apk >/dev/null && pkg=apk
echo "manager=$pkg"; echo "package_arch=${DISTRIB_ARCH:-unknown}"
w=/overlay; [ -d "$w" ] || w=/
echo "free_kib=$(df -Pk "$w" | awk 'END{print $4}')"
# Use the backing device or firmware partition when exposed. Record the whole
# partition map separately because flash partitions can overlap.
flash=0
for p in /sys/class/mtd/mtd*;do [ -r "$p/name" ] && [ "$(cat "$p/name")" = firmware ] && flash=$(( $(cat "$p/size") / 1024 ));done
for node in /sys/class/mtd/mtd*;do
 if [ -r "$node/offset" ] && [ -r "$node/size" ];then
  end=$(( ( $(cat "$node/offset") + $(cat "$node/size") ) / 1024 ))
  [ "$end" -le "$flash" ] || flash=$end
 fi
done
if [ "$flash" = 0 ];then
 device=$(awk '$2=="/" {print $1}' /proc/mounts); device=${device##*/}
 if [ -e "/sys/class/block/$device/partition" ];then device=$(basename "$(dirname "$(readlink -f "/sys/class/block/$device")")");fi
 [ ! -r "/sys/class/block/$device/size" ] || flash=$(( $(cat "/sys/class/block/$device/size") / 2 ))
fi
echo "flash_estimate_kib=$flash"; echo "ram_kib=$(awk '/MemTotal/{print $2}' /proc/meminfo)"
echo "interfaces=$(ls /sys/class/net | tr '\n' ' ')"
echo "radios=$(uci -q show wireless | sed -n 's/^wireless\.\([a-zA-Z0-9_]*\)=wifi-device$/\1/p' | tr '\n' ' ')"
echo "serial=$(ls /dev/ttyS* /dev/ttyUSB* /dev/ttyACM* /dev/ttyAMA* 2>/dev/null | tr '\n' ' ')"
echo "console=$(cat /sys/class/tty/console/active 2>/dev/null || true)"
echo "gpio=$(ls /dev/gpiochip* 2>/dev/null | tr '\n' ' ')"
echo "usb=$(ls /sys/bus/usb/devices 2>/dev/null | tr '\n' ' ')"
echo "modules=$(ls /sys/module | grep -E 'gpio|nft|serial|ch34|cp210|ftdi|usb' | tr '\n' ' ')"
echo "services=$(ls /etc/init.d | tr '\n' ' ')"
echo "dependencies=$(for x in sqlite3 openssl uhttpd flock nft fw4 fw3 tc gpiomon gpioinfo ubus;do command -v "$x" >/dev/null && printf '%s ' "$x";done)"
echo "ipv4=$(ip -4 -o addr show | awk '{print $2,$4}' | tr '\n' ';')"
echo "flash_map=$(cat /proc/mtd 2>/dev/null | tr '\n' ';' || true)"

echo "guest_address=$(uci -q get network.bpz.ipaddr || true)"
