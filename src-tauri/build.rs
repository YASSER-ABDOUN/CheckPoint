fn main() {
    let os = std::env::var("CARGO_CFG_TARGET_OS").unwrap();
    if os == "linux" {
        let mut c = cc::Build::new();
        for name in ["gio-unix-2.0", "x11", "libsecret-1", "gtk+-3.0"] {
            let lib = pkg_config::probe_library(name)
                .expect("Install GTK, GIO, X11 and Secret Service development packages");
            c.includes(lib.include_paths);
        }
        println!("cargo:rerun-if-changed=native/linux.c");
        c.file("native/linux.c").compile("cpdesktop");
    }
    if os == "macos" {
        println!("cargo:rerun-if-changed=native/apple.m");
        cc::Build::new()
            .file("native/apple.m")
            .flag("-fobjc-arc")
            .flag("-fblocks")
            .compile("cpdesktop");
        for f in ["AppKit", "ApplicationServices", "Security", "Foundation"] {
            println!("cargo:rustc-link-lib=framework={f}");
        }
    }
    // On recent WinLibs GCC, the endfile spec adds a second manifest after
    // Tauri's Common Controls v6 manifest. Remove only that specific default.
    if os == "windows" && std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu") {
        if let Ok(output) = std::process::Command::new("gcc").arg("-dumpspecs").output() {
            let specs = String::from_utf8_lossy(&output.stdout);
            let mut lines = specs.lines();
            if let Some(line) = lines.find(|s| *s == "*endfile:").and_then(|_| lines.next()) {
                let original = "%{!shared:%:if-exists(default-manifest.o%s)}";
                if line.contains(original) {
                    let path = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap())
                        .join("checkpoint.specs");
                    std::fs::write(
                        &path,
                        format!("*endfile:\n{}\n\n", line.replace(original, "")),
                    )
                    .unwrap();
                    println!("cargo:rustc-link-arg=-specs={}", path.display());
                }
            }
        }
    }
    tauri_build::build()
}
