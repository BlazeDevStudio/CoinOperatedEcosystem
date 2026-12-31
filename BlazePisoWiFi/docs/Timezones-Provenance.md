# OpenWrt timezone catalog

`openwrt/timezones` contains a compact `name|POSIX-rule` conversion of [LuCI zoneinfo.uc](https://github.com/openwrt/luci/blob/6a364d2e695f477edc59318caa7c2caf03328e86/modules/luci-base/ucode/zoneinfo.uc), plus UTC. The 445 source mappings are unchanged; the output contains 446 names. Source commit: `6a364d2e695f477edc59318caa7c2caf03328e86`.

Source file SHA-256: `54162a073660ea65706aa920a10cfbd3ee4d345e1e4ab3bed8a8d56c9cab3863`.

LuCI is an OpenWrt project. Its Apache 2.0 license is retained in [LuCI-LICENSE.txt](licenses/LuCI-LICENSE.txt) and as `LICENSE-LuCI` inside the Lite/Full overlay archives. Blaze modifies the representation to a plain delimited list; it does not bundle the LuCI runtime.

Reproduce with `python tools/import_timezones.py <local-zoneinfo.uc> openwrt/timezones`. The product build does not download timezone data. Review and pin a new upstream snapshot when updating the catalog.

These are native OpenWrt POSIX timezone rules, not the full historical IANA TZif transition database. Future political changes require catalog updates; rule-only zones cannot represent every irregular historical or future transition. The relevant upstream database is maintained by [IANA](https://www.iana.org/time-zones). UltraLight omits the large selector/catalog and retains the existing small preset fallback.
