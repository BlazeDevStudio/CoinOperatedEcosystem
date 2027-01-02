# Lab.28 financial migration

Use Lite or Full on both routers, running this same Blaze version. This is a move to a fresh destination, not a merge of two operating stores. UltraLight omits the migration UI/backend to retain its compact footprint. Router installation and ESP flashing were not performed during development.

## Move to another router

1. Finish coin collection on the old router, wait at least 30 seconds, and ensure controllers have acknowledged their last coin batches. Leave no physical coins/messages pending in the controller. The router can inspect its own serial spool, not a disconnected ESP's private queue.
2. Stop customer access to the old system while retaining wired admin access (for example, disconnect its external customer AP or disable its customer SSID). This is an owner cutover step; export does not stop access automatically. Open **Backup → Move customer credit, sales and vouchers → Download financial migration**. Keep this JSON private: it contains customer identifiers, sales and usable voucher codes. Exporting is a point-in-time snapshot. Do not let customers spend credit on the source after the cutover snapshot. Routine live backups can be retained for recovery, but do not include later sales or usage.
3. Prepare the new router's guest network, controller pairings and administrator accounts separately. The new router must have no sales, issued vouchers or outstanding customer credit. The workflow refuses to erase or merge those records.
4. Select the JSON on the new router. Review customer count, frozen credit seconds, sales count, total centavos and voucher count. The review expires after five minutes.
5. Stop the old router from serving customers. Check the confirmation box and choose **Apply reviewed migration**. Do not operate both copies: an offline backup cannot prevent double spending across independent routers.
6. Allow the service to restart, then use **Check migration status**. Completion means the ledger was replaced; a queued message alone is not completion. Reconnect customers to the new guest network. Their time is paused until they resume from the customer portal.

Running credit is measured at the backup snapshot. It is restored as paused credit and does not tick down during the move. Absolute session validity and voucher redemption deadlines continue on their original dates; set both router clocks correctly. Quota usage retains its durable value, including any conservative reserved bytes described in the session-policy documentation. Old client IP addresses are cleared; the customer status/resume endpoints bind imported credit only after observing the same MAC on the new guest network. MAC changes still require the separate customer-identity work.

## Included and retained data

The file contains customer balances, names, time adjustments, transfer history, sales receipts, used/unused vouchers, issued voucher terms, purchase/bonus history, data/validity/speed policies, rates and voucher plans. Receipt sequence/nonce identities remain intact. Historical receipt insertion is performed with local credit triggers temporarily removed in the isolated staging database; importing history never grants that time a second time.

The destination retains its network, admin credentials, controller keys/files, controller definitions, domain rules, scheduler and MAC policies. Source controller keys and operating-system configuration are not imported. Historical source slot names remain in reports; configure the new hardware as needed. Portal assets/themes use the existing design export/library download workflows; they are not part of this financial file. Configuration-only backup remains separate.

## Validation and recovery

The upload is JSON data, never executable SQL or an uploaded SQLite schema. The router constructs a fresh database from its trusted local schema, loads an explicit table/column contract, checks field types, constraints, balances and SQLite integrity, then recreates local triggers. This does not authenticate a file's issuer: restore only the financial file you exported and retained. Current laboratory transfer limit is 8 MiB, with conservative space checks for staging and reserve. A compact device can refuse migration even if it can run normal sessions.

Review leaves the live ledger unchanged. Apply rechecks destination eligibility and pending purchases under an exclusive ledger lock. Normal shared ledger calls cannot cross the swap. A detached worker stops the service, saves `/etc/blazepiso/ledger-before-migration.db`, synchronizes storage and atomically replaces the ledger before restarting. A repeat apply is refused. The recovery file is retained and blocks another migration until explicitly resolved.

If status reports failure, inspect `/etc/blazepiso/migration-worker.log` and the live ledger before retrying. Do not overwrite the imported ledger with the recovery file after new sales have started. To recover a failed pre-use migration, stop Blaze, preserve both database files, and restore the saved ledger only after determining which one is authoritative. Settings-only restore/repair does not roll back financial data. Power-loss recovery, merging busy stores and automated migration rollback are not certified by this batch.

## Tests

The delivered logs identify actual isolated OpenWrt VM and browser runs. Tests exercise a source/destination move, active-purchase and occupied-destination refusal, corrupt/invalid balances and low-space refusal, review ownership, changes after review, asynchronous apply, retained hardware/account files, exact sales totals, paused balances, used vouchers, persistent receipt uniqueness, repeat-apply refusal and viewer denial. A migrated unused three-character voucher is redeemed through the real customer endpoint once; its second redemption is refused. The existing continuous multi-coin collection test checks the shared ledger lock change. No physical router installation, financial migration on a physical router or ESP flash was attempted.

The offline preview uses `blaze-preview-financial-v1`; real files use `blaze-financial-v1`. Each rejects the other format. The demo exports and restores the simulated sales/balances, offers **Preview only: simulate a fresh destination**, and persists the result across page reloads. It never clears data on a connected router.

Short voucher codes now pass the same 3–64 alphanumeric validation in customer redemption and voucher management. Existing 32-character codes remain valid. Longer codes should be used for ordinary operations; small code spaces are easier to guess. Batch generation still fails atomically on a collision rather than issuing duplicate codes; automatic collision retry and a single-voucher length selector remain open.
