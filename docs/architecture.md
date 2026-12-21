# Architecture

React renders views from a Zustand library snapshot. The webview sends tagged requests to a single Tauri command. Native work runs on the blocking executor. Presentation code handles routing, keyboard events, showing progress, cancellation between items, and opt-in timers. Webview timers can be throttled in the background.

The Rust model defines the persisted contract. Commands enforce resource selection, archive state, password transfer and the operation boundary. Platform code owns Windows handles, Explorer COM, resource validation and launching. The companion host dispatches before the normal single-instance desktop startup. Security code owns DPAPI serialization and password-based encryption. The non-Windows backend is still to be implemented.

Schema version 1 normalizes project, save, ordered item, version and event ownership. Slot capacity lives on the project and empty slots are implicit. A partial unique index prevents two active manual occupants. Structured metadata such as window layout, notes, browser groups, editor positions and tags is nested inside protected records. The vault stores preferences, approved native host origins, local app identities and integration inboxes. Public columns permit sorting and enforcing foreign keys without decrypting paths.

Transactions protect slot writes, history, recovery and retention. WAL is not required. A reader sees a snapshot per SQL statement, so retry a refresh if another instance changes data. Quick and automatic retention applies per project and type, preserving protected entries and the newest entry. Events cascade with their saves. The dashboard currently reads all live and deleted records. Pagination and separate on-demand thumbnail fetching are next steps.

Context recovery is deterministic. A future optional summarizer should accept only explicitly selected metadata, preserve the original facts and never become required for offline use.
