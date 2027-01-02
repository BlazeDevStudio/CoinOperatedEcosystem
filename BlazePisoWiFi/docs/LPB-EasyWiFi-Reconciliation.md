# LPB / EasyWiFi reference reconciliation — lab.19

Reference: owner-provided Blaze-admin-offline.html, LPB-admin-offline-WIP.html, Blaze-portal-editor.js and README in Blaze-LPB-Draft-2026-12-28. The bundled Blaze source retains the older editor; the current lab.12 network work was preserved. The README identifies browser-only CRUD and incomplete screens; those were not treated as working router features.

This is a feature-level reconciliation of the supplied recreation, not a claim of parity with the original commercial products.

| Reference area | Status after implementation | Evidence / remaining work |
| --- | --- | --- |
| Home / dashboard | Existing | Live sessions, sales, controller counts and seven-day chart. |
| My Profile / Guest Account | Partial | Administrator, operator and viewer roles now have server-enforced access rules and a shared guest/WAN login. Personal profile fields remain. |
| Active User | Partial | Time adjustments, pause/resume/revoke and persisted customer names work. Lab.16 adds absolute session validity, combined data quotas and separate upload/download caps, with kernel enforcement and preview simulation. Lab.17 adds transactional coin/voucher validity and data assignment. |
| Express Voucher | Partial | Reusable templates, batch creation, face-value labels, redemption deadlines, revocation, status filters and ticket printing now work. Lab.17 adds issued data quotas and validity beginning at redemption. |
| Coin Settings / Bonuses | Partial | Station rates, per-controller overrides and inactivity renewal work. Opening rates are retained across rapid pulse batches. Lab.15 adds versioned purchase bonus tiers and a separate bonus history. Lab.18 adds snapshotted bonus validity without resetting the purchase clock. |
| Sub Vendo | Partial | Binding, configurable pins/LCD, health, lamps, friendly names and per-controller rates work. Per-vendo VLAN assignment remains separate from the existing SSID/VLAN network settings. |
| Home and Splash source editors | Implemented in lab.13 | Line numbers, indentation, insertion tools, HTML/CSS edits and live preview; source syntax colors and drag-and-drop layout remain. |
| Portal design library | Implemented in lab.13 | Three router-saved themes with 384 KiB total budget; validated save/load/delete; separate publish; JSON import/export. |
| Portal media | Implemented in lab.13 | Logo and background PNG/JPEG/WebP uploads, clear controls and live preview; 16 KiB each. General media picker and arbitrary asset archive import remain. |
| Custom Sound | Implemented | Upload, preview, clear, repeat insertion sound; lab.13 adds independent mute switches retaining audio. |
| Responsive preview | Implemented in lab.13 | Phone/tablet/available-width modes; mobile editor layout verified. |
| VLAN / WAN / WiFi | Extended in lab.19 | Hardware-detected Wi-Fi visibility, wired-only installation and direct unused Ethernet binding. Native UCI forms with rollback; existing PVID changes, legacy switches, country/width and advanced Wi-Fi modes remain native. |
| Night Lamp | Existing | Per-controller on/off scheduling including midnight and manual override. |
| Income Reports | Partial | Date/slot filters, CSV and chart exist; cloud income-credit enforcement is excluded. |
| Logs | Partial | Receipt, collection and operator-adjustment logs exist. Both voucher lists now consistently show unused, used, revoked and expired codes. Lab.18 adds a bounded 500-entry administrative change history, filtering and CSV export; login/SSH monitoring remains. |
| Other Settings / Domain Access | Implemented with limits in lab.19 | Exact-hostname DNS-resolved IPv4 allow/block rules; native guest enforcement, status, backup and preview simulation. No wildcard/TLS hostname filtering. Administrator-reviewed MAC/session transfer preserves balances, policy and late receipts; self-service sharing remains. |
| General / Timezone | Partial | Lab.18 adds 446 named OpenWrt zones and configurable NTP servers with rollback. Historical TZif transitions and connectivity-gated portal policy remain. |
| Backup / Restore | Partial | Settings export, installer restore and browser review/apply/cancel restoration now work. Full financial disaster recovery remains. Named-theme JSON export is separate. |
| Remote Monitor / Net Speed Test | Remaining | Local diagnostics exist; authenticated remote reporting and measured throughput remain. |
| Update System / Shutdown | Partial | Installer update/repair plus guarded dashboard service restart and router reboot now work. Dashboard software update and hardware shutdown remain. |
| Activate / Media Center / Charging Station | Excluded from current PisoWiFi core | No external activation, charging product or paid-media dependencies added. |

