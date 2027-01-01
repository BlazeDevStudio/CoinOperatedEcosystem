# Lab.22 serial controller integration

Router installation and ESP flashing were not performed. ESP firmware is unchanged from lab.11. This is a laboratory software build; physical electrical compatibility and pulse timing remain unverified.

## Setup

In Coin slots, detect devices, choose USB serial or onboard serial, and select the protocol. Console UARTs and ports assigned to another slot are refused. Discovery does not open serial ports. USB identity includes adapter identifiers, interface and physical USB path; reconnect at the same physical port can resolve a changed tty number. Moving to another physical USB port requires reviewing the mapping.

- **Blaze packet controller:** a programmable TTL UART or RS232 controller implementing POLL / WINDOW, ACTIVITY, COIN and ACK. Select its baud rate. A bare coin pulse wire is not a packet controller. ACTIVITY refreshes the purchase inactivity countdown; duplicate COIN receipts acknowledge the existing credit.
- **Direct modem-pin pulses:** a native helper reads DSR, CTS, DCD or RI and controls RTS or DTR. Select the logical edge, enable polarity, other output state, debounce and pulse-group gap. The initial form offers DSR / falling / RTS / active-high / other-output unchanged / 40 ms debounce / 400 ms grouping; these are editable settings, not verified wiring for your adapter.

DTR and RTS are outputs. Do not tie a coin signal directly to DTR merely because the supplied PC diagram shows a Y connection. RS232 and TTL voltage levels differ. Use a verified interface and isolation/level conversion appropriate to the exact hardware. A USB TTL cable with only RX/TX cannot perform direct modem-pin capture; use a programmable controller with the packet protocol instead. Coin acceptor power is not supplied from a serial control pin. Verify that loss of USB/power leaves the acceptor disabled using a hardware fail-safe.

The driver polls status at 2 ms and checks transition counters where available. Adapters without counters require a physical pulse-width test. Unsupported modem ioctls refuse operation. Debounce/group settings must match the acceptor. Input polarity means logical modem assertion, which may differ from the voltage seen on a connector.

## Continuous purchases and recovery

One Insert Coin action accepts repeated batches until Done, closure or inactivity expiration. Observed activity refreshes the idle countdown. Each accepted pulse is journaled durably before continuing; grouped receipts use the original purchase owner and its snapshotted rate, validity and quota. Retry does not create extra credit. Closing retains a short drain period for already-arriving pulses. Captured pending batches replay before hardware starts, including when the USB adapter is absent. Mode changes and uninstall are refused while captured batches await settlement.

Disk failure, backlog or a detected missed transition inhibits capture and requires reviewing the fault. In Coin slots, load the capture status and acknowledge a cleared fault only after checking wiring. This never deletes pending receipts. Unexpected power failure between the electrical edge and durable storage cannot be guaranteed lossless without an external durable controller; raw modem capture should not be described as certified financial hardware.

## Supplied firmware comparison

Experiments.zip was inventoried (14 BIN files and two text instructions). Four standard, unprotected SquashFS filesystems were readable: SmartFi Comfast EW71 and Ruijie 2.6.41, and LPB Lite Comfast EW72 v2 and RG-EW1200G Pro 3.19. SmartFi shell/CGI code showed board GPIO and remote controller state/inhibit handling. LPB executable strings exposed coin-pin/debounce and inhibit configuration names. Neither establishes your adapter wiring or a reusable USB RS232 protocol. Other containers were not decoded. No manufacturer executable was run, copied into Blaze or used as an electrical schematic. The new serial implementation is original Blaze code; musl runtime notices are retained in docs/licenses.

## Software verification

A network-isolated Linux VM ran the actual ledger, shell drivers and native capture loop. Tests covered 21 continuous simulated pulses, duplicate receipts, idle renewal, late credit to the original owner, durable replay and injected storage failure. A pseudo-terminal controller exercised the actual packet driver with 1+5+5+10 pulses, activity messages and duplicate acknowledgments. Mapping validation refused console ports, output pins as inputs, conflicting slot assignments and unauthorized fault reset. These are simulated electrical inputs, not a physical coin acceptor test.

The offline preview supports saving/loading serial mappings, simulated pulse bursts, disconnect/fault behavior and recovery. Browser checks cover persistence, continuous credit and mobile layout. Native helpers are cross-compiled for x86, x86_64, ARM, ARM64, MIPS and MIPSel; only x86_64 execution was tested. Installation selects one helper for the detected architecture. Driver/kernel availability still determines hardware eligibility.

## Build and delivery

Build native helpers with `python tools/build_serial.py PATH_TO_ZIG OUTPUT_DIR` using Zig 0.13.0. Pass that directory to the normal build entry point as `--serial-native OUTPUT_DIR`, together with the existing firmware, Arduino dependency, esptool and portal-template arguments. Source and binary hashes are checked before packaging. All three overlays contain the architecture choices; only one native helper is installed. Actual free storage and installed dependencies still determine UltraLight eligibility.

Use the versioned installer/package directory. Do not deploy during the current installation pause. Physical USB enumeration, correct electrical levels, inhibit behavior, pulse bursts, unplug/replug and power interruption remain for owner testing.
