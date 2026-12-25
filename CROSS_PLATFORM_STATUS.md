# Checkpoint 0.3.0 capability matrix

The only available build and test host was Windows x64. Linux and macOS entries describe source implementations or known gaps. No native Unix run or CI pass is claimed.

| Capability | Windows x64 | Linux X11 | Linux Wayland | macOS arm64 and x64 |
|---|---|---|---|---|
| Build evidence | GNU release built locally | Runner needed | Runner needed | Both runners needed |
| Native code | Win32 and Shell | Xlib, EWMH and GIO | GIO and explicit selection | AppKit and Accessibility |
| Discovery | Eligible visible windows and Explorer | Matching X11 PID and exported desktop file | No global window scan | Running local app bundles and bundle ID match |
| Application launch | Validated EXE or stored package identity | Approved desktop entry via GIO | Approved desktop entry via GIO | Validated app bundle via NSWorkspace |
| Reuse and positioning | Stable geometry polling and distinct HWNDs tested | EWMH requests, clamp and verify | Unavailable | Requires trusted Accessibility access |
| Documents and directories | Reviewed local formats and Explorer | Default handlers | Default handlers | Default handlers and Finder |
| Terminal | Fixed local shell choices | No terminal activation | No terminal activation | No terminal activation |
| Window thumbnail | Explicit Windows-only approval | Disabled | Disabled | Disabled |
| Protected local records | User DPAPI | Secret Service and AES-GCM | Same as X11 | Keychain and AES-GCM |
| Browser host | HKCU. Brave isolated end-to-end fixture passed | XDG native manifests | Same as X11 | Application Support manifests |
| Editor host | Synthetic VS Code protocol passed | Fixed local executable flag | Same | Fixed local executable flag |
| Login registration | User setting | Use system settings | Use system settings | Use system settings |
| Assistant | Offline and controlled request fixtures | Source only | Source only | Source only |
| Packaging | NSIS, MSI and portable folder | DEB, RPM, AppImage configured | Same | App and DMG configured |
| Signing | Unsigned preview | Pending | Pending | Signing and notarization pending |

## How to verify

1. Run [the native workflow](.github/workflows/native.yml) on Windows, Ubuntu and both Mac architectures. Verify the actual runner architecture and package metadata.
2. Test in fresh OS accounts. Verify the key store with unlocked, locked, denied and missing key scenarios. Validate local backup and portable import from a different OS. Inspect every mapping before approving.
3. On GNOME and KDE test X11 and Wayland independently. Include installed, sandboxed and portable desktop entries. Inspect the result after opening a directory or document. A successful handler request may leave the outcome unconfirmed.
4. On macOS test permission denial, subsequent grant, multiple windows, changed bundles, Finder and multiple desktops. Verify Retina scaling and display removal. Test Intel and Apple Silicon separately.
5. On Windows test both Windows 10 and 11, hardware DPI changes, changed MSIX identity, Brave updates and real Revit 2026. ARM64 Windows has no local artifact. No mobile builds were added.

See [Windows](docs/windows.md), [Linux](docs/linux.md), [macOS](docs/macos.md) and [known limitations](docs/limitations.md).
