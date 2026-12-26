# Security

## 0.3.1 local preview

The renderer sends explicit saved IDs, revisions and resource indices. A fixed folder action opens only the app data directory. Wallpaper selection uses a native picker, bounded decoding and a new JPEG without original metadata. The selected copy lives in the protected vault. The portable library omits preferences and wallpaper. A local SQLite copy can contain these records.

A transfer is checked under the writer lock against the current project, capture permissions and exclusions. The scheduler removes expired payloads and retires old final receipts in bounded batches. Separate project files and independent backups stay outside that process.

The existing portable format is unchanged. Both forms enforce 12–512 original UTF-8 bytes with no NUL. Export confirmation checks the original strings. Native passphrase and key buffers use zeroize on drop. This cannot guarantee removal of every transient copy in the renderer, IPC or OS. No password recovery service exists.

The Linux dependency path is tauri-plugin-single-instance 2.5.5 → zbus 5.19.0. RustSec reports unmaintained standalone crates [zvariant](https://rustsec.org/advisories/RUSTSEC-2026-0370.html), [zbus_names](https://rustsec.org/advisories/RUSTSEC-2026-0371.html) and [zvariant_derive](https://rustsec.org/advisories/RUSTSEC-2026-0372.html). Follow the parent plugin's transition to zbus 6 and retest activation on Linux. No advisory was suppressed.


Report suspected vulnerabilities privately with synthetic reproduction data. Keep keys, backups, real URLs and screenshots out of issues and source control. This is an unsigned local preview.

SQLite contains Windows DPAPI-protected records and clear structural metadata. The Windows user account is the trust boundary. Any process controlling the same unlocked account can access that account’s data. Encrypt portable copies with an independent high-entropy passphrase. See [privacy](docs/privacy.md) and [recovery](docs/recovery.md).

The bundled Tauri frontend sends typed commands. Restore requests identify stored resources by ID, revision and item index. Local EXE references require canonical file checks, a protected application record, matching name and SHA-256 and an approved identity. Windows verifies signatures using cached trust data. A matching publisher never overrides a changed hash. Check every unsigned file independently. Only local observed package IDs participate in package activation. Fixed terminal choices and document associations depend on the Windows installation. No imported task or assistant suggestion is executable.

Browser manifests restrict allowed origins. The native host also checks the stored browser origin and profile syntax. The profile ID is a routing identifier. A same-user program can imitate these integrations, including the local VS Code protocol. Never run an untrusted build or extension. No native HTTP listener is installed.

The assistant uses plain text. Cloud keys enter through native Windows UI, stay outside the renderer and are stored as a separate protected file. Only a short-lived approved body can use fixed endpoints. The HTTP client rejects redirects and ignores proxy environment variables. Local discovery calls only the fixed loopback model list after a user action. No workspace, names, terminal content, notes, screenshots or API key are automatically included in user prompts. A user can still manually paste sensitive data. Keep offline mode for confidential environments.

Before distribution, review dependencies and licensing, sign binaries through a protected signing service, timestamp and verify Authenticode on both the executable and installer, and publish checksums from a trusted build. Keep signing keys out of source and artifacts. Any future updater requires authenticated metadata, verified signed packages and rollback protection.

## 0.3.0 native boundary

Windows keeps existing DPAPI records. On Linux and macOS a system secret protects authenticated local records. A locked or missing key store may prevent local reads. Never replace a lost key with a passphrase derived from the account name or copy a raw library across accounts. Preserve the original key store when upgrading. Treat installed local desktop entries, file handlers and application bundles as trusted software. The Unix desktop integrations still require native review, including launcher changes and keyring recovery.

Transfers use profile-bound mailboxes and explicit item claims. An interrupted claim stays unconfirmed. A model approval authorizes a single preview body for two minutes. Model replies render as text. Never include private material in an issue or share a database as a bug report. The [release checks](TESTING_REPORT.md) include dependency warnings to review.