## Recheck and UX changes

The actual admin and offline preview share the new studio. Browser checks cover draft versus publication, saved-theme reload, JSON round trip, logo upload, mute persistence, viewport modes and mobile width. A checkbox event-order defect discovered in testing was corrected. Router-side tests cover theme validation, listing, loading, deletion, and path rejection. No physical router installation or ESP flashing is part of this revision. The .50 test setup was removed at the owner’s request.

## Lab.14 implementation and recheck

Implemented in the packaged Lite/Full backend and their shared admin UI: customer names, controller names, per-slot rate overrides and account roles. Full also includes voucher plans (up to twenty), up to one hundred tickets per batch, redemption deadlines, face-value labels, revocation and printable unused tickets. Existing issued vouchers keep their terms when a template changes or is deleted. A policy edit preserves its redemption deadline when days are left empty. Printed price labels do not create coin sales.

The preview persists the same settings locally and provides an explicit account-role selector for review. It simulates accounting and network application; it never connects to a router. Demo login changes last for the tab. Actual role changes require the current administrator password. A user cannot downgrade their own administrator role. Assigned-role usernames cannot be renamed until restored to administrator. Unknown roles are denied. Operators can manage sessions, customer names and unused vouchers; they cannot read backup secrets or change station, network, controller or account settings. Viewers have read-only operational access.

The customer portal shows friendly controller names and the selected controller's effective price. The accounting transaction snapshots the rate at purchase opening, retaining it across all pulse batches. Settings backup/installer restore includes names, overrides and voucher templates, while preserving issued codes, receipts and balances.

Sales reports, voucher creation and voucher management have separate view buttons. The voucher inventory pages through old codes; the detailed lifecycle/print view loads the latest 500. Printing includes only unused rows matching the search. The interface is checked at phone and desktop widths. All changes are local build changes: router installation, ESP flashing and physical testing remain paused.

This remains a partial reconciliation, not full LPB/EasyWiFi feature parity. Outstanding backend work at lab.14 included data quotas, session validity, per-user directional shaping, domain access rules, MAC transfer, full timezone choices, dashboard software update and hardware shutdown. These are not shown as functioning controls.


## Lab.15 implementation and recheck

Purchase bonuses are real accounting behavior in both editions. Configure up to ten amount thresholds and extra-time awards. The highest reached tier defines the total extra time for one Insert Coin purchase; thresholds do not stack. The customer rates dialog describes the offer. A purchase snapshots the promotion revision when opened. Changing or deleting tiers cannot change that purchase. Bonus increases occur inside the same SQLite transaction as the coin receipt and base credit. Retry, write-failure rollback, resumed delivery and late settlement after Done are tested. Base sales remain in the receipt ledger; promotional seconds have a separate history. This is an extra-time model; the reference's bonus-linked validity field remains outstanding.

Browser restore accepts a private settings TGZ up to 128 KiB. It validates before applying, rejects changed/expired reviews, checks hardware mappings and blocks active coin purchases. Expansion is bounded to 4 MiB. SQL constraints, design and bandwidth settings are checked before persistent changes. Issued vouchers, receipts, balances and administrator accounts are retained. The offline preview uses its own clearly identified JSON export and simulates the same review/restore flow without router keys. Larger TGZ files use the installer (1 MiB compressed limit); this remains settings recovery, not a full financial database restore.

System settings now sends real service-restart and router-reboot requests, with typed hostname confirmation, an active-purchase guard and a pending-network-change guard. Requests are recorded with the acting account. Detached native workers allow the response to arrive before the listener stops. Preview actions are explicitly simulated. The native command dispatch is verified with VM fixtures; no physical reboot is claimed. Hardware power-off and dashboard software updates remain unimplemented.

