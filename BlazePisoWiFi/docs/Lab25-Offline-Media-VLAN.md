# Lab.25 installation, media and VLAN update

## What changed

The installer embeds the actual Lite, Full and UltraLight packages and a separate dependency ZIP. Supported offline dependency profiles are:

| OpenWrt | Package architecture | Manager | Reference |
|---|---|---|---|
| 25.12.2 | mips_24kc | APK | EW71 |
| 25.12.2 | mipsel_24kc | APK | R3P |
| 24.10.1 | mipsel_24kc | OPKG | Ruijie |

Profiles match the exact OpenWrt release and package architecture, not the generic CPU string. Packages include the dependency closure for SQLite, OpenSSL, ip-bridge, flock, jsonfilter and uhttpd. Existing packages are retained. No kernel modules are bundled. Other profiles require a matching bundle or dependencies already installed; the Windows installer refuses missing dependencies without a matching bundle.

The target verifies original signed OpenWrt indexes, checks the bundle hashes, and runs the native dependency solver before installation. APK uses `--no-network`; OPKG uses only local package paths and no network feeds. No signature bypass is used. APK plans that replace existing packages are refused because the space estimate covers missing packages only. Dependency installation is not automatically undone if later Blaze verification fails; the existing Blaze configuration rollback still applies. Do not remove shared dependencies blindly during recovery.

The sampled EW71 reports 8,820 KiB free. Missing dependencies total 6,636 KiB, the Lite payload estimate is 1,056 KiB, and the reserve is 1,024 KiB: **8,716 KiB required**. Installation rechecks available space; new files or a changed package inventory can make the device ineligible. Physical installation and filesystem erase-block overhead remain unverified. UltraLight requires its core dependencies preinstalled: its payload estimate is 632 KiB plus 384 KiB reserve, not a promise that every 1 MiB device fits.

## Using the update

Open the new EXE, connect, and inspect the edition recommendation. Installation remains the owner's choice; this development batch did not install anything. The EXE contains the dependency ZIP; no separate download is needed for the supported profiles. Keep `BlazePisoWiFi-OfflineDependencies.zip` with the standalone packages. For manual installation, extract the matching dependency TGZ alongside the overlay's `install.sh`, producing a sibling `dependencies` directory. Keep all indexes and checksums intact. The original standalone script can still use normal online feeds when no local bundle is supplied.

In **Portal designer → Reusable media library**, name and upload an item, select where to use it, apply it to the draft, then publish. Supported files: PNG/JPEG/WebP up to 16 KiB each and MP3 up to 24 KiB. The library permits 24 items and 384 KiB total, subject to 512 KiB remaining storage. HTML editors retain their own size limits. Sound playback requires browser permission/user interaction. No music is supplied by this batch.

Library deletion leaves the published embedded copy intact. Download items before moving routers or uninstalling: the reusable library itself is not included in settings-only backups. Published design export retains its embedded assets. These features are available in Lite/Full; UltraLight keeps its compact UI.

For VLAN20, select the existing upstream bridge, enter **20**, choose **guest**, review, apply and confirm within 120 seconds. An unfiltered shared bridge needs no preliminary conversion. Native LAN/WAN addresses and untagged membership stay unchanged. Tagged traffic crosses all member cable ports, including WAN if it belongs to that bridge; use the advanced bridge workflow when individual tagged ports must be selected. The external AP must tag its intended SSID with the same VLAN. This update does not itself recreate a VLAN on a physical router. Existing vendo bindings must be removed before deleting their VLAN. An unconfirmed network change rolls back automatically.

## Validation

- Packaged OpenWrt VM: media upload/load/list/delete, invalid names/types, item limit, low-storage refusal preserving the previous file, and viewer-role denial passed.
- Packaged OpenWrt VM: network configuration suite passed, including shared-bridge VLAN20 create/delete/recreate and confirmation.
- Disposable VM with package-manager fixtures: wrong release/architecture, corrupted manifest, empty package inventory, untrusted index, solver failure and planned package replacement were refused. Check mode did not install; install mode required the offline command path.
- Physical EW71 APK and Ruijie OPKG: original index signatures and native offline dependency simulations passed. Their logs contain the package manager's word “Installing”, but commands used `--simulate` / `--noaction`; no packages were installed.
- Browser preview: media upload, publish, reload persistence, byte-identical download, safe deletion, VLAN20 recreation and mobile width passed. Existing studio draft/publication, named themes, import/export and mute behavior were checked.
- Windows EXE: compiled; embedded assets matched external hashes; bundled esptool ran its version command only; UltraLight refusal/selection and EW71 Lite recommendation were checked. Existing compiler warning CS4014 remains in Transport.cs.

No router software deployment, network configuration change or ESP flashing was performed for lab.25. The ESP binary remains lab.11. End-to-end offline installation and physical forwarding are still owner acceptance tests. The R3P bundle was assembled and checked for consistency, but its native package simulation was not rerun in this batch.

## Rebuilding and provenance

`tools/prepare_dependencies.py PROFILE --out DIRECTORY` downloads unmodified official OpenWrt indexes and packages. APK preparation requires apk-tools 3 on the build host; it only queries indexes, never installs packages. Run it once for each profile listed above. `tools/build_dependencies.py DIRECTORY OUTPUT.zip` creates the three-profile bundle. Feed contents can change: retain the prepared files and resulting hashes to reproduce a particular build.

Pass `--dependency-bundles OUTPUT.zip` to the normal `tools/build.py` command along with its firmware, native helper, Arduino source and esptool inputs. Each dependency TGZ includes `provenance.json`, original signed indexes, package license metadata, `UPSTREAM-NOTICES.txt`, and SHA256 sums. Official feeds: https://downloads.openwrt.org/ . Source tarball mirror: https://sources.openwrt.org/ . Preserve package-specific license/source obligations when redistributing; these laboratory artifacts are not a stable commercial release.
