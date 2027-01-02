# Blaze PisoWiFi 0.7.0-lab.27

## Lab.27 admin, portal and network update

Lab.27 keeps router installation and ESP8266 flashing paused while making the LPB/EasyWiFi reconciliation functional in the shared build and offline preview. The portal editor loads the published HTML/CSS directly, supports named themes and a measured-storage media library, and accepts Full-edition designs up to the writable overlay reserve. VLAN backflow now uses the reviewed network-change flow, while direct guest ports remain limited to genuinely unassigned physical interfaces. USB/GPIO inventories, slot cleanup, scheduling, MAC allow/block policy, WAN speed-test controls and clearer external-AP explanations are included. See [the lab.27 results](docs/Lab27-Admin-Portal.md).

## Lab.26 portal source and external AP setup

The HTML/CSS editor now loads the actual published portal source into its two fields. The redundant component-layout action and separate LPB file import panel are removed; paste theme source directly. The VLAN page now distinguishes paid guest VLANs for remote APs from IP-less local SSID networks, explains why assigned LAN/WAN ports are unavailable as direct guest ports, and labels the shared-cable option. Character encoding artifacts in these controls were corrected. See [lab.26 findings and remaining work](docs/Lab26-Network-Portal.md). Router installation and ESP flashing remain paused.

## Lab.25 offline dependencies, media library and simpler VLANs

The Windows installer now embeds matching OpenWrt dependency packages for 25.12.2 mips_24kc and mipsel_24kc (APK), and 24.10.1 mipsel_24kc (OPKG). It uses the installed package inventory instead of the blanket dependency reserve. The sampled EW71 qualifies for Lite at 8,716 KiB including dependencies and reserve, against 8,820 KiB reported free. This is eligibility, not proof of physical installation. Other releases need their matching bundle or preinstalled dependencies.

Portal designer now has a reusable media library: upload, preview, apply to a draft, download and delete images or MP3 cues. Published designs retain their embedded copies. The real backend and offline preview implement these operations. An unfiltered LAN/WAN bridge can now carry a guest VLAN directly without a preliminary bridge conversion; native untagged settings remain unchanged. Tagged traffic crosses every member cable port unless the advanced port-isolation workflow is used.

See [lab.25 installation, recovery and test results](docs/Lab25-Offline-Media-VLAN.md). Router installation and ESP flashing remain paused; the firmware is unchanged.

## Lab.22 serial coin controllers

USB and onboard serial now support either a smart controller using the Blaze packet protocol, or direct coin pulses on supported modem-status inputs. Coin slots includes input/output mapping, debounce, pulse grouping, capture status and fault recovery. The offline preview models continuous bursts and disconnects. See [serial setup, evidence and limitations](docs/Lab22-Serial.md). Router installation and ESP flashing remain paused.

## Lab.21 separate vendo DHCP and hybrid LAN/WAN

**Sub-vendos → Vendo DHCP subnet** creates or edits a private `/24` for each guest VLAN, with its own DHCP range and shared paid-access, quota and bandwidth enforcement. Bind a vendo to that VLAN above. **VLANs & external APs → Prepare hybrid LAN / WAN bridge** retains the existing untagged network while preparing an unfiltered bridge for tagged guest VLANs. Network changes include DHCP and firewall rollback and must be confirmed within 120 seconds. The offline preview implements the same configuration and rollback flow.

See [setup, recovery, tests and limitations](docs/Lab21-Networks.md). Lite/Full expose these controls; UltraLight retains its compact UI. Installation and flashing remain paused. Physical DHCP/VLAN/WAN tests are still outstanding.

## Lab.20 per-vendo VLAN assignments

Use **Sub-vendos → Per-vendo customer VLAN** after creating a guest VLAN trunk under **VLANs & external APs**. Review, apply and confirm; changes automatically revert after 120 seconds unless confirmed. Zero means any guest link. The server resolves customer ingress using native bridge FDB information and rejects a bound slot on other or unknown links. Active purchases block reassignment and bound VLANs cannot be deleted. Existing balances and late receipts remain intact. Lite/Full installation adds `ip-bridge` if missing. Lab.21 adds optional separate subnets and reviewed conversion of unfiltered bridges; see the newer instructions above.

A standalone WAN Ethernet device can carry tagged guests while keeping its untagged upstream. Native DHCP on that cable is supplied by its existing network, not a new Blaze WAN DHCP server. No physical VLAN test or deployment was performed. **Coin slots → USB recognition** reads device enumeration and kernel messages without opening serial ports. The tested RS232 adapter did not enumerate; raw DSR/RTS coin operation was not supported in lab.20; lab.22 adds the software driver, with physical validation still pending. See [lab.20 evidence and limits](docs/Lab20-Test-Results.md).

## Lab.19 domain rules, session transfer and hardware-aware networking

**Domain access** provides up to 32 exact-hostname allow/block rules in all three profiles. The router resolves public IPv4 addresses and updates native nftables sets. Blocks apply to guest customers including paid sessions; they take priority over allowances. Before-payment access permits TCP 80/443 only. Add each required hostname separately. This lightweight destination-IP filtering does not inspect HTTPS hostnames, support wildcard trees, defeat encrypted DNS, or distinguish sites sharing an address. DNS failures preserve previous blocked addresses; allowances close after three minutes without a successful lookup. Runtime timestamps stay in RAM; unchanged DNS answers do not repeatedly write the ledger. Rules and cached blocks are included in settings backup/restore. Restored allowances wait for a fresh lookup.