The supplied installation log reports successful portal/admin/ledger/firewall verification. Disabled blaze_wired_admin warnings indicate a disabled rule, which is preserved. A redundant restart after the installer's explicit stop can request deletion of an absent service. The normal install path now uses start, and selecting the already-current controller mapping does not re-register services or erase its health timestamp. Physical confirmation of these log changes remains paused.


## Lab.16 implementation and recheck

The supplied PORTAL DESIGN archive contains 14 HTML/CSS pairs. They are now interpreted as LPB presentation templates, rather than reduced to a reconstructed Blaze card. HTML/CSS paste and file import work in the same real/preview renderer. The adapter handles the supplied conditionals, loops and variables; it retains source colors, layout and labels, and binds their IDs/classes to Blaze guest operations. Live status, selected-slot price, multiple-coin purchase, explicit Done, pause/resume, rates and voucher redemption are tested across all 14 pairs. HTML/CSS limits increased to 64/32 KiB within the existing 192 KiB design limit. Existing designs are retained on upgrade.

This is compatibility with the supplied template contract, not execution of arbitrary LPB JavaScript. Missing header/footer includes are replaced locally. External fonts, missing custom images and unsupported directives/controls appear in designer diagnostics. Custom logo and sound configuration use existing Blaze uploads. Charging, paid-media and Android app controls remain outside product scope. Other LPB templates can use the same recognized contract; universal pixel/function parity for unknown dependencies is not claimed.

Customer policies now have actual backend enforcement in both editions: an absolute validity deadline independent of pause; a combined byte allowance; independent upload/download caps; explicit usage reset and an audit log. The guest portal shows remaining quota/validity and refuses new purchases when the policy is exhausted. Kernel quota reservations are committed before traffic is permitted. Normal restarts reuse counters; lost kernel state conservatively charges at most one unused 4 MiB reservation. Policy changes/pause settle actual counters, and recycled addresses do not inherit stale user limit rules. Rate policing has a 64 KiB burst and is not fair-queue shaping.

The offline preview supports saved policies, a traffic simulation, expiry, quota exhaustion/reset and permission checks. Isolated native tests exercise the packaged schema/scripts, nft quota counters, packet rejection, restart persistence, counter-loss behavior, validity and rate limiting. These do not substitute for physical throughput testing.

Remaining gaps include voucher/coin-plan automatic validity and quota assignment, voucher-based data top-ups, fair-queue shaping, domain access rules, MAC transfer, full timezone selection, dashboard software updates and hardware shutdown. Full commercial parity is still not claimed. No router installation or ESP flashing was performed.

References for the native enforcement primitives: https://wiki.nftables.org/wiki-nftables/index.php/Quotas and https://netfilter.org/projects/nftables/manpage.html. Theme source remains owner-supplied; its attribution and original HTML/CSS are retained in the private packages, not copied into the public repository.

## Lab.17 implementation and recheck

Coin-rate terms now include validity and data per pulse, with station defaults and per-controller overrides. Purchase terms are snapshotted at opening, validity starts on the first confirmed receipt, and multiple batches share that deadline. Data is added per pulse in the receipt transaction. Duplicate messages and failed writes cannot create duplicate or partial benefit grants. Confirmed late receipts use the captured terms. Expired/exhausted users can renew using an appropriate plan without manually resetting limits.

Voucher templates now carry validity after redemption and data per issued voucher. Unused-code redemption expiry remains a separate field. Issued terms survive template edits/deletion. Redemption atomically grants time and benefits once, and voucher management/printing exposes the issued terms. Top-ups add data and never shorten an existing validity deadline. Zero leaves existing restrictions intact. The Full offline preview simulates the same plan purchase/redemption lifecycle; the packaged APIs and SQLite transactions were tested in a VM.

UltraLight adds a compact edition, not another accounting implementation. It keeps the common ledger/authentication/driver backend and compact administration, with a fresh 73 KiB SQLite database. Measured package estimate plus reserve is 840 KiB with all mandatory dependencies preinstalled. Missing dependencies, limited available space, existing large portal designs and unsupported firewall facilities prevent installation. Small flash devices are not universally guaranteed compatible. Its preview is separate from the Full preview; vouchers, LPB designs and advanced management remain outside its compact UI.

