# Network controls — lab.12

The WAN, Wi-Fi and VLAN pages use authenticated native OpenWrt UCI configuration. They are present in Lite and Full. The offline admin uses the same forms and a simulated configuration model; it cannot configure a router.

## Review, apply and recovery

1. Reload settings before editing. Select **Review** to validate and stage a change. This does not alter the active configuration. Passwords are omitted from the review and inventory.
2. Check the named interface, radio, ports and network binding. Select **Apply with rollback**. Changed configuration files are backed up privately under `/etc/blazepiso/network-change` before application.
3. Reconnect to the dashboard if necessary. Check management and the intended network, then select **Keep settings** within 120 seconds. **Restore previous settings** rolls back immediately. An unconfirmed change rolls back automatically. A boot recovery hook restores a pending change before normal network startup.

Do not edit the same network configuration through another tool during this confirmation window. Pending native UCI changes and changes made since review are rejected. Only affected configuration files are restored. The latest two confirmed and latest two rolled-back snapshots are retained as private root-only directories under `/etc/blazepiso`; they contain network credentials and must not be published. The normal PisoWiFi settings export remains focused on rates, controller settings and portal settings, not a full native-network export.

This uses a product-specific watchdog and boot-recovery hook. OpenWrt's native LuCI also documents an [apply/confirm/rollback workflow](https://openwrt.github.io/luci/jsapi/luci/uci/); Blaze does not require LuCI to be installed for these controls.

## WAN / Internet

Select a detected upstream interface, then DHCP, static IPv4 or PPPoE. Configure DNS servers, metric and MTU. Static settings validate the subnet and gateway and reject overlap with the PisoWiFi guest subnet. PPPoE appears only when its native packages are available; a real ISP login is still required. Blank PPPoE password retains an existing saved password. Changing the protocol updates Blaze's upstream device for paid-access enforcement.

The form preserves the existing underlying device, firewall zones, IPv6 configuration and other interfaces. An address or protocol change may move the management endpoint; use the unchanged LAN/guest management path to confirm when appropriate. Multi-WAN policy, upstream device reassignment and IPv6 editing remain in native OpenWrt.

## Wi-Fi access points

Create a `bpw_` profile or edit an existing AP. Choose a detected radio, bridge-backed network, SSID, Open or WPA2-Personal/AES, hidden/visible state and local wireless client isolation. Choose `bpz` for the paid guest network. Choose `bpn200`, for example, for the external-AP bridge of VLAN 200. No saved Wi-Fi password is returned to the browser. Blank password retains an existing WPA2 password; converting another security mode requires a new password.

The radio section controls enable/disable, automatic or detected channels and requested power from 0–30 dBm. OpenWrt's driver enforces regulatory/hardware power limits. Radio changes affect all SSIDs on that radio. DFS channel activation may exceed the confirmation window. Country, channel width, WPA3/enterprise security, mesh and Wi-Fi-as-WAN remain in native OpenWrt; existing configurations are preserved until explicitly edited. Removing profiles is restricted to profiles marked as created by Blaze.

## VLANs

The table shows existing native VLANs and Blaze-created VLANs. Add a new VLAN ID from 2–4094 on either:

- An existing VLAN-filtered DSA bridge, selecting its tagged trunk ports. Existing untagged/PVID memberships remain unchanged.
- A dedicated standalone Ethernet device, creating an 802.1Q child.

Enslaved ports, unfiltered existing bridges, conflicting VLAN IDs and unsupported legacy-switch creation are refused. Converting a bridge to VLAN filtering, editing native VLANs, assigning access/untagged ports and configuring legacy `swconfig` switches remain in native OpenWrt.

Choose one role:

- **Guest trunk:** adds the tagged child to the existing PisoWiFi guest bridge. It uses the same router accounting, DHCP and paid-access rules.
- **External AP bridge:** creates `bpn<ID>` on `br-bpv<ID>`, with protocol `none`, no local IP and no DHCP server. Bind an SSID to this network. A matching tagged upstream must supply DHCP and the PisoWiFi service.

A VLAN cannot be removed while an SSID still references its AP bridge. Removing a Blaze VLAN preserves other VLANs. Uninstallation removes product-owned added profiles and VLANs; edits to pre-existing native WAN/Wi-Fi profiles are retained. Rebind any native SSID that you explicitly pointed at a product network before uninstalling.

## Configured reference AP: 192.168.68.50

The owner-authorized test on the reference OpenWrt AP added:

| Item | Value |
| --- | --- |
| SSID | `Blaze-VLAN200-Test` (open) |
| Radio | `radio0`, 2.4 GHz |
| BSSID observed | `7A:85:C4:36:B9:38` |
| VLAN | 200 |
| Tagged ports | `wan`, `lan1`, `lan2` on `br-lan` |
| AP bridge | `br-bpv200`, port `br-lan.200` |
| Wi-Fi network | `bpn200`, protocol `none` |
| Management retained | `192.168.68.50/22`, gateway `192.168.68.1` |

The original VLAN 1, VLAN 10, six existing SSIDs, firewall and DHCP settings were compared before/after and preserved. The running Wi-Fi interface `phy0-ap3` was verified as a member of the new bridge. This proves the AP-side binding, not delivery through the cable, switch and PisoWiFi server.

### Owner's remaining test

1. Update the target PisoWiFi router through the new installer. No target-router update or ESP flash was performed in this lab.12 session.
2. On the target router, create VLAN 200 with **Guest trunk** on the detected compatible device/port leading to the reference AP. Do not select an unrelated management port or rewrite existing switch membership. If its topology is unsupported by the form, use its native OpenWrt VLAN setup.
3. Connect the matching trunk to `wan`, `lan1` or `lan2` on `.50`, directly or through a switch explicitly carrying tagged VLAN 200. VLAN 200 does not replace management VLAN 1 or the existing vendo VLAN 10.
4. Join `Blaze-VLAN200-Test`. Verify the client gets a guest address from the PisoWiFi server, opens the portal, is denied unpaid internet, receives paid access after a controlled coin event, and loses it on expiry. Check that VLAN 1 management and the original VLAN 10 services still work.

To remove only this AP test, as root on `.50`:

```sh
uci -q delete wireless.bpw_vlan200_test
uci -q delete network.bpn200
uci -q delete network.bpvb200
uci -q delete network.bpv200
uci commit wireless
uci commit network
ubus call network reload
```

Do not restore whole original files over subsequent unrelated changes. Private pre-test copies are retained locally in the development workspace and the per-change rollback snapshots are under `/root/blaze-vlan200-test` on the AP.
