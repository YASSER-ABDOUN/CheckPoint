# Desktop architecture

## UI and data flow

React 19 and Zustand use a single typed Tauri request boundary. The frontend is bundled locally. The library requests 40 summaries and a manual slot occupancy index. Project changes, searches and filters can request additional pages. Indexed summaries omit screenshots, icons, executable references and Git data. The inspector loads the full selected revision. Editing, comparison and restore use full saves. No action treats a summary as a replacement snapshot.

The one-shot hotkey queue keeps quick jobs ordered after failures. A Rust worker checks elapsed wall-clock intervals every 30 seconds, persists schedule timestamps and runs due projects sequentially. One overdue run is enough after resume. Pausing or disabling automation suppresses scans. Time checks continue while the app is running. Foreground writes use immediate SQLite transactions with a five-second busy timeout. Slot constraints, updated revisions and protected flags guard overwrites. Catalog integrity covers ordered resource blobs and checkpoint details. See [schema notes](migrations.md).

## Native boundary

Tauri dispatches blocking requests off the UI thread. Capture is opt-in. During automatic scans unrelated app identities are filtered before creating vault records. Paths must be local and canonical for executable activation. A saved reference resolves through a protected identity record. Offline [WinVerifyTrust](https://learn.microsoft.com/en-us/windows/win32/api/wintrust/nf-wintrust-winverifytrust) supplies the signer display name on a successful policy result. Launch rechecks SHA-256. The repair transaction binds the candidate to a save, revision and item. Persistent changes keep the previous version. Temporary records stay in process memory.

Package IDs come from local processes. [ActivateApplication](https://learn.microsoft.com/en-us/windows/win32/api/shobjidl_core/nf-shobjidl_core-iapplicationactivationmanager-activateapplication) handles identified packages under automatic strategy. Direct launches use the verified binary without arguments. The observer checks eligible windows by path and package, tracks previously used handles and polls at increasing intervals until success, timeout or cancellation. It never moves another process based solely on a returned PID. Visible rectangles are clamped to the work area. Existing restricted document, directory and terminal operations remain in platform.rs. Browser and editor transfers use separate companion mailboxes.

## Optional services

The scheduler owns routine status reporting and account-bound backups. Recovery is a validated additive transaction. See [recovery](recovery.md). The [assistant](assistant.md) uses local retrieval first. Only the backend can resolve an approved short-lived model request. No assistant tools, dynamic command execution or remote webview content are enabled.
