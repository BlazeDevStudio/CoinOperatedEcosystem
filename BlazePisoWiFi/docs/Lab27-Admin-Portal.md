# Lab.27 admin, portal and network update

This batch keeps router installation and ESP8266 flashing paused. It updates the shared router build and the offline interactive preview together.

## Portal editor and media

* **Load current portal source** copies the published HTML and CSS directly into the two source editors. The LPB template adapter remains in the customer runtime, so supported LPB component markers continue to use Blaze collection, timer, rates, pause/resume and voucher actions.
* Named themes can be saved, loaded, exported and imported. The media library can upload, preview, apply, download and delete images or MP3 files. Full uses the measured writable overlay (with a 1 MiB accounting reserve) when at least 30 MiB is free; Lite keeps compact limits. The same limits are shown in the editor and enforced by the router.
* Splash HTML/CSS and custom HTML/CSS no longer have a fixed browser-side 8 KiB/192 KiB guard. The router validator still protects the ledger and service reserve, and UltraLight keeps its deliberately small 8 KiB design budget.

## Network and hardware administration

* The VLAN page now explains the difference between an IP-less local SSID network, a paid external-AP trunk and an untagged direct guest port. Parent choices are detected bridge/physical devices, not a hard-coded list.
* Direct guest LAN only offers an unassigned physical network device. USB Ethernet appears after OpenWrt creates a network interface for it; a USB device that only enumerates on the bus is not presented as a usable LAN port. Assigned management and WAN ports are never moved automatically.
* **VLAN ID backflow** is a single reviewed checkbox. When enabled, managed guest bridge VLANs include a safely detected WAN bridge member where possible; untagged WAN routing is preserved. The change uses the normal 120-second rollback/confirm flow.
* USB inventory, GPIO inventory, slot deletion and a local scheduler are available in the admin UI. Scheduler actions are lamp on/off, firewall refresh, service restart and router reboot. GPIO inventory is read-only and warns that claiming a line can damage hardware or interrupt OpenWrt.
* MAC allow/block policies are stored in the ledger and loaded into the guest firewall. They apply before captive redirection and paid access. They do not silently merge randomized MAC addresses between locations.
* The WAN page has quick and thorough browser-side speed tests. In the offline preview they report a clearly labelled simulated result and send no network request.

## Verification

* JavaScript syntax checks passed for the modified admin, management, network, slot, studio and preview scripts.
* Python compilation passed for the build and preview builders.
* The lab27 build completed with exit code 0. The existing installer compiler warning at `Transport.cs:34` (unawaited task) remains.
* Full, Lite and UltraLight package manifests were checked against their overlay tarballs.
* The Chromium smoke test opened the designer, VLAN, USB, scheduler and WAN panels without page errors; it loaded portal source, saved media, prepared a VLAN backflow review and exercised scheduler save/list/delete and voucher code-length generation in the offline model.
* The R3P USB check was read-only: Realtek `0bda:8153` was visible on USB, but no network interface was created because the running OpenWrt image lacks a matching USB-Ethernet driver. No router configuration was changed and no ESP was flashed.

The offline preview is a functional model, not proof of a live deployment. Physical VLAN, USB-serial/RS232 and GPIO behavior still require the owner's paused laboratory tests.
