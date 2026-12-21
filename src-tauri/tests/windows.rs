#![cfg(windows)]
use rusqlite::Connection;
use std::{
    io::Write,
    process::{Command, Stdio},
};

// Executing the CLI protocol runs only the native host. Never touch the user's desktop data.
#[test]
fn unregistered_and_disabled_integrations_cannot_stage_items() {
    let temp = tempfile::tempdir().unwrap();
    for origin in [
        "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/",
        "--checkpoint-vscode",
    ] {
        let mut child = Command::new(env!("CARGO_BIN_EXE_checkpoint"))
            .env("LOCALAPPDATA", temp.path())
            .arg(origin)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let bytes = br#"{"op":"capture","items":[{"kind":"tab","path":"https://example.test/"}]}"#;
        let mut input = child.stdin.take().unwrap();
        let _ = input.write_all(&(bytes.len() as u32).to_le_bytes());
        let _ = input.write_all(bytes);
        drop(input);
        let result = child.wait_with_output().unwrap();
        assert!(result.status.success() && result.stdout.is_empty());
    }
    let db = Connection::open(temp.path().join("app.checkpoint.local/checkpoint.sqlite")).unwrap();
    assert_eq!(
        db.query_row("SELECT count(*) FROM vault", [], |r| r.get::<_, i32>(0))
            .unwrap(),
        0
    );
    assert_eq!(
        db.query_row("SELECT count(*) FROM projects", [], |r| r.get::<_, i32>(0))
            .unwrap(),
        1
    );
}
