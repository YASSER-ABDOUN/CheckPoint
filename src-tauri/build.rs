fn main() {
    // On recent WinLibs GCC, the endfile spec adds a second manifest after
    // Tauri's Common Controls v6 manifest. Remove only that specific default.
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("gnu") {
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
