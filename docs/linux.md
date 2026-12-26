# Linux desktop preview

The 0.3.1 Linux dependency graph is available from Windows with cargo tree --target x86_64-unknown-linux-gnu. It still uses zbus 5 through the single-instance plugin. Native tests for X11, Wayland, Secret Service, data folder opening and consent-aware companion setup remain outstanding.


Native validation is pending on Debian, Ubuntu, Mint, Fedora and Arch, across GNOME and KDE. Use a disposable local session with a running Secret Service, a D-Bus user bus and WebKitGTK 4.1. Install Node 24, stable Rust and the native build dependencies. The Ubuntu CI setup uses the following commands.

```sh
sudo apt-get install build-essential pkg-config libwebkit2gtk-4.1-dev libayatana-appindicator3-dev libsecret-1-dev libgtk-3-dev libx11-dev librsvg2-dev libssl-dev rpm patchelf
npm ci
npm run tauri -- build --ci --bundles deb,rpm,appimage
```

Use the distribution equivalents on Fedora or Arch. Check the generated desktop entry and icon and launch from the menu. Install a DEB with the system package installer on Debian-based systems or an RPM on Fedora. Make a verified AppImage executable and launch it from a stable path. Upgrade with the same package manager or replace the AppImage after quitting. Unregister integrations first and use the same manager to uninstall. Keep the profile for recovery.

The database lives under `$XDG_DATA_HOME/app.checkpoint.local` with a default of `~/.local/share/app.checkpoint.local`. Browser registrations use XDG_CONFIG_HOME, defaulting to ~/.config. Checkpoint creates no separate log, state or cache directory. See [XDG base directories](https://specifications.freedesktop.org/basedir-spec/latest/).

X11 uses the [EWMH window list and requests](https://specifications.freedesktop.org/wm-spec/latest/) and matches local desktop entries through GIO. On Wayland the adapter skips global enumeration and positioning. Pick a local desktop entry, document or directory explicitly. GIO hands files to the default desktop handlers. Packaged applications may need an exported desktop entry. Flatpak, Snap, AppImage, Chromium and individual compositor behavior need native checks. Do not assume sandboxed applications expose their processes. Login startup and terminal capture are unavailable here. Configure login apps in the desktop settings.
