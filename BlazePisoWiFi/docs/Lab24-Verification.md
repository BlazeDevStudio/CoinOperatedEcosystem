# Lab.24 service verification and VLAN20

## Installation failure fixed in this build

The supplied lab.22 log showed the native serial helper and firewall check succeeding, followed by Service verification failed. Live inspection established that check-web still required old literal-address redirect rules. The current gate uses guest_links/portal_addresses sets and DNAT to the primary guest listener for multiple subnets. The stale check rejected this valid layout before testing listeners, and the installer restored lab.21. The disabled blaze_wired_admin messages were informational, not this failure's cause.

The verifier now checks both explicit DNAT mappings, primary address membership, customer HTTP, loopback admin HTTP, certificate presence, and authenticated HTTPS returning 401 when no credentials are supplied. HTTP operations have bounded timeouts. A portable child-process watchdog bounds the TLS check without requiring the timeout package. Each failed component reports its name. Missing or incorrect rules remain failures; the fix does not bypass verification or authentication.

System settings → Check services invokes this same read-only check for an administrator. The offline preview labels its results as simulation and models success/failure. This is not a repair/install action. Lab.24 installers embed the corrected check in UltraLight, Lite and Full.

## Persistent R3P VLAN20

The user had configured VLAN20 with eth0.20, a DSA CPU conduit rather than the tested bridge path. After backing up network/DHCP/firewall/Blaze configuration, the existing bpv20 profile was corrected to type 8021q, parent br-lan, VID 20, name br-lan.20, role guest. br-blazeguest now includes br-lan.20 instead of eth0.20. Network configuration was committed and reloaded with a rollback worker; the corrected configuration was explicitly kept after checking management access and bridge membership.

Existing LAN/WAN addresses and untagged traffic remain. Tagged VLAN20 traverses the existing unfiltered br-lan ports; this is not a lan2-only isolation policy. Guest DHCP remains the shared 12.6.20.0/24 pool. The EW71 at 192.168.68.61 retains its lab.23 management/guest bridges and test vendo 1 VLAN20 binding. The unrelated VLAN13 profile and Ruijie were not changed.

Physical Windows Wi-Fi testing obtained 12.6.20.97 from the R3P and loaded http://12.6.20.1/ with HTTP 200 after the saved configuration was reloaded. The temporary laptop WLAN profile was removed afterward; the R3P VLAN configuration remains. Saved UCI and runtime membership were checked again after confirmation. No router reboot, paid internet, throughput or isolation test is claimed.

## Test results and current router version

The corrected check was executed read-only against the live R3P and passed captive DNAT, customer portal, local admin and authenticated HTTPS. It was not installed. The R3P still runs lab.21 because previous attempts rolled back and software installation remains paused.

Isolated tests use the packaged checker and reject missing chains, legacy rules, missing HTTPS mappings, absent portal address, failed customer/admin listeners, TLS failure and unauthenticated HTTP 200. Browser tests exercise service-check success and failure. Embedded installer resources are compared with the delivered packages. ESP firmware is unchanged from lab.11 and was not flashed.

Private pre-change configuration backup: Downloads/BlazePisoWiFi-Private-Recovery/R3P-before-VLAN20-lab24.tgz. Restore only on the original R3P if reverting this VLAN change; the archive contains private configuration and is not in the public source archive. Lab.24 is laboratory software, not full LPB/EasyWiFi parity or commercial certification.
