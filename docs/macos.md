# macOS desktop preview

For 0.3.1 validate the local folder action, Keychain access, Accessibility and workspace identity on both case-sensitive and standard volumes. These are source paths only until a native build passes.


Apple Silicon and Intel are separate build targets. No macOS binary has been validated on this Windows host. Use Xcode command-line tools, stable Rust, Node 24 and an unlocked login Keychain in a disposable user account.

```sh
npm ci
npm run tauri -- build --ci --bundles app,dmg
```

For a universal build, install both Rust Mac targets, verify the native dependencies and test Tauri's universal-apple-darwin target on macOS. This build has no signing or notarization credentials. For distribution, verify a signed and notarized DMG, open it and drag the application to Applications. Respect Gatekeeper. Quit before replacing an installation. Remove host registrations first, quit and move the app to Trash to uninstall. Keep the Keychain item and user data until recovery is complete.

The data folder is `~/Library/Application Support/app.checkpoint.local`. [NSWorkspace](https://developer.apple.com/documentation/appkit/nsworkspace) supplies running applications, bundles, Finder and document handling. Saving positions and moving windows needs [Accessibility access](https://developer.apple.com/documentation/applicationservices/axuielement). Review the trusted app in System Settings → Privacy & Security → Accessibility, then restart. Without permission, use application references. Screen capture, terminal control, Spaces restoration and automatic login registration are unavailable. No AppleScript or screen recording permission is required by this adapter.
