# Blaze PisoWiFi 0.7.0-lab.17 — offline test results

Router installation, network changes, ESP flashing and physical tests remained paused. All results below are local software tests. The ESP8266 BIN is unchanged from lab.11.

## Passed

- Packaged OpenWrt APIs and SQLite transactions in an isolated VM: station/controller coin terms, inheritance/reset, plan bounds, immutable opening terms, first-receipt validity, multiple coin batches, duplicate receipt handling, failed-write rollback, late receipt after Done, restart/schema reapplication and exhausted-session top-up.
- Voucher plan issuing, immutable terms after edit/deletion, redemption-time validity, data grant, one-use redemption and atomic rollback when the benefit write fails.
- Settings export/restore preserves new rate/template terms without replacing receipts, credit or issued vouchers.
- Native nftables quota/limit tests: actual packet rejection, combined byte usage, directional policing, usage settlement, normal restart, conservative counter-loss recovery, pause/expiry, stale-neighbor cleanup and fail-closed database errors. The VM had no external network interface.
- Fresh UltraLight database: 1,024-byte pages; 74,752-byte ledger. Existing databases retain their page size and records.
- Full and UltraLight interactive previews: rate forms, continuous purchases, captured terms despite later edits, reload persistence, navigation and 390-pixel mobile layout. Full voucher template creation/redemption and viewer restrictions; UltraLight session actions, controller forms and Accounts screen.
- Continuous packaged customer portal: 1 + 5 + 5 + 10 in a single purchase, refreshed inactivity timer, no implicit Done on pagehide, reload recovery and explicit Done.
- Management regression: controller/customer labels, controller-specific rates, purchase snapshots, voucher batches, deadlines/revocation/printing, account roles and mobile layout.
- All 14 owner-supplied LPB HTML/CSS pairs: markup, prices, slot selection, continuous purchase, Done and available pause/voucher controls. Editor import/publication, offline customer interaction, legacy-script exclusion and unsupported-template diagnostics.
- Windows installer compiled. Embedded UltraLight, Lite, Full, ESP BIN, complete Arduino source ZIP and flashing utility match their standalone assets by SHA-256. The established esptool executable reports version 5.1.0; no flash command ran.
- Installer capability tests select UltraLight at 1,024 KiB available with dependencies present, and refuse 800 KiB or a missing SQLite dependency. These are capability-report fixtures, not physical router measurements.

## Storage and scope

The private UltraLight package has a conservative installed estimate of 456 KiB plus a 384 KiB reserve, totaling 840 KiB before any missing dependencies. SQLite, OpenSSL, uhttpd, flock and jsonfilter must already be available. Firewall4/nftables is required. A 1–2 MiB storage claim does not include installing those libraries, an existing large ledger, large saved themes or filesystem-specific erase-block overhead. Installation rechecks free space; physical fit remains owner validation.

UltraLight retains shared accounting/authentication and one controller with compact administration. It excludes the rich designer/LPB adapter, advanced network forms, reporting and vouchers from its UI. Full remains the voucher edition. The compact preview simulates operations; it does not connect to a router.

Quota crash recovery can consume up to 4 MiB of unused reservation after lost kernel state. Directional bandwidth enforcement is policing with a 64 KiB burst, not fair-queue shaping. Neither physical throughput nor physical coin pulses were tested.

The Windows compiler reports the existing CS4014 warning in Transport.cs line 34. No new compilation errors occurred. This is a laboratory build, not commercial certification or complete LPB/EasyWiFi feature parity.

## Reproduction

- `tests/plan-terms.sh`: run only in a disposable OpenWrt test VM with `BP_TEST_VM=1`, working UCI/jsonfilter and nft quota modules. Its guest identity is a local fixture.
- `tests/session-policies.sh`: isolated VM native kernel enforcement tests.
- `tests/plan-terms-ui.py <output-directory>`: Full/UltraLight previews, Playwright with local Edge.
- `tests/customer-window-ui.py <output-directory>` and `tests/management-extra-ui.py <output-directory>`: portal/admin regressions.
- `tests/lpb-themes-ui.py <output-directory> <owner-template-zip>`: supplied theme compatibility.

Build with `tools/build.py`. `--packages-only` emits all three router ZIPs and previews. The full build requires the existing ESP8266 toolchain/source dependencies, verified flashing utility ZIP and optional private initial-login verifier. Do not commit private login material or owner template archives.