**Sessions → Move a session** transfers the entire remaining balance to an observed guest MAC/IP after a two-minute review. A paused session remains paused. Validity, data used, quota and speed limits move together; the source loses its balance. Destinations with existing time or policies are refused, as are active coin purchases. Kernel usage is settled before an atomic database move. Pending coin windows follow the new owner, so delayed authenticated receipts still credit once. Historical sales remain unchanged; transfers have their own history and admin audit. This is administrator-only, not a customer self-service sharing feature.

**Wi-Fi access points** in Lite/Full appears only when the kernel detects supported radio hardware, checked every 15 seconds. Saved wireless sections alone do not qualify. Radio removal also invalidates a reviewed Wi-Fi change. A newly detected radio without a matching OpenWrt profile is identified; initialize that profile in native OpenWrt before creating its SSIDs. Driver installation and regulatory configuration are not performed automatically.

First installation now supports a wired-only PC/SBC. It creates an empty guest bridge without inventing a Wi-Fi interface. From **VLANs & external APs**, bind a dedicated, unused Ethernet port directly to that bridge, or use the existing VLAN trunk workflow. The external AP must bridge clients and have its own DHCP server disabled. Existing management/WAN ports, addressed ports and already-enslaved ports are not moved. These changes retain the 120-second review/apply/rollback flow. UltraLight keeps its compact UI; advanced network forms remain in Lite/Full.

The Full preview includes a **Simulate remove / insert Wi-Fi card** control and an offline domain-access test. Simulated DNS/neighbor data does not contact routers or external sites. Both previews include session transfers and domain editing. The updated installer embeds all three real packages. ESP firmware remains the lab.11 binary; no installation, flashing or physical tests were performed.

Measured private package estimates: UltraLight **500 KiB + 384 KiB reserve = 884 KiB**, Lite **912 KiB + 1,024 KiB reserve**, Full **924 KiB + 1,024 KiB reserve**. The fresh compact ledger is **82 KiB**. These are eligibility estimates with required dependencies already installed, not guaranteed 1 MiB hardware fit. See [lab.19 test results](docs/Lab19-Test-Results.md).

## Lab.18 remaining admin functions

**Coin rate → Purchase bonuses** now has bonus validity hours. Reaching a tier adds its extra time and offers a deadline measured from the first confirmed coin in that purchase. Later pulses and retries do not restart that clock. A larger tier can extend the deadline; a bonus never shortens an existing customer deadline. Zero adds no deadline. Opening a purchase snapshots both time and validity tiers. Settings backup/restore, customer rate dialogs and bonus history include the validity term. Existing customers must still be eligible to open a purchase; configure the base coin-plan validity when an expired customer needs to renew access.

**System settings** now provides 446 named OpenWrt timezones and up to eight NTP server hostnames or IPv4 addresses. The selected zone is mapped to OpenWrt's native POSIX timezone rule; this is not a bundled historical TZif database. Existing custom rules are preserved unless replaced explicitly. Changes use staged UCI configuration, with the previous configuration restored if system/time-service reload fails. The preview saves the same settings and displays time in the selected zone without contacting a time server. Lite and Full include the named-zone catalog and UI; UltraLight retains its compact UI.

**Activity logs → Administrator activity** shows the latest 500 authenticated administrative change requests, including account changes and role-denied attempts. Filter by account/action/outcome and export visible rows as CSV. Passwords, keys, request bodies and response contents are excluded. The backend records intent before allowing a mutation; if that write fails, the mutation is refused. Completion/denial updates the existing row. Requested/interrupted means completion was not recorded and must be checked before retrying. This is bounded operational history, not a tamper-proof financial audit or SSH/login monitor. Root commands outside the admin API are not captured. Financial records are never pruned by this retention policy. All three profiles include this activity view.

Restore review now detects changes to coin terms, voucher-plan terms and bonus validity made since review. Re-review the backup if any of those settings change.

The measured private UltraLight budget is now **464 KiB + 384 KiB reserve = 848 KiB**, with a **76 KiB** fresh database and required dependencies already installed. Lite and Full package estimates are 876 and 888 KiB respectively, plus their 1,024 KiB reserve and any missing dependencies. Hardware fit remains unverified. Router installation and ESP flashing stayed paused; the ESP BIN is unchanged from lab.11.

See [lab.18 test results](docs/Lab18-Test-Results.md) and [timezone source/license information](docs/Timezones-Provenance.md). Remaining management gaps are tracked in the reconciliation document; full commercial parity is not claimed.

## Lab.17 purchase terms and Ultra Light

**Coin rate → Coin purchase validity and data** now adds validity hours and data per pulse. Set station defaults or a controller override. An open purchase retains the terms captured when Insert Coin opened. Validity starts with its first confirmed coin, not with opening the dialog; subsequent pulses keep that deadline. Every unique receipt adds its data allowance in the same transaction as purchased time. Retried messages cannot add it twice, and late confirmed receipts after Done still receive their original terms.