Still outstanding: fair-queue shaping, domain access rules, MAC/session transfer, expanded timezone selection, dashboard software updates, hardware shutdown and other unimplemented reference controls. Bonus tiers still grant time, not separate tier-based validity. No claim of complete commercial LPB/EasyWiFi parity. No router changes or ESP flashing were performed.

## Lab.18 implementation and recheck

The supplied reference's bonus-validity field now has real transactional behavior. Each reached tier offers validity from the purchase's first confirmed coin. Increasing the reached tier can extend that deadline, never shorten it; extra batches and duplicate receipts do not restart it. Native tests cover failed-write rollback, captured promotion revisions, late delivery after Done and restore round trips. Customer rate dialogs and bonus history expose the added terms. Rate-plan eligibility still controls whether an already-expired customer may start a purchase.

Named timezones and NTP server configuration now work through native UCI. The catalog contains 446 names based on a pinned OpenWrt LuCI snapshot. Unknown/custom current rules can be preserved. Winter/summer offsets, invalid input rejection and service-failure rollback were checked in the isolated VM. The offline preview persists these choices and shows time in the chosen zone. No external NTP synchronization was attempted.

The new administrator activity view works in all three editions. It records actor, command name, timestamp and outcome for authenticated changes, including denied permission checks and Accounts actions. It excludes submitted values and credentials. The latest 500 entries can be filtered/exported; financial tables are not pruned. Intent recording fails closed before an action, while an unrecorded completion remains visibly requested/interrupted. It does not monitor login failures, external root/SSH commands or provide tamper-proof evidence.

Remaining substantive gaps include domain allow/block and walled-garden rules, MAC/session transfer, fair-queue shaping, per-vendo VLAN workflows, expanded portal asset/library tooling, authenticated remote monitoring, measured speed tests, dashboard software updates, hardware shutdown and full financial disaster recovery. No placeholder controls were added for those features. Router installation, network changes and ESP flashing remained paused.


## Lab.19 implementation and recheck

Domain access now has persistent exact-hostname allow/block rules, DNS resolution, native nftables enforcement and an offline simulator. Shared destination IPs are treated together. Blocks override paid access and allowances. Cached blocks survive DNS failure, while stale allowances close. Rules are bounded at 32 names, DNS work is separate from session accounting, and unchanged answers update RAM timestamps rather than flash. Backups restore rules and prior blocks; allowances await fresh lookup. Wildcard, per-URL and encrypted-DNS enforcement remain outside this implementation.

Administrator-only session transfer moves remaining time and restrictions atomically to a currently observed guest device. It settles native quota usage, rejects occupied destinations, expires review tokens and records transfer history. Late pending coin windows follow the recipient without rewriting historical receipts or introducing a permanent MAC alias. Tests cover failed database commits, retry rejection, active-purchase refusal, stale reviews, paused balances and delayed duplicate receipts.

Lite/Full now hides local AP controls without physical radio detection. Hot removal invalidates pending changes; hot insertion brings the page back on the next capability check. An unconfigured new radio still needs a native OpenWrt profile and driver support. Wired-only first installation is allowed; direct guest Ethernet binding only offers unused physical ports and retains rollback. Shared management/WAN ports are preserved. The preview simulates insertion/removal and LAN review/apply/rollback.

Still outstanding: fair-queue shaping, per-vendo VLAN workflow, broader portal media tooling, remote monitoring, measured speed tests, dashboard updates, hardware shutdown, full financial disaster recovery and self-service sharing. Full LPB/EasyWiFi parity is not claimed. Router installation, network changes and ESP flashing remained paused.

## Lab.20 per-vendo network workflow

Added reviewed controller-to-guest-VLAN binding, native bridge FDB purchase authorization, VLAN deletion guard and active-purchase guard. Offline preview supports changing customer VLAN and validating purchase eligibility. Standalone WAN tagging preserves native upstream settings; existing VLAN-filtered bridges preserve PVIDs. Shared unfiltered bridge conversion, unique per-vendo DHCP subnets and physical forwarding tests remain outstanding. The USB diagnostic panel is read-only; the supplied USB-to-RS232 adapter failed enumeration on the sample router, and raw modem-line coin support remains unimplemented. See Lab20-Test-Results.md for precise evidence.


