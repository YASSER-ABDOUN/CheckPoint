# Schema migration

## Schema 4 in 0.3.1

An immediate writer transaction rechecks user_version before changing tables. The existing scripts 001–003 are unchanged. A second read-only connection takes a consistent pre-upgrade SQLite copy with an integrity check. For schema 3 the name is checkpoint.before-v4-<uuid>.sqlite. Versions 1–2 retain the earlier before-v3 name. Empty databases receive their first project in the initialization transaction. A higher version or an unrecognized populated schema 0 fails closed.

004 adds capture_order with a cascading owner reference. Backfill uses the last Overwrite event when available and falls back to creation time. A protected pin list permits Home to include older pins. No checkpoint files or slot numbers are moved. Local recovery accepts schemas 1–4 and uses additive import.

For rollback close Checkpoint and its hosts, preserve the entire new profile separately, then restore the verified pre-upgrade copy in an isolated profile on the original account. Never open a schema 4 library with an older binary. Changes after that copy need separate export.


The active file is %LOCALAPPDATA%\\app.checkpoint.local\\checkpoint.sqlite. Before first use, take a backup from your existing version. Keep the original and any matching sidecars together while the app and hosts are closed.

Opening a fresh database runs 001.sql, 002.sql and 003.sql in version order. An existing schema 1 database receives 002.sql in a SQLite transaction. Version 2 adds the encrypted catalog and indexes for recent saves, version lookup and events. Project, preference and resource additions use Serde defaults. Older executable records lack verified publisher approval and require review. Older tabs lack trustworthy routing and need a fresh capture.

Legacy summaries are created on first read of a page. This defers the cost of decrypting the entire library. A missing summary can be rebuilt from intact source records. The hash cannot detect changes made before the first index was built or malicious rollback of the whole database. A mismatched indexed revision fails closed. Foreign keys cascade version and item cleanup. Unknown newer schema versions are rejected. A failed migration leaves the previous committed version. Use the pre-upgrade copy if returning to an older application. Never manually decrement user_version.

## Schema 3

On opening an existing schema 1 or 2 file the app takes an online SQLite copy beside it, named checkpoint.before-v3-<uuid>.sqlite, and verifies integrity before proceeding. The schema 3 transaction adds search_data with cascading ownership, normalizes legacy empty project scopes to project and advances user_version. Explicit workspace, applications and custom values stay unchanged. A custom schedule can select associated apps, roots and domains or explicitly approved references. An unconfigured scope needs setup.

Full normalized text is encrypted per owner and backfilled on search. Neither the migration nor search changes source notes or slot numbers. Leave migration copies private. They may contain removed items. A fixture migration test covers a version 2 project with missing fields, empty scope and an existing automatic interval. Live personal data was never used for this test.

To roll back, quit applications and hosts, preserve the new library separately and restore the matching pre-upgrade file under the original profile with the old executable. Changes after the upgrade remain in the newer file. Cross-platform transfers use the portable formats. The receiving system discards local executable identity, keys and layout trust. Use Restore → Locate or choose an open application, inspect it and approve once or persist the replacement.

Schema 3 records an OS-specific SQLite application ID. Native builds reject a foreign OS marker before trying to decrypt the local store. Production Windows also accepts identifier zero to open old Windows databases. This marker is a format check. The actual protection still comes from the original OS account and its key store.
