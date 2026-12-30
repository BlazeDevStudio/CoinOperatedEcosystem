# Lab.16 test results

Router installation, network changes, ESP flashing and physical tests remained paused. The controller BIN is unchanged from lab.11.

## Portal compatibility

All 14 supplied HTML/CSS pairs passed browser checks against the actual packaged customer scripts with a deterministic local API fixture: 15.2 and 15.3 Blue, Blue No Pause, Lime, Lime No Pause, Pink, Red and Red No Pause.

Checks cover template expansion, original markup/CSS, rates, two-controller selection, continuous 1+5+5+10 purchase, explicit Done, available pause/resume and voucher controls, and absence of JavaScript page errors. The standalone editor also passes raw HTML/CSS file import, publication and the resulting offline customer view. Legacy scripts/event attributes cannot execute; malformed templates produce visible diagnostics. These are functional compatibility tests, not a pixel-perfect comparison against missing LPB header/footer assets.

The packaged factory LPB design passed the actual OpenWrt theme validator. Existing component-layout editing, saved-theme round trips, image uploads, mute settings, widths and mobile layout tests passed. The packaged customer test retains one purchase across rapid pulses, pagehide and reload, with one explicit Done.

## Customer policies

Actual packaged shell/SQLite code ran under OpenWrt userspace with an isolated Linux 6.12.123 kernel and nft quota/limit modules. The VM had no external network device. Local test packets were directed through the generated customer enforcement chain.

Passed: separate upload/download rule creation; combined quota counter and exhaustion; no allowance reset on a normal policy-process restart; retention of a nonzero live counter; actual-byte settlement on policy edits and pause; conservative recovery after lost kernel state; absolute validity including paused sessions; invalid input rejection; explicit reset without changing purchased time; audit records; viewer write rejection; and removal of a stale policy when the neighbor MAC changes.

A forced SQLite reservation-write failure produced neither an authorization row nor a new kernel allowance. The generated download policer admitted 66,820 bytes out of 116,164 offered bytes in the bounded packet test, consistent with its 64 KiB burst allowance. Upload rules passed kernel validation; physical directional throughput remains untested. The run ended with SESSION_POLICY_KERNEL_TESTS_PASSED, LPB_FACTORY_VALIDATOR_PASSED and GUEST_TESTS_PASSED.

Offline tests passed validity while paused, combined data exhaustion, separate directional caps, explicit usage reset, audit history, browser reload persistence, role restrictions and phone width. Its one-second traffic simulation does not model kernel burst timing.

## Regression and packaging

Existing native accounting/controller/management, bonus transaction, role, voucher, settings restore and service-action regression cases passed. Browser regression suites passed names, slot rates and purchase snapshots, voucher lifecycle/printing, bonuses, restore review, system-action simulation, palettes, idle timeout, lamp schedules, source editors, and WAN/Wi-Fi/VLAN review/confirmation/rollback previews.

The Windows EXE compiled. Embedded Lite/Full packages, ESP BIN/source archive and esptool archive match their delivery files by SHA256. The embedded flasher reports version 5.1.0; it was not used to flash hardware. The existing Transport.cs CS4014 compiler warning remains. Both package manifests and delivery checksums are verified by the delivery script.

## Limits

Unknown LPB JavaScript, missing images/fonts and proprietary endpoints are not automatically implemented; the editor reports unsupported dependencies. Coin/voucher-plan automatic validity/quota assignment, data top-ups and fair-queue shaping remain separate gaps. Sudden loss of quota counters can charge up to 4 MiB of unused reserved data; normal service restarts preserve live counters. These are laboratory software artifacts, not commercial certification or evidence of physical installation.