**Sales & vouchers → Create vouchers → Voucher templates** includes session validity after redemption and data per voucher. The redemption deadline is separate: it limits when an unused voucher can be redeemed. Issued vouchers keep their time, validity and data even if the template is edited or deleted. Voucher management and printed tickets show those terms. Validity begins when redeemed. A repeat redemption grants nothing.

A top-up adds data and extends validity only if its new deadline is later. Zero adds no new deadline/data; it preserves any existing limits. Expired or data-exhausted customers can buy a plan that renews the exhausted benefit. A plain time-only purchase does not remove an existing deadline or quota. Manual operator-added time remains separate from plan benefits. Kernel quota support is checked before a data-bearing plan can be saved or restored.

**UltraLight** is a third installation profile using the same accounting, authentication, coin drivers and limits. It has a compact customer portal and administration for sessions, rates, one controller, accounts, diagnostics and settings export. It omits the large portal designer, LPB theme adapter, advanced network forms, reports and vouchers from its UI. Use Lite/Full for those workflows; vouchers remain a Full feature. The installer embeds all three real packages. A separate `BlazePisoWiFi-UltraLight-Preview.html` exercises the compact UI offline.

The private lab.17 UltraLight package is approximately 68 KiB compressed. Its conservative block-rounded installation estimate is **456 KiB**, plus **384 KiB** reserve: **840 KiB** minimum free space when required dependencies are already present. The fresh 1 KiB-page SQLite ledger occupies **73 KiB**, within that reserve. Missing SQLite, OpenSSL, uhttpd, flock or jsonfilter prevents a 1–2 MiB UltraLight installation; they are not hidden inside the size claim. Firewall4/nftables and compatible kernel features remain required. Flash erase-block overhead and existing router data vary, so physical fit is not certified. The installer checks real available space and refuses inadequate storage. Lite/Full currently require 1,876 KiB before missing-dependency reserves.

UltraLight is intended for small installations with periodic financial export and adequate ongoing storage. Records are not silently deleted to make room. New coin purchases are refused below 192 KiB writable space, leaving a margin for pending receipt settlement. This is not unlimited transaction capacity. Existing large portal designs must be exported and replaced with the compact design before downgrading; designs over 8 KiB are refused. Existing ledgers are retained, never vacuumed or replaced during downgrade. Upgrades need staging space in addition to files already stored.

Router installation and ESP flashing remain paused. This build was tested offline in browser automation and an isolated OpenWrt userspace VM with native nftables rules. The controller BIN is unchanged from lab.11. See [lab.17 test evidence](docs/Lab17-Test-Results.md).

## Lab.16 LPB themes and customer limits

Paste the LPB HTML and CSS in **Portal designer → HTML and CSS source**, or import the two files under **LPB theme import**. LPB template syntax is detected automatically. The supplied 15.2/15.3 Blue, Lime, Pink and Red variants retain their markup, inline styles and CSS. The packaged factory design now uses the supplied Blue source intact. Existing published designs are preserved on upgrade: select **Use factory design**, review, then **Publish** if you want the new default.

The local adapter replaces the missing LPB header/footer behavior with Blaze coin collection, slot selection, remaining time, pause/resume, rates, bonuses and Full-edition voucher redemption. It does not execute legacy LPB scripts or call old LPB endpoints. The designer reports unsupported expressions, controls and missing images. Uploaded logo/background and local sound cues still work. External fonts/assets and proprietary LPB-only functions are not bundled; an unknown theme that needs them cannot be promised identical output. No licensing, paid-media, Android or charging product dependencies are introduced.

**Sessions → Validity, data and speed limits** sets a selected customer's absolute deadline, combined upload/download quota and independent directional caps. Zero removes that limit. Pause does not extend validity; buying plain time does not reset data usage or extend a manually set deadline. Lab.17 plan benefits can add data and extend validity as described above. Since lab.17, exhausted/expired customers may purchase a plan that renews the exhausted benefit; plain time-only purchases still require the operator to adjust that policy. Confirmed late coin receipts remain durably credited. Limits belong to the customer MAC and are stored with the ledger, preserved by service restarts and settings restores; they are not part of a settings-only export.

Quota rules reserve up to 4 MiB durably before permitting packets. Live counters survive a normal service restart. If a power failure or external ruleset reset destroys counters, unused bytes in the last reservation may be charged, up to 4 MiB. This conservative behavior prevents reboot-based allowance recovery. A normal pause or policy edit settles the actual counter first. **Reset data usage** is explicit and audited; it does not alter purchased time or sales. The quota measures IP packet bytes, including headers, in both directions. Traffic rejected by the directional limiter is not charged by the subsequent quota rule.

Speed caps use native nftables byte-rate policing, with a 64 KiB burst allowance; they drop excess traffic rather than provide fair-queue scheduling. They coexist with station-wide limits. The router must support nft quota/limit expressions and native JSON output/jsonfilter; unsupported rules are refused before saving. Limited users cannot be authorized if policy synchronization fails. Inactive/recycled-address rules are removed before other customers are authorized.

The offline preview persists these settings and offers **Customer test → Simulated data transfer**. It models one-second directional limits and combined allowance, not kernel burst timing. Actual kernel rules are tested in an isolated Linux VM with no external network interface. Physical router installation, ESP flashing and hardware throughput tests remain paused.


