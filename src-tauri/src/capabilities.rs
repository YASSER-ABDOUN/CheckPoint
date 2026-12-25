pub fn report() -> serde_json::Value {
    #[cfg(target_os = "linux")]
    let session = if std::env::var_os("WAYLAND_DISPLAY").is_some()
        || std::env::var("XDG_SESSION_TYPE").is_ok_and(|s| s == "wayland")
    {
        "Wayland"
    } else if std::env::var_os("DISPLAY").is_some() {
        "X11"
    } else {
        "Headless"
    };
    #[cfg(target_os = "macos")]
    let session = "AppKit";
    #[cfg(windows)]
    let session = "Win32";
    #[cfg(target_os = "macos")]
    let position = crate::platform::accessibility();
    #[cfg(not(target_os = "macos"))]
    let position = matches!(session, "Win32" | "X11");
    serde_json::json!({"os":std::env::consts::OS,"arch":std::env::consts::ARCH,"session":session,"position":position,"shots":cfg!(windows),"startup":cfg!(windows),"terminal":cfg!(windows),"protection":if cfg!(windows){"DPAPI"}else if cfg!(target_os="linux"){"Secret Service"}else{"Keychain"}})
}
