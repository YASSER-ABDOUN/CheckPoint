# Changelog

## 0.3.1 · Reliability, Performance & User Experience Update

- Serialize database initialization and migration. Preserve capture order on metadata changes, reserve manual slots and check revisions before bulk operations.
- Retain reviewed manual references during refresh and verify thumbnail ownership on save.
- Add atomic export replacement, scheduled retry status, measured storage categories and explicit permanent deletion. Preserve portable format 1.
- Split restore progress into confirmed, partial, pending and unconfirmed outcomes. Track duplicate tabs by transfer slot. Add optional pre-restore quick save.
- Isolate invalid tabs, apply host boundaries for domain exclusions and hand off selected editors to their trusted workspace window. Expire old receipts and import previews while keeping live transfers.
- Keep common commands local, validate shortcut conflicts and guard against stale settings. Add local backgrounds, assistant visibility and approved provider connectivity checks.
- Windows x64 unsigned local build. See the verification report before wider distribution.


## 0.3.0 · 2026-12-25 · Cross-Platform & Glass UI preview

- Keep original restore selections and attempt histories. Verify window placement with bounded polling and report constrained dimensions.
- Add reusable scopes, protected full-text search, review-bound screenshots, schema 3 migration copies, selective cleanup and scheduled retry status.
- Add browser transfer receipts, duplicate policies and scoped editor Git context. Update both companions alongside the desktop app.
- Add the floating assistant, local multilingual retrieval, optional reviewed context, Ollama discovery, request cancellation and display settings.
- Extend Glass Dark, Glass Light and System across the workspace, settings, assistant, menus and dialogs. Preview themes before applying them. Keep checkpoint menus inside the library in both reading directions.
- Add Linux and macOS desktop adapters, CI and native packaging configurations. Native Unix verification is pending. See [release status](CROSS_PLATFORM_STATUS.md).

## 0.2.0 · 2026-12-24 · Local preview

- Replaced the large dashboard with a list-first library, optional grid, resizable inspector, pinned projects, history navigation and searchable command palette.
- Added application identity review, temporary repair, packaged activation, adaptive waiting, cancellation, readiness checks and explicit partial restore reports.
- Added per-profile browser routing for Chrome, Edge and Brave, URL review modes, paced restore, terminal folder references and reviewed Git comparison.
- Added project association, opt-in scheduling, queued quick saves, schema 2, on-demand library pages, integrity checks and additive backup recovery.
- Added privacy controls, diagnostics, localized help, offline retrieval and optional reviewed model requests.
- Updated Windows assets and regression fixtures. Current release validation and limitations are recorded in IMPLEMENTATION_REPORT.md.

## 0.1.0 · Local preview

Initial Windows implementation of project slots, DPAPI-protected SQLite storage, capture and restore, context recovery, project history, encrypted transfer, desktop settings, keyboard and tray actions, localized views and optional browser and editor companions.