## Lab.13 portal studio

The real and offline editors now include line-numbered HTML/CSS fields, Tab indentation, insertion tools, phone/tablet previews, logo/background uploads, sound mute switches, design JSON import/export, and three named router themes (384 KiB total). Images are PNG/JPEG/WebP, up to 16 KiB each. Save/load changes the draft; Publish applies it to customers. Theme files are validated by the same backend as publishing. Export named themes separately before uninstalling or moving routers.

See [the new reference reconciliation](docs/LPB-EasyWiFi-Reconciliation.md) for remaining management gaps. Full LPB/EasyWiFi parity is not claimed. The reference AP test was removed; no deployment or flashing occurred for this release. ESP firmware is unchanged.

## Lab.12 network administration

**WAN / Internet**, **Wi-Fi access points**, and **VLANs & external APs** are functional in both editions. They use native UCI with a review step, a 120-second confirmation window, timed rollback and boot recovery. The offline preview implements the same editing and confirmation workflow with simulated networks.

- WAN: detected upstream selection, DHCP/static IPv4/PPPoE, DNS, metric and MTU. PPPoE requires its OpenWrt packages. Saved passwords are not returned to the browser.
- Wi-Fi: create/edit SSIDs, select radio and bridge/VLAN network, Open or WPA2/AES, password, enable, hide and client isolation. Radio enable, detected channel selection and requested transmit power are configurable.
- VLAN: create tagged DSA bridge membership or a standalone Ethernet 802.1Q child. Extend the paid guest bridge onto a trunk or create an IP-less external-AP bridge for SSID binding. Existing native VLANs are displayed and preserved.
- Reference AP `.50`: the open 2.4 GHz **Blaze-VLAN200-Test** SSID is bound to VLAN **200**, tagged on `wan`, `lan1`, `lan2`. Its original VLANs 1/10 and existing SSIDs/configuration were preserved. The live AP-side bridge binding was verified; client DHCP and end-to-end paid access remain owner tests.

Read [network setup and recovery](docs/NETWORKING.md) for supported topologies, exact owner test steps, and removal of only the reference AP test. Native VLAN/PVID edits, legacy-switch conversion, radio country/width, WPA3/enterprise and multi-WAN policies remain outside these forms. Other ROS comparison gaps remain listed in `docs/reference-admin-coverage.csv`.

This build updates the router packages and Windows installer. **The ESP8266 BIN is unchanged from lab.11; no ESP reflash is required for these admin features.** The target PisoWiFi router has not been updated in this session. The owner handles installation and physical acceptance.

## Lab.11 operator changes

- **Coin rate → Coin insertion timeout:** choose idle seconds after the last coin. This is not a total purchase deadline. New controller activity renews it even before a long pulse group is settled. An eight-second boundary grace prevents a pending final batch from being displaced by another customer. Explicit Done, popup X/ESC and the configured cancel button end collection. Captive-browser dismissal does not send Done; reopening the page recovers the purchase in that browser tab. Committed credit remains safe.
- **Update both the router overlay and ESP firmware** for the immediate coin-activity renewal. The final controller build includes a sustained-press debounce and ignores cancel-button activity while no purchase is active. Physical pulse, relay and button behavior still needs owner acceptance on the actual board.
- **Admin appearance:** blue zircon, turquoise, tanzanite or graphite presets; custom button, sidebar and background colors; compact/comfortable spacing. Settings persist on the router and are separate from customer-portal styling. The Windows installer and ESP setup use blue zircon/navy by default.
- **Sessions:** select a client to add time, pause, resume or end a session. Finish its active coin collection before making an operator adjustment. Added time is audited separately and does not increase coin sales.
- **Sales & vouchers (Full):** a clickable seven-day sales chart, date-and-slot income filtering, CSV export of up to 2,000 displayed receipts, and batches of up to 100 one-use time vouchers with CSV export. Narrow large report ranges for a complete export.
- **Night lamp:** per-controller local-time schedules, including schedules across midnight. Manual on/off disables that schedule until re-enabled.
- **Activity logs:** coin collection ending reasons and administrator-added time. **Backup** downloads the private configuration archive; restore remains in the Windows installer. Admin appearance and idle timeout are included in configuration backups.
- **Customer portal → Splash page:** separate welcome HTML/CSS, enable switch, preview and optional auto-continue timing. **Customer sounds:** optionally repeat the supplied insertion MP3 until Done or timeout. Browser audio permissions apply; no audio is bundled by this change.
- **Network:** actual interface/radio details and a link to native OpenWrt network settings when LuCI is available on the management address. The lab.12 network pages above supersede the former native-only links.

All 28 saved HTML/HTM pages in the owner's Downloads/ros directory were inspected as references. `docs/reference-admin-coverage.csv` maps covered controls and remaining gaps; this release does not claim full reference parity. Charging stations, media streaming and external activation infrastructure remain outside the product scope.

## Lab.11 verification

