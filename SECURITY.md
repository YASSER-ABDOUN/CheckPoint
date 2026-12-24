# Security

Report suspected vulnerabilities privately with synthetic reproduction data. Keep keys, backups, real URLs and screenshots out of issues and source control. This is an unsigned local preview.

SQLite contains Windows DPAPI-protected records and clear structural metadata. The Windows user account is the trust boundary. Any process controlling the same unlocked account can access that account’s data. Encrypt portable copies with an independent high-entropy passphrase. See [privacy](docs/privacy.md) and [recovery](docs/recovery.md).

The bundled Tauri frontend sends typed commands. Restore requests identify stored resources by ID, revision and item index. Local EXE references require canonical file checks, a protected application record, matching name and SHA-256 and an approved identity. Windows verifies signatures using cached trust data. A matching publisher never overrides a changed hash. Check every unsigned file independently. Only local observed package IDs participate in package activation. Fixed terminal choices and document associations depend on the Windows installation. No imported task or assistant suggestion is executable.

Browser manifests restrict allowed origins. The native host also checks the stored browser origin and profile syntax. The profile ID is a routing identifier. A same-user program can imitate these integrations, including the local VS Code protocol. Never run an untrusted build or extension. No native HTTP listener is installed.

The assistant uses plain text. Cloud keys enter through native Windows UI, stay outside the renderer and are stored as a separate protected file. Only a short-lived approved body can use fixed endpoints. WinHTTP redirects are disabled. No workspace, names, terminal content, notes, screenshots or API key are automatically included in user prompts. A user can still manually paste sensitive data. Keep offline mode for confidential environments.

Before distribution, review dependencies and licensing, sign binaries through a protected signing service, timestamp and verify Authenticode on both the executable and installer, and publish checksums from a trusted build. Keep signing keys out of source and artifacts. Any future updater requires authenticated metadata, verified signed packages and rollback protection.