## Lab.23 path diagnostics and physical AP reconciliation

Added real network-path/storage report and export to Lite/Full, plus a preview using saved simulated state. DSA CPU interfaces are excluded and rejected as guest trunk or direct-LAN choices. EW71 physical testing demonstrated VLAN20 SSID traffic, R3P DHCP and portal access after correcting AP bridge topology. The AP correction remains; temporary server/test-client changes were removed. See Lab23-EW71.md for evidence and remaining physical limits. Wider gaps such as fair-queue shaping, portal media library, dashboard updates and financial disaster recovery remain open; this batch does not claim full reference parity.


## Lab.25 media library and installation usability

Reusable media now has persistent upload/list/load/delete operations in Lite/Full, with preview, application to a draft and export. It shares the existing validated publish path; removing a library item does not remove published media. Storage and item limits protect the accounting reserve. The offline preview supports the same workflow and persistence. This closes the basic reusable library gap, not advanced image/video editing or unlimited media storage.

VLAN creation on an existing unfiltered bridge no longer requires an initial conversion. Review explains that all member cable ports carry the tagged VLAN. Native tests and browser tests cover create/delete/recreate VLAN20, alongside existing confirmation/rollback checks. Per-port isolation still uses the advanced workflow.

Offline dependency bundles now cover the three documented release/architecture profiles. Native APK and OPKG simulations passed without installation; actual flash-space and installation acceptance remain owner tests. Remaining gaps include fair-queue shaping, remote monitoring, dashboard software updates, hardware shutdown, financial disaster recovery and unsupported proprietary theme functions. Full reference parity is not claimed.


## Lab.28 financial migration

Added a real data-only customer/sales/voucher migration for a fresh destination, including preview modelling. Remaining purchased time is frozen as paused credit, historical receipt identities and used-voucher state are retained, and the destination hardware/accounts/network remain local. Empty-destination checks, review ownership/expiry, private staging, a saved recovery ledger and a common ledger lock protect the swap. It does not merge operating stores, synchronize live routers or implement general disaster recovery. Short-code voucher redemption/management now matches batch generation. Larger requested identity, scheduling, GPIO and unit-selector gaps remain open.


## Lab.29 operator input units

Coin rate inputs now expose minutes/hours and pesos, alongside seconds/centavos for existing operators. Overrides share the same integer conversion; money/time are never silently rounded. Station and per-user speed inputs use Mbps/Kbps with a visible effective native limit. Zero remains unlimited, and sub-minimum positive values are refused. Browser unit preferences persist without changing stored accounting. Full voucher time units and compact-edition coin rates use this same shared implementation. Native tests apply captured UI commands to the packaged API, accounting and nftables helpers. The portal preview consumes canonical seconds/centavos, and studio tests pass with the new controls.

Still outstanding: secure customer identity across randomized MACs and locations, broader scheduler actions, writable GPIO, general file management, online portal assets, merging active financial stores and other previously tracked gaps. No router deployment, ESP flashing or physical speed measurement was performed.


## Lab.30 daily promotions and installer bootstrap

Daily free-time and absolute price changes are implemented through native cron, SQLite transactions and a per-rule/local-day execution record. Free time goes to recently reachable guest MACs, can follow controller VLAN eligibility, preserves paused balances and skips blocked/exhausted/currently collecting customers. Gifts are adjustments rather than paid sales. Station/controller rate changes affect future purchases; a reset action restores station inheritance. Rule editing, disabling/enabling, due-only runs, conflict refusal and run history work in the shared UI and preview. Financial migration carries execution marks and preserves destination marks so a move cannot silently erase daily deduplication. Old infinite firewall cron workers are replaced with finite service restart dispatch.

Fresh installer web accounts use the entered SSH password through a stdin-only bootstrap, with an OpenSSL verifier and no new plaintext password file. Existing realms are preserved. Full reference parity remains unclaimed. Weekly/window-based rewards, arbitrary GPIO actions, general file management, online portal assets and secure identity across randomized MACs remain pending. Router installation, physical cron acceptance and ESP flashing were not performed.