The isolated OpenWrt VM passed new-activity timeout renewal, duplicate-activity idempotency, grace-period slot ownership, final-batch renewal, schema upgrades, session adjustments without paid receipts, color and timeout persistence, date reports, voucher batches, midnight lamp schedules, backup contents and existing multi-coin/accounting tests. The packaged customer browser test passed 1+5+5+10 pulses in one purchase, no automatic Done on pagehide, reload recovery and explicit Done. The offline admin browser test covered saved palettes, session controls, report and voucher CSV, lamp settings, splash preview, repeat-sound setting and mobile layouts. Native Windows tests exported matching BIN/source archives, and installer embedding matched the packages.

The owner is handling physical installation and testing. Lab.11 has not been deployed or flashed by the agent. Use **Install / Update** for the router, **Flash + start setup** for the ESP, then verify continuous mixed-coin insertion, timer renewal, explicit Done and the physical cancel button on the actual wiring.

## Install

Run BlazePisoWiFi-Installer.exe on 64-bit Windows 10 or 11. Select the USB Ethernet adapter and click **Discover**. Choose the router, enter its root password, and click **Connect**. Verify the SSH fingerprint against the router before trusting it. The authenticated probe displays the model, installed OpenWrt version, CPU, package architecture, memory, mapped flash, writable space and peripherals. A directly connected router address can also be entered manually.

Choose the recommended edition or Lite and click **Install / Update**. The installer uses its embedded edition archive over SSH. Both editions use the same ledger and controller protocol. **Verify** checks the guest firewall, HTTP listeners and SQLite integrity. Click **Dashboard** and keep the installer open while using the SSH tunnel. **Export log** saves the installation log.

