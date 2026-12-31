# Lab.20: per-vendo VLAN and USB recognition

Per-vendo customer VLAN bindings use reviewed native UCI changes with 120-second rollback. The server checks the customer MAC against the guest bridge forwarding database before opening a purchase. Bound controllers reject unknown, ambiguous or wrong-link customers; display filtering is not the only safeguard. Existing credit and pending receipts retain their accounting behavior. Removing a bound VLAN is refused. Changing a binding during an active purchase is refused. Lite/Full installer supplies OpenWrt ip-bridge; UltraLight does not add that dependency.

VLAN trunks share the existing guest subnet. This is controller selection by ingress, not separate DHCP subnets or complete inter-vendo Layer-2 isolation. Hybrid standalone Ethernet/WAN tagging preserves its untagged upstream configuration. Already VLAN-filtered bridges retain existing untagged/PVID assignments. Conversion of unfiltered shared bridges and legacy switches remains in native OpenWrt; no automatic conversion or physical single-port interoperability is claimed.

Preview test passed: wrong-VLAN purchase rejection, matching VLAN purchase and credit, persistent binding and review/apply/confirm. Native test results are in Network-Tests.log when supplied with the delivery. Hardware forwarding remains untested.

Read-only inspection of 192.168.68.59 verified Xiaomi Mi Router 3 Pro, OpenWrt 25.12.2, kernel 6.12.74. The second check reported Blaze lab.19. USB host controllers exist, but no peripheral VID/PID or ttyUSB/ttyACM node was available. Kernel logs show descriptor/address failures (-71) and inability to enumerate. No modules were installed, serial ports opened, RTS/DTR toggled, router settings changed, or firmware flashed. The owner confirmed USB-to-RS232, not TTL.

The supplied diagram is a modem-control pulse arrangement. Existing USB serial support uses Blaze POLL/COIN/ACK data messages; raw DSR pulses are not that protocol. A verified modem-line driver/electrical interface and a successfully enumerating adapter are still required before physical coin acceptance. The new admin USB diagnostic panel reports recognition without touching control pins. Do not treat this release as verified direct-RS232 coin support.

References: Linux USB error documentation https://www.kernel.org/doc/html/latest/driver-api/usb/error-codes.html ; modem control API https://www.man7.org/linux/man-pages/man2/TIOCMGET.2const.html ; OpenWrt ip-bridge package source https://git.openwrt.org/openwrt/openwrt/tree/?path=package%2Fnetwork%2Futils%2Fiproute2%2FMakefile .
