# LPB / EasyWiFi reference reconciliation — lab.13

Reference: owner-provided Blaze-admin-offline.html, LPB-admin-offline-WIP.html, Blaze-portal-editor.js and README in Blaze-LPB-Draft-2026-12-28. The bundled Blaze source retains the older editor; the current lab.12 network work was preserved. The README identifies browser-only CRUD and incomplete screens; those were not treated as working router features.

This is a feature-level reconciliation of the supplied recreation, not a claim of parity with the original commercial products.

| Reference area | Status after implementation | Evidence / remaining work |
| --- | --- | --- |
| Home / dashboard | Existing | Live sessions, sales, controller counts and seven-day chart. |
| My Profile / Guest Account | Partial | Administrator accounts exist; restricted operator roles and personal profile fields remain. |
| Active User | Partial | Time adjustments, pause/resume/revoke exist; aliases, data quotas, validity and per-user directional speed remain. |
| Express Voucher | Partial | One-use time vouchers and batches exist; price/data/validity templates and printed tickets remain. |
| Coin Settings / Bonuses | Partial | Rates and inactivity renewal exist; bonus tiers and per-vendo rate overrides remain. |
| Sub Vendo | Partial | Binding, configurable pins/LCD, health and lamp controls exist; friendly names and per-vendo rates/VLAN assignment remain. |
| Home and Splash source editors | Implemented in lab.13 | Line numbers, indentation, insertion tools, HTML/CSS edits and live preview; source syntax colors and drag-and-drop layout remain. |
| Portal design library | Implemented in lab.13 | Three router-saved themes with 384 KiB total budget; validated save/load/delete; separate publish; JSON import/export. |
| Portal media | Implemented in lab.13 | Logo and background PNG/JPEG/WebP uploads, clear controls and live preview; 16 KiB each. General media picker and arbitrary asset archive import remain. |
| Custom Sound | Implemented | Upload, preview, clear, repeat insertion sound; lab.13 adds independent mute switches retaining audio. |
| Responsive preview | Implemented in lab.13 | Phone/tablet/available-width modes; mobile editor layout verified. |
| VLAN / WAN / WiFi | Existing lab.12 | Native UCI forms with rollback; existing PVID changes, legacy switches, country/width and advanced Wi-Fi modes remain native. |
| Night Lamp | Existing | Per-controller on/off scheduling including midnight and manual override. |
| Income Reports | Partial | Date/slot filters, CSV and chart exist; cloud income-credit enforcement is excluded. |
| Logs | Partial | Receipt, collection and operator-adjustment logs exist; complete token lifecycle filters remain. |
| Other Settings / Domain Access | Remaining | Domain allow/block enforcement, sharing policies and explicit MAC transfer workflow require backend implementation. |
| General / Timezone | Partial | Brand, router hostname, presets and NTP exist; full IANA mapping and connectivity-gated portal policy remain. |
| Backup / Restore | Partial | Settings export and installer restore exist; browser restoration and financial disaster recovery workflow remain. Named-theme JSON export is separate. |
| Remote Monitor / Net Speed Test | Remaining | Local diagnostics exist; authenticated remote reporting and measured throughput remain. |
| Update System / Shutdown | Partial | Installer update/repair exists; dashboard update and power actions remain. |
| Activate / Media Center / Charging Station | Excluded from current PisoWiFi core | No external activation, charging product or paid-media dependencies added. |

## Recheck and UX changes

The actual admin and offline preview share the new studio. Browser checks cover draft versus publication, saved-theme reload, JSON round trip, logo upload, mute persistence, viewport modes and mobile width. A checkbox event-order defect discovered in testing was corrected. Router-side tests cover theme validation, listing, loading, deletion, and path rejection. No physical router installation or ESP flashing is part of this revision. The .50 test setup was removed at the owner’s request.
