# Lab.19 test results

Scope: domain access rules, administrator MAC/session transfer, detected-radio-only AP settings, dedicated external-AP LAN binding and wired-only installation selection. Router installation, router network changes, ESP flashing and physical tests were not performed. ESP BIN remains byte-identical to lab.11.

## Passed

- Windows installer compiled against the real UltraLight/Lite/Full packages. Embedded packages, ESP BIN/source and established esptool ZIP match their external files. Esptool version invocation only; no COM port access. Storage eligibility accepts a 1 MiB fixture only when dependencies/footprint permit it and refuses insufficient space or missing dependencies.
- Disposable VM with native OpenWrt UCI/BusyBox/SQLite userspace and Linux 6.12.123 nftables, with no external network interface. Session transfer tests cover exact-once move, injected commit failure/rollback, existing-value destination rejection, guest neighbor/IP mismatch, stale review, active purchase refusal, paused time, quota reservation settlement, policy preservation and late duplicate receipt ownership.
- Domain rules reject malformed/wildcard/private-only DNS input, populate real kernel sets, retain cached blocks on lookup failure, expire stale allowances, remove rules and survive settings backup/restore. Actual generated gate rules load successfully; packets to a locally simulated blocked destination are rejected and pass after the block is removed. DNS answers and neighbors are controlled fixtures, not live Internet results. Full guest-to-WAN HTTP/TLS routing remains a physical test.
- Physical radio fixture removal hides stale UCI radios; insertion restores detection. First-install selection returns no radio for wired-only hardware and the matching radio when present. Native UCI network tests reject radio removal after review, preserve unrelated profiles/credentials, exercise DHCP/static/PPPoE edits and rollback, bind an unused Ethernet fixture, reject duplicate/unsafe binding, and restore a removed direct binding. Network service reloads are fixtures; this is not a complete physical first-install test.
- Full and UltraLight browser previews: reviewed session transfer, paused preservation, restriction/usage preservation, duplicate rejection, saved domain editing/removal and invalid hostname rejection. Full preview models domain decisions, radio insertion/removal, missing-radio rejection and direct LAN binding. Restricted account operations are denied. Reload, direct-link navigation and compact layout are checked. No network requests are made by preview simulations.
- Regression checks: native quota admission/exhaustion/rate policing/restart/counter-loss behavior; transactional coin and voucher validity/data terms; bonus snapshots and late receipts; restore stale-review detection; audit privacy/outcomes/retention; named timezones and NTP rollback. Browser tests cover continuous 1+5+5+10 purchase/Done behavior, plan terms, customer limits, vouchers, promotions, permissions and network recovery.
- All 14 supplied LPB 15.2/15.3 theme pairs exercised: original markup/styles, coin workflow, rates, slot selection, supported pause/voucher controls, editor import/publication and unsupported-template diagnostics.
- Package manifests and delivered SHA256 checksums verified. No placeholder archives or mock executable were created.

## Measured footprint

| Profile | Package estimate | Free-space reserve | Total before missing dependencies |
| --- | --- | --- | --- |
| UltraLight | 500 KiB | 384 KiB | 884 KiB |
| Lite | 912 KiB | 1,024 KiB | 1,936 KiB |
| Full | 924 KiB | 1,024 KiB | 1,948 KiB |

Fresh UltraLight SQLite database: 83,968 bytes (82 KiB), included within the reserve. Mandatory dependencies must already exist for very small devices. Filesystem overhead, existing data, future accounting growth and physical hardware remain relevant; universal 1 MiB fit is not claimed.

## Limitations and remaining checks

Domain rules are exact-hostname DNS-to-IPv4 destination rules. No wildcard, URL-path, HTTPS hostname or encrypted-DNS filtering is claimed. Shared addresses affect other sites on that address. Allow-before-payment is limited to TCP 80/443. On DNS failure old block addresses remain; allowance closes after three minutes. Unchanged DNS refreshes do not repeatedly write flash.

A newly detected Wi-Fi card needs a working driver and a matching native OpenWrt radio profile before SSID editing. The UI reports unconfigured hardware rather than guessing its capabilities. Direct LAN binding requires a dedicated unused physical port; shared management and WAN ports are not moved. Advanced network forms remain Lite/Full features.

Physical acceptance still requires installer deployment on a wired-only device, actual radio hotplug, external AP LAN/VLAN traffic, domain HTTP/TLS reachability and live customer-device transfer/throughput. These were intentionally left to the owner. The existing Transport.cs:34 CS4014 compiler warning remains; the build succeeds. No commercial certification or full LPB/EasyWiFi parity is claimed.

Reproducible product tests: tests/access-rules.sh, access-rules-ui.py, network-settings.sh, network-ui.py, session-policies.sh, session-policies-ui.py, plan-terms.sh, plan-terms-ui.py, admin-gaps.sh, admin-gaps-ui.py, benefits-ui.py, management-extra-ui.py, customer-window-ui.py and lpb-themes-ui.py. Native VM logs are included in the delivery.
