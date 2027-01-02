# Lab.29 operator units

## Coin rates

Under **Coin rate**, choose the unit beside each value. For example, enter **2 Minutes** and **1 Peso** to credit two minutes and record PHP 1 for each pulse. Five pulses then credit ten minutes and record PHP 5. The customer still opens one continuous purchase and taps Done after inserting the desired combination of coins.

**Rates by coin slot** uses the same controls for a controller override. Inherited rates and receipt reports still show the effective time and money. New purchases use a changed rate; an already-open purchase retains its original rate. Changing a selector alone does not save a rate or change existing credit. Full's single-voucher time field also accepts seconds/minutes/hours. Batch vouchers already use minutes.

Time is stored in whole seconds, and money in whole centavos. Decimal input is supported when exact: 0.25 hours is 900 seconds; PHP 0.50 is 50 centavos. PHP 0.001 and a time that produces fractional seconds are refused. Scientific notation and negative values are refused. Coin rates retain the existing backend limits: 1–86,400 seconds and 1–100,000 centavos per pulse. These are presentation controls, not a change in the coin protocol or receipt ledger.

Odd stored values are preserved. A 91-second rate can be viewed in hours or minutes and saved unchanged without becoming 90 or 92 seconds. Unit choices are remembered in this browser. Another browser may choose a different display unit; configuration exports and financial migrations retain the same canonical integers.

## Bandwidth

**Network overview** offers a whole-station cap and, in Full, a default per-customer cap. **Sessions → Validity, data and speed limits** offers individual upload/download caps. Enter Mbps or Kbps directly; KiB/s remains an advanced option. Station/default caps apply independently to each direction, not as a shared bidirectional total. Individual caps coexist with those limits.

Mbps means 1,000,000 bits/second; Kbps means 1,000 bits/second. The existing router enforcement accepts whole KiB/s (1,024 bytes/second). Conversion rounds down and displays the effective cap:

| Entered | Stored cap | Effective bit rate |
|---|---:|---:|
| 2 Mbps | 244 KiB/s | 1.998848 Mbps |
| 10 Mbps | 1,220 KiB/s | 9.99424 Mbps |
| 8.192 Kbps | 1 KiB/s | 0.008192 Mbps |
| 0 | Unlimited | Unlimited |

A positive number below the smallest step is refused; it cannot accidentally save zero/unlimited. Maximum remains 1,000,000 KiB/s. Reopening a saved cap shows its effective stored value; it may differ slightly from the requested rounded Mbps value. This is the existing native policing mechanism, with its existing burst behavior, not fair-queue shaping or measured ISP speed. Hardware throughput was not tested.

## Build and tests

The shared `units.js` asset is packaged for Lite, Full and UltraLight and linked into both management entry paths by the installer. The offline previews inline that same packaged implementation. Financial storage, native command formats and controller firmware are unchanged. The designer uses canonical seconds/centavos rather than displayed minutes/pesos when rendering its customer preview.

Browser tests cover exact money/time, invalid precision, hours and slot overrides, odd-second preservation, unit switching, speed flooring, sub-minimum/invalid refusal, zero/unlimited, per-customer limits, reload persistence, mobile layout and compact administration. The native OpenWrt VM consumes commands captured by those controls, checks stored rates and nftables limiter values, credits coin receipts at the correct rate and confirms duplicate receipts do not grant credit. It also verifies an in-progress purchase keeps its original rate. Portal studio and customer-policy browser regression tests passed.

The Windows installer embeds the matching rebuilt packages. Resource hashes and packaged manifests were verified; esptool was invoked for its version only. Firmware remains the lab.11 binary. The existing C# warning CS4014 in Transport.cs remains. No router installation, network changes, ESP flashing or physical acceptance test was performed.

Measured payload estimates with the supplied template are UltraLight **648 KiB** plus **384 KiB reserve** (1,032 KiB), Lite **1,144 KiB** plus **1,024 KiB reserve**, and Full **1,156 KiB** plus **1,024 KiB reserve**, before missing dependencies. An exact 1 MiB overlay is now below the compact estimate and must be refused. A 1–2 MiB target must still have required dependencies preinstalled and enough actual free space. These are guarded installation estimates, not physical flash certification. The recorded EW71 capability profile still recommends Lite with its matching offline dependency bundle.
