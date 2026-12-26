# Backup and recovery

## Current behavior in 0.3.1

Use Storage → Refresh for the current database and backup file sizes. Per-type encrypted record sizes are logical portions of the database. Indexes and free pages account for part of the difference. Emptying trash can free SQLite pages without shrinking the file. Independent backups may still contain deleted entries. A scheduled failure retries after one minute and then doubles the delay up to an hour. Last success, next due time and retry are separate.

A native picker and an additional replace prompt protect existing export destinations. The application writes and syncs a temporary sibling before committing the final path. Pick a directory outside Checkpoint's data folder. A locked file, insufficient space or a cancelled picker can prevent export.

A .checkpoint is limited to 16 MiB and a .cpvault to 128 MiB including 55 bytes of overhead. Format 1 uses the CHECKPOINT marker and version byte, 16-byte salt, 12-byte nonce and a 16-byte authentication tag. Compatibility uses the existing Argon2id v19 defaults (19,456 KiB, two iterations, one lane, 32-byte key) and AES-256-GCM. Passphrases are 12–512 unmodified UTF-8 bytes. Import requires the original spelling, spacing and accents. Keep the passphrase separately. Review the project and version counts before additive recovery.


Checkpoint saves references, layout and context. Keep separate backups of project files, browser profiles and repositories. Stop editing before recovery. Test your passphrase and preview a backup while the source machine is still available.

## Same Windows profile

Use Settings → Storage → Create backup and choose a new .sqlite file. The online backup API takes a consistent database copy. Checkpoint checks SQLite structure, foreign keys, saved records and their versions. The raw SQLite copy includes account-protected settings, transfers and identity records. It depends on the original Windows DPAPI keys. A matching username on a fresh install is insufficient.

Set a backup interval in hours and Apply. Zero disables scheduling. While the app runs, successful scheduled copies appear under %LOCALAPPDATA%\\app.checkpoint.local\\backups. Retention is 1–50 scheduled copies. Cleanup only removes matching owned scheduled files. Manual backups have independent retention. A backup retains all protected checkpoints present at its creation. Keep permanent copies outside the rotation. Verify available disk space.

## Different computer or Windows reinstall

In Storage, enter a strong unique passphrase of at least 12 bytes. Choose Export portable backup and a new .cpvault file. Existing Argon2 and AES-256-GCM libraries protect the archive. Maximum encrypted size is 128 MiB. For one checkpoint use Export and Import with .checkpoint files up to 16 MiB. Keep the passphrase separately. A lost passphrase cannot be recovered.

The portable library includes projects, current saves, trash and retained revisions. It strips executable keys, local resource paths, layouts, project roots and app/domain rules, icons and screenshots. Names, approved URLs, Git context and notes may still be sensitive. No provider key, active preferences, activity history or launch approvals are exported.

## Recover safely

1. Choose Review local backup, a scheduled entry, or Review portable backup after entering its passphrase.
2. Review the names and counts, then confirm Recover into new projects within ten minutes. The app creates fresh IDs and keeps your existing projects and slots. Recovered projects start with automation disabled. This operation imports library data only. Preferences and vault contents remain unchanged.
3. Check each resource. Re-link programs, files and folders. Recapture tabs in a new browser profile. Review any imported URL and never approve executable identities you cannot verify.
4. If verification fails, leave the source untouched and select another copy. Incomplete scheduled copies end in .partial and stay outside recovery lists. A failed transaction rolls back as a unit.
5. If startup fails, exit the application and companions first. Preserve the entire original data directory including SQLite sidecars. Use a separate clean data directory under the original Windows profile to start a clean library and review an intact copy. Never mix journal files from different databases.

## Version 0.3.0 safeguards

A SQLite snapshot is copied from a consistent database view, checked and streamed to a new file or an explicitly approved replacement. A scope guard removes the temporary file on normal failures. Startup recognizes recorded temporary paths with UUID names. A previous process crash may leave a partial until next launch. Keep the source and retry on a volume with enough space. External archives and hand-created files are outside rotation.

The single checkpoint boundary includes the 55 bytes of format and authentication overhead. The library writer serializes one checkpoint and its versions at a time and encrypts the bounded archive in place. Recovery still validates a full archive in memory. Large histories need memory and disk headroom. The original protection key is required to read a local backup. For cross-OS work use encrypted portable exports and re-map references under user review.

New scheduled backups also have a protected SHA-256 ownership record. Rotation ignores replacements with different content. Earlier scheduled backups need their recorded ownership marker and must open as a valid local library before removal. Rotating a large number of files has a disk-read cost.
