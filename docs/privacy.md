# Privacy and storage

Storage shows separate file and encrypted payload sizes. Privacy → Clear local data separately clears companion transfers and diagnostic errors. A transfer cleanup explicitly cancels pending deliveries. New domain exclusions remove affected entries while preserving unrelated slots. Privacy mode and withdrawn consent invalidate pending content. User-selected wallpapers are resized and stored locally. Switching to a solid theme hides the image. Reset the background and Apply to remove the saved copy.


The default experience works locally. Checkpoint has no analytics, sign-in, listening service or automatic model download. The webview loads bundled assets. The Rust client contacts a fixed provider for a reviewed question or a local model list on explicit discovery. Windows, document handlers, browsers, installed extensions and user-selected model services have their own privacy behavior.

Data is stored at %LOCALAPPDATA%\\app.checkpoint.local. Windows user DPAPI protects SQLite project data, details, resource records, summaries, revisions, preferences, transfers and executable identities. Database row identifiers, sizes, event categories and timing remain visible. Protect backups like the originals. Someone with access to the unlocked session can read the data.

Use Capture to choose permitted categories, Privacy to configure application names and path exclusions, and project settings for extra filters. A nonempty application allowlist restricts captured executable names. Default browser and editor transfers require opt-in. Screenshots require an explicit action. Windows or app titles can still contain sensitive text, and name matching has limits. Privacy mode stops automatic scans, companion transfers, screenshots and model requests. It leaves existing records and separately configured local backups intact.

Desktop capture uses reviewed companion data for up to 15 minutes. Queued restores expire after 10 minutes. Expiry prevents use. While running, Checkpoint periodically retires expired inbox content. Final receipts remain available for a day past the deadline and are then eligible for cleanup in batches of 128. Inactive profile handshakes with no pending payload can age out after 90 days. These deadlines do not erase independent backups. Import previews expire after ten minutes. Clear pending transfers in Privacy. Avoid saving URLs or notes containing private information. Reports use counts, fixed outcome codes, app and runtime versions, health and timestamps. They omit personal paths, project names, screenshots, URLs, credentials, terminal history and notes. See [assistant](assistant.md) and [recovery](recovery.md).

## Protected search and deletion

Full search text is sealed with the other local data. On Linux local record encryption relies on Secret Service. On macOS it relies on Keychain. Do not remove the protected key before exporting a portable backup. The review screen can include a diagnostic attachment with limited app display names and platform details. Review those carefully.

Privacy → Clear local data separates checkpoints, projects, preferences, in-memory assistant history, API credentials, owned scheduled backups, companion registrations and full reset. Removing projects also removes their checkpoints. Clearing checkpoints includes protected entries, versions, trash and pending companion transfers. The app creates a default project if needed. Review the confirmation counts before proceeding.

Retained scheduled backups stay associated with the local database. Manual exports, migration copies, extension installation folders, data in other profiles, system key stores and independent backups remain outside the reset. Reset is a logical application reset. It cannot guarantee secure erasure of filesystem remnants. If permission errors interrupt a multi-part reset, inspect the reported state before retrying.

Search maintains an in-process cache of decrypted search fields keyed by the digest of each protected blob. Its entry budget is 12,288 rows with a 12 MiB budget measured by protected size. Privacy mode bypasses this cache. Enabling privacy and clearing local data drop cached entries. The SQLite index remains protected. A logical reset does not promise immediate memory or storage sanitization.
