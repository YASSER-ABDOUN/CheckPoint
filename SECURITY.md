# Security

This is a local preview build. Do not use with highly sensitive workspaces before reviewing [limits](docs/limitations.md). Report security issues privately to the project owner. Include reproduction steps with synthetic filenames and no actual saves, screenshots, credentials or private URLs.

Sensitive SQLite records and images are protected with Windows DPAPI for the interactive user before insertion. IDs, relations, timestamps, event type, sizes, slot numbers and save types remain visible. This cannot defend against malware, administrators, or other software operating as the unlocked user. Use Windows screen locking and full-disk encryption where appropriate. No additional app lock is claimed.

Portable exports use the CHECKPOINT version 1 header, a random 16-byte salt, Argon2id password derivation and AES-256-GCM with a random 12-byte nonce and authenticated ciphertext. Exports omit app keys, executable paths, icons and screenshots. Other metadata, including file references, may be present inside ciphertext. Imported app identities, layouts and non-URL paths are stripped. The review step keeps the candidate in process memory until explicitly accepted. Import does not launch resources.

The webview has no general shell or filesystem capability. Launch requires a stored reference. App launches compare a canonical local executable with a previously observed SHA-256 digest and supply no application arguments. Observation is not a publisher trust check. Review applications before restoration. Updated binaries may require a fresh trust record. Windows associations for allowlisted document formats and HTTP(S) links must be trusted. Documents may contain active content. Existing applications can implement their own session restore and startup behavior.

Native messaging is restricted to the registered extension origin in each browser. VS Code uses a user-configured executable and a dedicated standard-input protocol. These are same-user integrations, not defenses against hostile programs running under the same account. Limit trusted extensions. No unauthenticated network listener is installed.