On the configured lab station, join **Blaze PisoWiFi Lab** and open [the customer portal](http://12.6.20.1/). Unpaid HTTP requests on this guest network open the captive page. Operators can open [the dashboard](https://12.6.20.1/admin/). Entering the guest address with `/admin` over HTTP opens the HTTPS sign-in page. In the connected Windows installer, click **Web login** to view the router certificate fingerprint and dashboard addresses. Compare the fingerprint before trusting the self-signed certificate on first use. The initial username is `admin`. Fresh installations from the owner build use the owner-selected dashboard password. Generic builds generate an initial password accessible through **Web login**. Open **Accounts** in the HTTPS dashboard to add, rename or remove administrators or change passwords. Confirm changes with your current dashboard password. Repair, update and settings restore preserve existing dashboard accounts. OpenWrt root authentication is separate.

On the directly connected management network, enter the router address followed by **/pisowifiadmin**. The lab address is [192.168.68.60/pisowifiadmin](https://192.168.68.60/pisowifiadmin/). HTTP entry switches to HTTPS before prompting for the same station credentials. The management listener uses the existing OpenWrt certificate. Its fingerprint is listed separately in **Web login**. The dedicated route uses the existing uhttpd server and requires a directly connected private upstream client. The installer leaves other applications at the router address in place. Uninstall removes the two product-owned web links.

For a fresh installation, the installer prefers 12.6.20.1 and chooses an unused alternative subnet if necessary. **Web login** shows the installed address. OpenWrt management stays on its original network. To move an existing guest subnet, finish active sessions and coin windows, then run `sh /usr/lib/blazepiso/set-address 12.6.20.1` over the management SSH connection. The lab gateway of 12.6.20.1 makes 12.6.20.0/24 local to the guest network and shadows those public destinations. Reconnect guest clients for a new DHCP lease and update each controller pairing to the new address.

The required components are firewall4, nftables, a working routed upstream, an enabled AP-capable radio or a configured external AP guest link, SQLite 3.38 or newer, uhttpd and the OpenSSL command line. Account updates also require flock. Missing installable dependencies come from the router's configured package feeds. The lab build refuses flow offloading. It installs portable shell and web assets. No router image or bootloader is written. Resource checks use free writable space plus an allowance for dependencies and the ledger. Flash size is estimated from the mapped MTD region or a detected backing device where available.

## Operate

Open **Portal designer** in the dashboard to customize the hotspot name, announcement, labels, footer, colors and visible controls. Blue, lime, pink and red palettes follow the supplied portal reference. The preview uses the guest page with a sample session and the station rate. **Publish to guest portal** applies the entire design in one operation. Existing open pages load the design on refresh. **Use factory design** stages the defaults for preview. Settings backups include the published design.

The buyer can tap **Insert Coin** to open the only online slot or choose among multiple online controllers. The dialog reports the router's remaining coin-window time. One accepted pulse credits one coin using the rate in effect when the window opened.

Set seconds and centavos per coin (one accepted Coin In pulse) in the dashboard. **Open coin slot** reserves a slot for the guest's observed IP and MAC. The rate is fixed for that window. One burst produces one immutable receipt. Receipt insertion, sales recording and time credit share a SQLite transaction. A matching retry returns the same sequence. The kernel authorization set expires automatically and is refreshed by procd's gate service. Offline accounting uses the router clock. Correct the clock before taking payments.

Full adds transaction history, daily sales, vouchers, multiple named slots and individual bandwidth limits. A bandwidth value of zero disables that limit. Bandwidth policing requires the corresponding nftables kernel support. The test router retains receipts from simulated laboratory coins. Fresh installations start with an empty ledger.

## Controllers

- **Wireless ESP8266.** Open **ESP8266 setup** in the Windows installer, select the port and choose **Flash + start setup**. The installer verifies a 4 MB ESP8266, confirms replacement, flashes the embedded binary and starts its open **BlazePwifi-Vendo-…** network automatically. Join that network and visit **192.168.4.1** if the captive setup page does not open. The page automatically scans nearby 2.4 GHz networks; **Scan again** refreshes the list. Each result shows SSID, MAC/BSSID, channel, signal and password requirement. Select the intended router radio, enter its Wi-Fi password if required, then **Save and restart**. The selected MAC is retained across reboots to distinguish duplicate SSIDs. The optional server address defaults to the selected Wi-Fi gateway. Hidden networks remain configurable under advanced settings. If saving fails, the page keeps your entries and displays the controller's error. Successful setup turns the AP off and reconnects to the chosen router. Use **Sub-vendos** in Blaze admin to approve and configure the controller. **Reopen setup (USB)** is a recovery option; it is not needed after installer flashing. The firmware and complete Arduino source can also be exported without hardware. Flashing writes the firmware area and preserves configuration and pending records. A first boot of this firmware version requests setup; reflashing an identical BIN outside the installer preserves prior setup state unless the flashing tool also sends USB `SETUP`.

- **Onboard or USB serial.** Choose the mode and click **Set slot**. Select the detected device and baud rate. The router refuses recognized kernel consoles, inittab consoles and unavailable UARTs. The attached controller sends an ASCII line `POLL` and receives `WINDOW <token>` or `WINDOW -`. For each accepted burst it journals an event and sends `COIN <16-lowercase-hex-nonce> <32-lowercase-hex-window> <1..20-pulses>`. Retain it until the matching `ACK <nonce> <window> <pulses> <sequence>`. Retry the exact original event after reconnect. This protocol requires a dedicated trusted serial link.
- **Onboard GPIO.** Choose GPIO only on a board exposing an unused chip and verified lines with libgpiod v1 tools. Enter explicit input and inhibit lines, edge, enable level, debounce and group interval. The driver rejects reserved or ambiguous assignments. Hardware must hold the acceptor inhibited when a GPIO line is released, the board boots or power fails. Match logic voltage to the board specification and isolate a higher-voltage acceptor through a suitable interface. A physical acceptance test is required for each wiring layout.

## Recovery

**Backup** exports a private settings archive containing rates, controller keys and driver mappings. Protect it as a credential. **Restore settings** reapplies rates and validated slots. Conflicting keys or unverified physical mappings require operator reconciliation. The settings restore preserves receipts and purchased time.

The authoritative database is `/etc/blazepiso/ledger.db`. For a private, transaction-consistent financial backup, run `sqlite3 /etc/blazepiso/ledger.db ".backup '/tmp/blaze-ledger-backup.db'"` as router root, copy the resulting file over SSH, and remove the temporary copy after verifying it. Restoring a stale ledger can duplicate previously settled events. Reconcile the router and controller receipts before any manual disaster recovery.

**Repair** reapplies the package. **Uninstall** removes product services and product-owned UCI sections. It retains the ledger, private keys and pre-install snapshots under `/etc/blazepiso`. Before-first-install snapshots include network, wireless, DHCP and firewall settings. Use them for manual recovery after checking for subsequent unrelated changes. Installed shared distribution packages remain available to other software.

## Build

The build entry point is `python tools/build.py --out dist --dependency-bundles PATH_TO_OFFLINE_DEPENDENCIES_ZIP --serial-native PATH_TO_NATIVE_HELPERS --esp-index PATH_TO_INDEX --esp-downloads ARDUINO_PACKAGE_CACHE --esptool-zip PATH_TO_ESPTOOL_ZIP`. Windows packaging uses the .NET Framework C# compiler, Python 3, PuTTY Plink and its accompanying LICENCE, and Arduino CLI with ESP8266 core 3.1.2. Install the board platform from its official index. On Windows, use a short build path for the Xtensa toolchain if the compiler cannot find standard headers. The firmware sketch is `controller/RemoteCS/RemoteCS.ino`. The controller archive embedded in the installer and distributed separately includes the sketch, all project headers, the pinned ESP8266 platform distribution, and its Windows tool archives. `--packages-only` rebuilds just the router ZIPs. `--firmware PATH` packages a previously compiled matching firmware.

## Source recovery

The structured designer and guest styling draw on the original BlazePwifi Portal Builder and customer page from BlazingSystems-Experiments commit `6d4c9b487af4d768c4d7627654d119417fcc6e00`. The supplied 15.3 portal examples informed the compact layout, palette choices and coin dialog. No WiFi5 firmware or third-party portal scripts are required.

The photographed Universal Wireless Board V03 labels D6 as Coins, D7 as Set Pin, D5 as Button and D0 as Night Light. Its printed coin-switch settings are NC and Fast. In the provided NodeMCU board definition D6 maps to GPIO12 and D7 to GPIO13. Configure the latter for Enable only after confirming the actual interface, voltage and active level. The remote ESP uses Wi-Fi and its own pairing key. A router-side USB port or UART is optional for that mode.

The router firewall table replacement, guest-neighbor lookup and customer timer were adapted from CoinOperatedEcosystem PR 49, commit `aeb8ff11b2f5db9a5f86280ab62ab988245f3919`. The ESP sketch, guarded GPIO handling, pulse capture, quarantine and persistent sequence records come from BlazingSystems-Experiments PR 400, commit `169f4981b9435ccaca5be25c1e68254103ead1fd`. The HMAC adapter in InterconSecureWire.h comes from the PR 49 INTERCON implementation. The original Blaze MIT license accompanies the source. PuTTY's license is embedded with the installer. Board packages retain their upstream notices.

Use the official [esptool 5.1.0 Windows amd64 distribution](https://github.com/espressif/esptool/releases/tag/v5.1.0) for the flashing utility. Its license and README are included with the embedded tool.

The earlier Python bridge and its historical receipt format served as design references. This product uses its own BP1 event protocol on both ends. Historical INTERCON and JuanFi installations must use matching firmware or an explicitly compatible adapter.

For an owner build, pass `--initial-admin-verifier PATH` with a private SHA512-crypt first-install verifier. Keep that input outside version control.

## Portal source and sound

Under **Portal designer**, open **HTML and CSS source**. Load the component layout and arrange the live controls. Use headings, sections, text and classes for your own markup. Purchase, session and voucher controls retain their original event handlers. The CSS editor styles the customer page. Open **Customer sounds** to choose MP3 cues for opening the coin window and receiving confirmed credit. Each accepts up to 24 KiB. Portal HTML accepts 64 KiB and CSS 32 KiB; splash HTML/CSS remain 8 KiB each. The whole design is limited to 192 KiB. Publish saves all fields together. Settings backup includes them. Browser playback permissions still apply.

## Choosing a controller

Connect first. The Windows installer shows the wireless remote option plus compatible devices found by the authenticated router probe. An enumerated USB serial bridge, a dedicated onboard UART with stty, or a GPIO character device with the supported libgpiod v1 utilities and unused lines enables the corresponding option. In the dashboard open **Coin slots**, select **Detect connections**, choose a device and enter its mapping. Active coin windows or pending local events must settle before switching. Repair preserves the configured slot mapping.

## Universal Wireless Board v03

Connect the ESP through its open setup AP, save the router Wi-Fi and approve its pending request in **Sub-vendos**. On the router, select the controller and configure Coin In and cutoff GPIOs, input edge and the level that enables the acceptor. The recording shows D6/GPIO12 for coin and D7/GPIO13 active-high for the relay on one controller. Verify that the actual carrier keeps the load disabled through reset and loss of ESP power. The ESP pins carry logic signals. Espressif specifies a maximum high input of 3.6 V. Check the LCD backpack pull-ups and input/output levels before connecting. [ESP8266EX electrical characteristics](https://documentation.espressif.com/0a-esp8266ex_datasheet_en.pdf)

Use the **LCD display** and **Button and indicators** groups in **Sub-vendos**. The optional HD44780 character display supports the common PCF8574-family backpack with P0 RS, P1 RW, P2 enable, P3 backlight and P4-P7 data. Choose 16x2 or 20x4. Enter verified SDA/SCL GPIOs and the decimal I2C address (39 for 0x27). The optional active-low cancel button ends the current purchase while retaining committed credit. A verified lamp control supports manual on/off in the administrator page. A separate indicator follows the coin window. Pin assignments must be distinct. The reset connector remains a hardware reset. New and legacy physical mappings require explicit confirmation before this firmware drives outputs. Keep the LCD and any unverified accessory disabled during setup.

For the owner-supplied guest layout, pass `--portal-template "PORTAL DESIGN (2).zip"` to the normal build. Both editions and the offline admin preview use the pause-enabled 15.3 Blue HTML, CSS and coin animation from that archive. The build without this argument uses the included Blaze design. Full includes calendar sales totals and searchable voucher status.

Coin purchases stay open for successive pulse batches. Each acknowledged batch is credited immediately. New authenticated coin activity renews the configurable inactivity window (60 seconds by default; 30–600 seconds in Coin rate). Duplicate activity retries do not renew it again. Done and popup closure stop new collection. Page departure preserves the purchase, because captive browsers can dismiss themselves when internet starts. The router releases it after coin inactivity. Already journaled batches can settle after closure and retries retain their original receipt. An eight-second slot handover interval allows controller cutoff and final pulse delivery. Router and ESP updates require laboratory verification with the actual acceptor.


Sub-vendo first setup uses an open Wi-Fi AP and captive page at 192.168.4.1. Saving the router Wi-Fi and optional server IP restarts the controller. The server defaults to the Wi-Fi gateway. The AP stays off when configured Wi-Fi connects and returns for connection recovery or an explicit USB SETUP request. Approve the waiting controller under Sub-vendos, review its configurable pins, then enable vending. Defaults are D0/GPIO16 night light, D7/GPIO13 enable, D6/GPIO12 coin input, D5/GPIO14 active-low cancel, D2/GPIO4 SDA and D1/GPIO5 SCL. LCD size, address, polarity and pulse timing are editable. Outputs stay disabled until approved and enabled. The cancel button stops the current purchase while previously received credit remains committed.

## System settings

**System settings** shows installed Blaze version, router time, memory and storage. It saves the native OpenWrt hostname, local reporting time zone and automatic NTP synchronization setting. Existing NTP servers remain in use. Invalid input is rejected before writes. A failed service reload restores the previous system configuration; the prior file is retained privately at `/etc/blazepiso/system-before-last-change`. **Network** loads the saved bandwidth limits instead of displaying an unconditional zero. Account changes remain in **Accounts**.

## Lab.10 test status

The router overlay was installed and verified on the target at 192.168.68.60. The live administrator pages and the standalone preview passed browser checks, including mobile width and UTF-8 text. The installer exported matching BIN/source files and its embedded assets matched the packages. Isolated OpenWrt tests passed system-setting persistence, invalid-value rejection, reload-failure rollback and the existing accounting/controller regression cases.

An earlier lab.10 binary was flashed and verified on the authorized ESP ending 66:F1:8D. Its open setup AP started automatically and its actual scan found 11 access points, including the expected router BSSID. The physical Save/restart test did not complete successfully, and its cause was not established before the hardware became unavailable. The final firmware adds inline save errors, retry handling and a saved confirmation; these were compiled and browser-tested with simulated responses. The owner will flash the final BIN and complete the physical Save/reconnect/AP-off, approval, coin input, relay, LCD and button tests. Do not treat those pending checks as passed.

Run UI regression checks after building with `python tests/subvendo-setup-ui.py dist` (Playwright and Microsoft Edge required on the development PC). Wi-Fi responses in that test are simulated, including duplicate SSIDs and a storage failure. It does not flash hardware or access a router.


## Management additions in lab.14

**Accounts → Account permissions** assigns administrator, operator or viewer access to another existing account after checking your current administrator password. Permissions apply to direct API requests and both admin URLs. Operators can adjust sessions, name customers and issue/manage unused vouchers. Viewers can inspect operational reports. Restricted users cannot read keys or settings backups, change accounts, or change controller/network configuration. Existing accounts retain administrator access until explicitly assigned a role.

**Sessions → Customer names** stores a MAC-linked display name and shows it in the customer picker. **Sub-vendos → Controller display names** stores the customer-facing name. **Coin rate → Rates by coin slot** overrides time and centavos per pulse for a selected controller, or returns it to the station default. The current purchase retains its opening rate across every pulse batch; a changed rate applies to the next purchase.

Full edition **Sales & vouchers** has Sales reports, Create vouchers and Manage vouchers views. Voucher templates save time, face value and a redemption deadline for batches. Face value is a label and does not inflate coin sales. Deadlines specify when the code may be redeemed, not when already-redeemed time expires. Revoke only unused codes; used codes cannot be reset or credited again. Blank deadline edits preserve the current deadline; zero removes it. Printing includes unused codes matching the search in the latest-500 ledger. The paginated inventory can locate older codes.

Settings backup and installer restore now include names, per-controller rates and voucher templates. They preserve existing receipts, issued codes and balances. This is a settings backup, not a full financial disaster-recovery archive. Account roles remain in the existing private account store across normal updates and service restarts.

The offline admin includes the same controls with browser-local data. Use **Preview account access** to try operator and viewer restrictions. Nothing in that preview changes your hardware. Lab.14 updates the software packages and installer; router installation and ESP flashing remain paused. The controller BIN is unchanged from lab.11.

For the current feature gaps, see `docs/LPB-EasyWiFi-Reconciliation.md`. Automated evidence covers packaged OpenWrt accounting/API code in an isolated VM, packaged customer JavaScript, and the interactive offline admin. Physical validation remains the owner's task.


## Management additions in lab.15

**Coin rate → Purchase bonuses** sets up to ten purchase-amount thresholds. Enter extra minutes, not total purchased minutes. The highest reached tier supplies the total bonus; tiers do not stack. Both the base rate and promotion are fixed when Insert Coin opens. A promotion change applies to the next purchase. Bonus time commits with the paid receipt, so retries cannot award it twice and a failed write rolls back both. **Activity logs → Granted purchase bonuses** shows promotional time separately from coin sales. The customer rates dialog displays the current offer.

**Configuration backup → Restore station settings** accepts a Blaze settings TGZ up to 128 KiB. Review it, then select Restore these settings. Reviews expire after five minutes and are rejected if station settings change. Finish coin purchases first. Restores preserve existing receipts, time balances, issued vouchers and accounts. Names, voucher templates, promotion tiers and per-controller rates are included. Use the installer for larger archives, up to 1 MiB compressed; expanded archives are limited to 4 MiB. Backups containing incompatible controller mappings are refused. Preview backups use a separate JSON format with no hardware keys; they are not router restoration files.

**System settings → Restart controls** can restart Blaze or reboot OpenWrt. Type the current router name to confirm. The router rejects active coin purchases or a pending network change, queues a detached native action, and records the request. Reopen the dashboard after the connection drops to verify recovery. A queued reboot request is not proof that the router completed its boot. Native setsid is required for browser restore and restart controls. Preview requests are simulated and never contact hardware.

The normal installer start no longer issues a redundant stop of an already-stopped service. Re-selecting an unchanged controller mapping preserves its health information. The supplied installation log showed successful verification; disabled firewall-rule notices are preserved rather than changing unrelated firewall configuration.

Router installation and ESP flashing remain paused for lab.15. The ESP firmware is unchanged. Software tests run locally against packaged code and an isolated OpenWrt userspace VM; physical restart, restore and coin-acceptor checks remain for the owner.
