# Lab.21 — vendo subnets and hybrid bridges

Router installation and ESP flashing were not performed. This build is for laboratory evaluation; physical DHCP leases, AP tagging and uninterrupted WAN operation still need the owner's dedicated test setup.

## Separate customer subnets

1. In **VLANs & external APs**, add a **PisoWiFi guest trunk** with the VLAN ID and cable ports used by the external AP. Apply and confirm.
2. In **Sub-vendos → Vendo DHCP subnet**, select that VLAN and a private gateway ending in `.1`, for example `10.20.1.1`. Apply and confirm. The server creates a separate `/24`, DHCP addresses `.50`–`.199`, and one-hour leases. Repeat with a different non-overlapping subnet for another vendo.
3. In **Per-vendo customer VLAN**, bind the coin slot to its VLAN. The ESP can retain its current Wi-Fi/server connection; this setting identifies the customers eligible to use that coin slot.
4. Configure the external AP to tag its customer SSID with that VLAN. Disable the AP's own DHCP server for that customer network. A local Wi-Fi SSID can instead be bound to the new `bpn<ID>` network.

The same form changes an existing managed subnet. Renew customer leases afterward. Configured networks and live routes are checked for overlap, including wider LAN masks. Changing subnets or preparing a hybrid bridge is refused during an active coin purchase. New purchases wait while a reviewed network change is awaiting confirmation. Existing credit, validity and quota usage are preserved.

The paid-access gate, domain rules, session transfer and bandwidth/quota policies recognize all managed guest interfaces. Routed traffic between guest subnets is blocked; separate DHCP networks are not a substitute for wireless client isolation within one AP/SSID. Each subnet's HTTP gateway reaches the shared customer portal. HTTPS uses the primary gateway's existing certificate; additional gateway IPs are not added to its certificate.

## Hybrid LAN / WAN

External AP connections are available on wired-only devices and devices with internal Wi-Fi. A VLAN-aware AP uses tagged traffic; an ordinary untagged AP stays on the existing native network. VLAN IDs are tags, not automatic AP discovery.

- A standalone physical WAN device can already carry untagged upstream internet plus tagged guest VLANs.
- For an existing unfiltered LAN/WAN bridge, use **Prepare hybrid LAN / WAN bridge** first. Select a native VLAN ID, review, apply, reconnect, and confirm within 120 seconds.
- Existing physical ports remain untagged/PVID members of the native VLAN. Existing logical LAN/WAN interfaces keep their addresses, protocol, DHCP settings and Wi-Fi bindings through a separate native bridge. Add tagged guest VLANs only after confirming this conversion.
- On a VLAN-filtered bridge, select the cable ports that should carry each guest VLAN, including a WAN port if it is a member. Existing untagged membership is retained.

Blaze does not start an extra untagged DHCP server on the WAN. The existing native LAN/upstream determines untagged DHCP. A single-port board requires a VLAN-capable AP/switch topology that keeps tagged guests separate from the upstream network. Legacy switch layouts, existing custom VLAN children and custom physical firewall/DHCP bridge references require native OpenWrt configuration rather than an automatic conversion.

Network, wireless, Blaze binding, DHCP and firewall files participate in compare-before-apply and rollback. Reload failure, explicit rollback, timeout or boot recovery restores the affected files. Confirmed native hybrid LAN/WAN conversions are retained on product uninstall, because removing their native bridge would disconnect the existing network. Managed guest VLANs, their DHCP sections and guest firewall zone are removed. Pre-install backups and recent network snapshots remain available for deliberate restoration.

## Offline preview

The preview includes a filtered `br-lan`, an unfiltered `br-uplink`, and standalone WAN examples. It saves subnet/gateway/DHCP models, tagged/native membership, per-vendo bindings and confirmation state in browser storage. Review, confirm, explicit rollback and timeout recovery work locally. It does not serve DHCP or send VLAN traffic.

Lite and Full contain the network editor. UltraLight contains the shared multi-interface accounting/firewall behavior but keeps its compact UI without these network forms. Required OpenWrt dependencies and actual free space still determine whether UltraLight fits; the archive size is not the installed footprint.

## Verification

- Native OpenWrt UCI/SQLite tests in an isolated VM: two distinct guest DHCP networks, edits, overlap rejection, active-purchase protection, controller selection, DHCP/firewall cleanup, preserved native WAN/LAN addresses and Wi-Fi binding, rollback and recovery. Network reload and discovered physical ports are fixtures; this does not claim a physical bridge or DHCP lease test.
- Linux nftables tests: generated multi-subnet captive DNAT, guest interface membership, source-subnet guards, domain filtering and deny-by-default guard accepted by the kernel. Existing domain blocking tests exercise real packets within the isolated VM.
- Session policy tests: data quotas, direction-specific bandwidth, durable reservations, expiry, restart handling and new-subnet selection before ARP discovery. Lost kernel quota state is conservatively charged rather than refunded.
- Browser tests: subnet creation/edit, overlap rejection, persistence, rollback, native/tagged bridge controls, vendo purchase restrictions, WAN/Wi-Fi regression and mobile layout.
- Windows installer resources: embedded UltraLight/Lite/Full archives, unchanged ESP firmware/source and flashing utility match their delivered files. Flash utility version check only; no serial port opened.

The ESP remains the lab.11 firmware. Raw DSR/RTS pulse operation for USB-to-RS232 remains unimplemented; no claim of physical RS232 coin support is made by this release.
