# Blaze PisoWiFi 0.7.0-lab.2

## Install

Run BlazePisoWiFi-Installer.exe on 64-bit Windows 10 or 11. Select the USB Ethernet adapter and click **Discover**. Choose the router, enter its root password, and click **Connect**. Verify the SSH fingerprint against the router before trusting it. The authenticated probe displays the model, installed OpenWrt version, CPU, package architecture, memory, mapped flash, writable space and peripherals. A directly connected router address can also be entered manually.

Choose the recommended edition or Lite and click **Install / Update**. The installer uses its embedded edition archive over SSH. Both editions use the same ledger and controller protocol. **Verify** checks the guest firewall, HTTP listeners and SQLite integrity. Click **Dashboard** and keep the installer open while using the SSH tunnel. **Export log** saves the installation log.

Join **Blaze PisoWiFi Lab** and open [the customer portal](http://10.6.200.1/). Unpaid HTTP requests on this guest network open the captive page. Operators can open [the dashboard](https://10.6.200.1/admin/). Entering the guest address with `/admin` over HTTP opens the HTTPS sign-in page. In the connected Windows installer, click **Web login** to view the generated admin password and the SHA-256 fingerprint of the router certificate. Compare the fingerprint before trusting the self-signed certificate on first use. The username is `admin`.

The installer prefers 10.6.200.1 and chooses an unused alternative subnet if necessary. **Web login** shows the installed address. OpenWrt management stays on its original network. To move an existing guest subnet, finish active sessions and coin windows, then run `sh /usr/lib/blazepiso/set-address 10.6.200.1` over the management SSH connection. Reconnect guest clients for a new DHCP lease and update each controller pairing to the new address.

The required components are firewall4, nftables, a working routed upstream, an enabled AP-capable radio, SQLite 3.38 or newer, uhttpd and the OpenSSL command line. Missing installable dependencies come from the router's configured package feeds. The lab build refuses flow offloading. It installs portable shell and web assets. No router image or bootloader is written. Resource checks use free writable space plus an allowance for dependencies and the ledger. Flash size is estimated from the mapped MTD region or a detected backing device where available.

## Operate

Open **Portal designer** in the dashboard to customize the hotspot name, announcement, labels, footer, colors and visible controls. Blue, lime, pink and red palettes follow the supplied portal reference. The preview uses the guest page with a sample session and the station rate. **Publish to guest portal** applies the entire design in one operation. Existing open pages load the design on refresh. **Use factory design** stages the defaults for preview. Settings backups include the published design.

The buyer can tap **Insert Coin** to open the only online slot or choose among multiple online controllers. The dialog reports the router's remaining coin-window time. One accepted pulse credits one coin using the rate in effect when the window opened.

Set seconds and centavos per coin (one accepted Coin In pulse) in the dashboard. **Open coin slot** reserves a slot for the guest's observed IP and MAC. The rate is fixed for that window. One burst produces one immutable receipt. Receipt insertion, sales recording and time credit share a SQLite transaction. A matching retry returns the same sequence. The kernel authorization set expires automatically and is refreshed by procd's gate service. Offline accounting uses the router clock. Correct the clock before taking payments.

Full adds transaction history, daily sales, vouchers, multiple named slots and individual bandwidth limits. A bandwidth value of zero disables that limit. Bandwidth policing requires the corresponding nftables kernel support. The test router retains receipts from simulated laboratory coins. Fresh installations start with an empty ledger.

## Controllers

- **Wireless ESP8266.** The compiled image targets an ESP8266 with 4 MB flash and the 4M/1M LittleFS layout. **Refresh USB** and **Flash ESP** identify the chip via esptool before writing. The installer retrieves a checksum-pinned Windows esptool on first use. Firmware flashing preserves other flash sectors. Back up an existing controller before replacing its application.
- **Pairing.** In the dashboard configure the ESP slot and obtain its private pairing key. The physical USB console is 115200 baud. On a new laboratory board, send `PAIR <guest-router-ip> <64-hex-key> [slot-id]` over USB. Omit the slot ID for slot1. Use a separate named slot and pairing key for each additional Full controller. This joins the Blaze lab guest SSID, stores the pairing and initializes storage on a fresh, unmounted controller. Use a private console without session recording. `STATUS` reports Wi-Fi, authenticated polling, pending events and bench mode. USB bench mode leaves the relay and coin input disabled.
- **Physical setup.** The local WPA2 setup AP is named BlazePwifi-Vendo followed by its chip ID. Request its password with `SETUP` on physical USB. From a device connected to that AP, open its gateway IP and sign in as admin using that password. Set the router address, slot ID, pairing key, Wi-Fi credentials, the two explicit Coin In and Enable/cutoff GPIOs, measured input edge, output active level and pulse timing. Validate the actual board wiring first. Reconfiguration preserves pending evidence. Explicitly initializing storage is appropriate only on a blank controller with a verified backup.
- **Onboard or USB serial.** Choose the mode and click **Set slot**. Select the detected device and baud rate. The router refuses recognized kernel consoles, inittab consoles and unavailable UARTs. The attached controller sends an ASCII line `POLL` and receives `WINDOW <token>` or `WINDOW -`. For each accepted burst it journals an event and sends `COIN <16-lowercase-hex-nonce> <32-lowercase-hex-window> <1..20-pulses>`. Retain it until the matching `ACK <nonce> <window> <pulses> <sequence>`. Retry the exact original event after reconnect. This protocol requires a dedicated trusted serial link.
- **Onboard GPIO.** Choose GPIO only on a board exposing an unused chip and verified lines with libgpiod v1 tools. Enter explicit input and inhibit lines, edge, enable level, debounce and group interval. The driver rejects reserved or ambiguous assignments. Hardware must hold the acceptor inhibited when a GPIO line is released, the board boots or power fails. Match logic voltage to the board specification and isolate a higher-voltage acceptor through a suitable interface. A physical acceptance test is required for each wiring layout.

## Recovery

**Backup** exports a private settings archive containing rates, controller keys and driver mappings. Protect it as a credential. **Restore settings** reapplies rates and validated slots. Conflicting keys or unverified physical mappings require operator reconciliation. The settings restore preserves receipts and purchased time.

The authoritative database is `/etc/blazepiso/ledger.db`. For a private, transaction-consistent financial backup, run `sqlite3 /etc/blazepiso/ledger.db ".backup '/tmp/blaze-ledger-backup.db'"` as router root, copy the resulting file over SSH, and remove the temporary copy after verifying it. Restoring a stale ledger can duplicate previously settled events. Reconcile the router and controller receipts before any manual disaster recovery.

**Repair** reapplies the package. **Uninstall** removes product services and product-owned UCI sections. It retains the ledger, private keys and pre-install snapshots under `/etc/blazepiso`. Before-first-install snapshots include network, wireless, DHCP and firewall settings. Use them for manual recovery after checking for subsequent unrelated changes. Installed shared distribution packages remain available to other software.

## Build

The build entry point is `python tools/build.py --out dist`. Windows packaging uses the .NET Framework C# compiler, Python 3, PuTTY Plink and its accompanying LICENCE, and Arduino CLI with ESP8266 core 3.1.2. Install the board platform from its official index. On Windows, use a short build path for the Xtensa toolchain if the compiler cannot find standard headers. The firmware sketch is `controller/RemoteCS/RemoteCS.ino`. The separate controller archive includes the sketch, all project headers, the pinned ESP8266 platform distribution, and its Windows tool archives. `--packages-only` rebuilds just the router ZIPs. `--firmware PATH` packages a previously compiled matching firmware.

## Source recovery

The structured designer and guest styling draw on the original BlazePwifi Portal Builder and customer page from BlazingSystems-Experiments commit `6d4c9b487af4d768c4d7627654d119417fcc6e00`. The supplied 15.3 portal examples informed the compact layout, palette choices and coin dialog. No WiFi5 firmware or third-party portal scripts are required.

The photographed Universal Wireless Board V03 labels D6 as Coins, D7 as Set Pin, D5 as Button and D0 as Night Light. Its printed coin-switch settings are NC and Fast. In the provided NodeMCU board definition D6 maps to GPIO12 and D7 to GPIO13. Configure the latter for Enable only after confirming the actual interface, voltage and active level. The remote ESP uses Wi-Fi and its own pairing key. A router-side USB port or UART is optional for that mode.

The router firewall table replacement, guest-neighbor lookup and customer timer were adapted from CoinOperatedEcosystem PR 49, commit `aeb8ff11b2f5db9a5f86280ab62ab988245f3919`. The ESP sketch, guarded GPIO handling, pulse capture, quarantine and persistent sequence records come from BlazingSystems-Experiments PR 400, commit `169f4981b9435ccaca5be25c1e68254103ead1fd`. The HMAC adapter in InterconSecureWire.h comes from the PR 49 INTERCON implementation. The original Blaze MIT license accompanies the source. PuTTY's license is embedded with the installer. Board packages retain their upstream notices.

For the complete source and tool archive, add --esp-index PATH/TO/package_esp8266com_index.json and --esp-downloads PATH/TO/downloads/packages to the build command.

The earlier Python bridge and its historical receipt format served as design references. This product uses its own BP1 event protocol on both ends. Historical INTERCON and JuanFi installations must use matching firmware or an explicitly compatible adapter.
