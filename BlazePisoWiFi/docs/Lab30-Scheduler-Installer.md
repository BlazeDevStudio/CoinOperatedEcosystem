# Lab.30 scheduler and installer login

## Daily free time

In **Scheduler**, choose **Give free time**, a router-local time, a duration and a recipient scope. The action adds time to guest MACs whose kernel neighbours are REACHABLE, DELAY or PROBE at that moment. It is not a wireless station census: idle STALE entries and offline clients are skipped, and no probing or later catch-up is performed.

Choose all observed guest networks or a controller's current VLAN eligibility. An unbound controller accepts all guest links, as in the coin purchase workflow. A bound controller uses the router's existing ingress checks; separate DHCP networks use their corresponding neighbour interface. This is MAC-based eligibility, not verified identity per person or protection against MAC rotation.

Blocked customers, expired/exhausted customer policies and active coin collections (including the short receipt grace) are skipped. Eligible paused balances stay paused; active/new balances receive running time. This action grants time only: it does not remove deadlines, replenish data or change bandwidth caps. The run history shows the affected count, including zero if no one qualified.

Free time appears in time adjustments with a `schedule:rule-name` actor. It creates no coin receipt and adds no money to sales. Each rule/local calendar day has a unique execution record; retries, repeated minutes, restarts and re-saving that rule cannot award it again that day. Multiple distinct gift rules intentionally grant separately. Deleting a rule retains its execution history, so recreating the same name cannot bypass that day's guard.

## Scheduled prices

**Set a coin price/time rate** sets absolute seconds and centavos per pulse for the station or a controller override. The form uses the minutes/hours and pesos controls from lab.29. For normal promotions, change time and keep the recorded pulse value equal to the acceptor's real denomination.

Example: create a station rule at 07:00 for two minutes per PHP 1 pulse, and a second rule at 19:00 for one minute per PHP 1 pulse. Station changes affect controllers inheriting that rate. **Use station rate for a controller** deletes its override. A price stays in force until another rule or manual change replaces it; disabling/deleting a rule does not reverse an already-applied price or gift.

Open coin purchases retain their captured time/value. Price changes do not rewrite old receipts, purchased balances or pending receipt rates. Two enabled price rules for the same scope and minute are refused rather than relying on cron execution order. Use different times or disable the earlier conflicting rule.

## Execution and maintenance

Schedules run daily in the router's local clock/timezone. Set the clock correctly in native OpenWrt/system settings before enabling promotions. A clock before 2024 is refused. Missed minutes are not replayed; this is a daily point-in-time action, not an ongoing signup reward or a weekly recurrence engine.

**Run if due** uses the same server-side minute and dedupe checks as cron. The web client cannot supply a run date. Edit and enable/disable controls retain execution marks. Native cron must be present; unsupported images show it unavailable. Other root cron entries are retained. Enabled rules are refreshed on Blaze startup, without starting a new cron daemon for a fresh installation with no enabled rules.

Free-time and price changes commit their effects and execution record in one SQLite transaction. A failed write rolls back both. Cron update failure restores the prior rule definition. Lamp commands disable the older lamp schedule for that controller. Firewall rebuild/restart/reboot use finite detached dispatch; the old endlessly running `gate` cron command is no longer generated. Maintenance can disconnect the dashboard. A `dispatched` record is not proof that a reboot or hardware action completed, and interrupted external actions are not retried automatically.

Rule definitions persist in the local ledger; they are not included in the older settings-only archive. Financial migration retains destination rule definitions and imports/merges daily execution marks, preserving source and destination marks against replay. Gift adjustments move with the financial ledger. Prepare destination controller bindings and clock separately before resuming customers. Back up/recreate rule definitions separately when moving hardware; bulk rule import and weekly scheduling remain open.

## Initial web password

For a fresh web account store, the Windows EXE creates username **admin** with the SSH password entered during that installation. Later password/account changes belong in **Accounts**. An existing realm, including a realm retained from an earlier installation, is preserved during update/repair. Changing the router's SSH password later does not synchronize the web account automatically.

The SSH credential is carried in a framed stdin stream over the pinned SSH connection, not interpolated into the remote command or written to a plaintext file. After dependencies are available, OpenSSL derives a salted SHA512-crypt verifier for first initialization. Temporary input buffers are cleared and only the verifier is retained on the router. The first password must be a nonempty single line of at most 128 UTF-8 bytes. The bootstrap helper is installation-only and is not retained as an extra runtime module.

Standalone ZIP installation cannot infer an SSH password. The install script provides `bootstrap-stdin` as its second argument for a caller explicitly supplying the password through stdin; the EXE handles that automatically. Without that mode, the package's existing initialization path applies. No physical router password was changed in this development session.

## Evidence and limits

The supplied logs cover isolated OpenWrt and headless browser tests. Native tests cover same-day and concurrent duplicate attempts, next-day grants, paused balances, exclusions, no sales inflation, injected SQL failure/retry, cron-update rollback, price conflict refusal, open-purchase snapshots, controller pricing/inheritance, scoped VLAN eligibility, finite maintenance dispatch and preservation of other cron jobs. The VLAN/FDB and service operations use controlled fixtures; physical forwarding/relays/reboots were not tested.

Installer tests check the compiled EXE's stdin framing, unchanged overlay bytes and multiline refusal. A pipe into the actual packaged bootstrap helper verifies the initial password hash, treats shell metacharacters literally, leaves no new plaintext password file and preserves an existing realm. Financial migration tests retain source and destination scheduler marks along with balances, sales and vouchers. Preview tests exercise due-time simulation, repeated/resaved rules, price changes, exclusions, disable controls, reload persistence and next-day behavior. Existing portal, unit and migration workflows were checked against the rebuilt assets.

The installer embeds the actual profile ZIPs and dependency bundle. Package manifests, embedded hashes and the unchanged lab.11 ESP firmware hash are checked. The existing C# CS4014 warning in Transport.cs remains. Router installation and ESP flashing are paused; no live deployment or commercial certification is claimed.
