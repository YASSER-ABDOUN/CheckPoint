# Schema migration

The active file is %LOCALAPPDATA%\\app.checkpoint.local\\checkpoint.sqlite. Before first use, take a backup from your existing version. Keep the original and any matching sidecars together while the app and hosts are closed.

Opening a fresh database runs 001.sql and 002.sql in version order. An existing schema 1 database receives 002.sql in a SQLite transaction. Version 2 adds the encrypted catalog and indexes for recent saves, version lookup and events. Project, preference and resource additions use Serde defaults. Older executable records lack verified publisher approval and require review. Older tabs lack trustworthy routing and need a fresh capture.

Legacy summaries are created on first read of a page. This defers the cost of decrypting the entire library. A missing summary can be rebuilt from intact source records. The hash cannot detect changes made before the first index was built or malicious rollback of the whole database. A mismatched indexed revision fails closed. Foreign keys cascade version and item cleanup. Unknown newer schema versions are rejected. A failed migration leaves the previous committed version. Use the pre-upgrade copy if returning to an older application. Never manually decrement user_version.
