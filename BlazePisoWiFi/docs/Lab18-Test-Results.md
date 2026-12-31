# Blaze PisoWiFi 0.7.0-lab.18 — offline verification

No owner router was contacted, configured, installed or rebooted. No ESP was flashed. The controller binary remains unchanged from lab.11.

## Passed

- Native packaged accounting/API tests in a disposable OpenWrt userspace VM with no external NIC: bonus validity grants, opening snapshots, tier changes, duplicate receipts, transactional rollback after an injected validity-write failure, late receipt after Done and backup/restore of validity tiers.
- Restore-review checks reject later edits to coin-plan terms and bonus validity. Existing receipt/session balances are preserved.
- Administrative audit: completed and denied actions, denied role checks, successful account creation and role changes through the real Accounts script, password exclusion, latest-500 retention, and refusal before mutation if the intent write fails. Tests use synthetic credentials in an isolated realm; no owner passwords are used.
- Native UCI timezone/NTP save and reload: 446 catalog names, New York POSIX mapping, winter `-0500` and summer `-0400` offsets, two NTP servers, malformed server/zone/IPv4 rejection, and exact configuration restoration after an injected service-restart failure. Time-service processes are fixtures; no external NTP synchronization or physical clock test is claimed.
- Existing kernel quota/policing tests and coin/voucher term tests pass against the new package, including restart/counter-loss behavior, failed storage writes and permission checks.
- Full offline preview: bonus validity and immutable purchase terms; named timezone and NTP save/reload/validation; displayed time follows the selected zone; activity filtering, CSV export, secret exclusion, role denial and mobile layout.
- Full/UltraLight plan workflows, session/controller/account screens and mobile checks. Existing bonus snapshot, settings restore, stale-review and restart-simulation tests pass.
- All 14 supplied LPB theme pairs retain their markup, rates, slot selection, continuous multi-coin purchase, explicit Done and available pause/voucher functions. Editor import/publication and unsupported-template diagnostics also pass.
- Windows installer compiles and embeds matching UltraLight/Lite/Full packages, ESP BIN, complete Arduino dependency/source archive and established esptool utility. Resource SHA-256 checks pass. The utility reports version 5.1.0; no flashing command ran.
- Installer recommendation fixtures accept UltraLight with 1,024 KiB free and mandatory dependencies present, and reject 800 KiB or missing SQLite. Package manifests and delivered file hashes are checked separately.

The native tests found a BusyBox regular-expression repetition limit in the new NTP validator. This was corrected to use a separate length check; the final native save and rollback checks passed.

## Measured profile budgets

| Profile | Conservative payload estimate | Reserve | Dependencies |
| --- | --- | --- | --- |
| UltraLight | 464 KiB | 384 KiB | Must already be installed for the small-flash profile |
| Lite | 876 KiB | 1,024 KiB | Additional space if missing |
| Full | 888 KiB | 1,024 KiB | Additional space if missing |

Fresh compact ledger: 77,824 bytes (76 KiB). UltraLight's estimate plus reserve is 848 KiB. This does not certify physical flash fit or unlimited record capacity. Existing large ledgers/themes and filesystem erase-block overhead can require more space. New purchases still stop below the low-storage guard.

## Limits and reproduction

The named-zone catalog uses OpenWrt POSIX rules, not complete historical TZif data. Its pinned source and license are documented in `Timezones-Provenance.md`. The preview simulates operations and does not contact NTP servers or routers. The operational audit is bounded, excludes command arguments, and does not cover login attempts or external SSH/root changes. Requested/interrupted entries require inspection of the affected setting before retrying.

Run `tests/admin-gaps.sh`, `tests/plan-terms.sh` and `tests/session-policies.sh` only in a disposable VM with `BP_TEST_VM=1` and the required OpenWrt utilities/kernel modules. Run `tests/admin-gaps-ui.py <output-directory>`, `tests/benefits-ui.py <output-directory>` and `tests/plan-terms-ui.py <output-directory>` with Playwright and local Edge. Theme tests additionally require the owner-provided template ZIP.

The existing `Transport.cs:34` CS4014 compiler warning remains; there are no compilation errors. Physical router, real NTP synchronization, physical coin/LCD/relay and throughput tests remain owner work. Domain policies, MAC transfer and other remaining reference gaps are listed in the reconciliation document; this is not a claim of complete commercial parity.
