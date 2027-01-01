# Lab.23 EW71 and network administration

## Delivered functions

Network overview → Inspect network path reads storage, addresses, bridge membership, VLAN configuration, interface packet/error counters, DHCP policy, SSID/network associations and UART reservations. Export report downloads the same data. It excludes credentials and customer leases. The report describes current state; it does not certify isolation or automatically change topology. The offline preview reports its saved simulated network, clearly marked as such.

Native VLAN review rejects a DSA CPU conduit (for example eth0 behind lan1/lan2 ports). Those interfaces are excluded from trunk selection and direct-LAN binding. Use a VLAN-filtered bridge and its actual cable ports. Backend validation also rejects a forged request; hiding a choice alone is insufficient. Existing invalid configurations are not silently rewritten.

## Physical observations and changes

The owner's EW71 at 192.168.68.61 authenticated as COMFAST CF-EW71 v2, OpenWrt 25.12.2, ath79/generic. It had 8,820 KiB writable storage free and a 16 MiB flash layout. The writable upper directory contained about 28 KiB of files; no disposable package/cache payload justified deletion. Removing packages baked into SquashFS does not recover their read-only storage. No packages were removed or installed.

The Ruijie at 192.168.68.50 was read only. Its design uses separate management and guest bridges above a VLAN-filtered physical bridge. The EW71 initially attached both SSIDs to the base bridge despite referring to VLAN child interfaces. After saving a private network/wireless/DHCP/firewall archive on the development PC, the EW71 was corrected to:

- br-lan: eth0 and eth1, native untagged VLAN 1, tagged VLAN 20.
- br-admin: br-lan.1 and the existing management SSID; DHCP management address remains 192.168.68.61.
- br-vendo: br-lan.20 and test vendo 1; no local DHCP server or routed guest address.

Changes were applied with a 120-second rollback worker and kept after verifying both SSID bridge memberships, management access and gateway reachability. The Ruijie was not changed. The EW71 persistent AP correction remains. A private pre-change archive is retained outside Git.

The R3P at 192.168.68.59 still runs lab.21. Its saved VLAN 13 targets eth0 (DSA conduit) and has no carrier. It had no VLAN 20 server attachment. A temporary runtime-only bptest20 device tagged VLAN 20 over br-lan and joined the existing guest bridge. No UCI/server configuration was saved.

The Windows laptop physically joined test vendo 1 on the EW71, obtained 12.6.20.97/24 from the R3P, and fetched http://12.6.20.1/ with HTTP 200. The R3P bridge learned the laptop MAC through bptest20; counters recorded 420 received and 170 transmitted packets without reported errors at capture time. Untagged EW71 management remained available. The Ethernet internet connection was preserved. No coin credit, paid internet, throughput, VLAN isolation or separate per-vendo DHCP test is claimed.

After the test, bptest20 and the temporary Windows WLAN profile were removed; Wi-Fi returned to its original disconnected state. Thus test vendo 1 still tags VLAN 20, but needs a matching persistent R3P guest trunk configured before it supplies guest DHCP again. This test proves the physical AP/tagged-link path, not deployment of the lab.23 configuration workflow.

## Lite and controller eligibility

The EW71 is a Lite candidate based on its flash and available storage. Required missing packages still need checking/installation when deployment resumes; this session did not install Blaze. The discovered /dev/ttyS0 is the active system console; other ttyS nodes report unknown UART hardware. Raw RX/TX coin control is not enabled or claimed. Preserve console ownership until a verified alternate board mapping is available. ESP mode remains the practical independent controller option.

Experiments.zip contains smartfi-comfast-ew71-hybrid-prod-2.6.41.bin. Its plain filesystem was inspected in the prior serial work. The readable control scripts and compiled configuration names do not establish safe stock-EW71 RX/TX pulse wiring, polarity or console reassignment. No manufacturer code/binary was installed, executed or copied into Blaze.

## Validation and recovery

Browser tests cover report refresh/download, DSA-choice omission and backend rejection, existing VLAN/SSID review/apply/confirm, rollback and responsive layout. A network-isolated Linux VM checks packaged UCI edits and rollback with a DSA fixture. Installer embedded-resource hashes are checked against all three packages and unchanged ESP assets. Physical architecture execution of Blaze on the EW71 remains pending.

For EW71 recovery, restore only etc/config/network from ew71-before23.tgz and reload networking while locally connected. The archive also preserves wireless, DHCP and firewall files; those three were not changed. Do not restore another router's files. Router software installation and ESP flashing remain paused.
