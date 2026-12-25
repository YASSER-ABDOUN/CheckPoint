use super::*;

#[test]
fn placement_and_thumbnail_use_only_a_test_window() {
    // This is the only HWND touched by this test. No enumeration of user windows.
    unsafe {
        let h = CreateWindowExW(
            WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW,
            wide("STATIC").as_ptr(),
            wide("Checkpoint fixture").as_ptr(),
            WS_POPUP | WS_BORDER,
            0,
            0,
            360,
            180,
            null_mut(),
            null_mut(),
            null_mut(),
            null_mut(),
        );
        assert!(!h.is_null());
        let work = monitor(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST))
            .monitorInfo
            .rcWork;
        let layout = Layout {
            x: 50000,
            y: -9000,
            w: 400,
            h: 200,
            mw: 1920,
            mh: 1080,
            monitor: "missing-display".into(),
            ..Default::default()
        };
        position(h, &layout);
        let mut r = RECT::default();
        let ok = GetWindowRect(h, &mut r);
        ShowWindow(h, SW_SHOWNOACTIVATE);
        UpdateWindow(h);
        let shot = bitmap(h, true);
        DestroyWindow(h);
        assert_ne!(ok, 0);
        assert!(
            r.left >= work.left
                && r.right <= work.right
                && r.top >= work.top
                && r.bottom <= work.bottom
        );
        let bytes = STANDARD.decode(shot.expect("fixture preview")).unwrap();
        let image = image::load_from_memory(&bytes).unwrap();
        assert!(image.width() <= 640 && image.height() <= 400);
    }
}

// The only candidates here are inert bytes and the disposable fixture below.
// Test builds of windows() discard all PIDs outside FIXTURE_PROCESSES.
fn approved_fixture(db: &Db, path: &Path) -> Res<Item> {
    let mut app = observed(path, String::new())?;
    app.approved = true;
    let item = Item {
        kind: "app".into(),
        key: format!("exe-{}", id()),
        name: path.file_name().unwrap().to_string_lossy().into(),
        path: app.path.clone(),
        ..Default::default()
    };
    db.put(&item.key, &app)?;
    Ok(item)
}

#[test]
fn claude_invalid_image_preserves_windows_error() -> Res<()> {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("Claude.exe");
    std::fs::write(&path, b"invalid executable fixture").unwrap();
    let db = Db::open(Path::new(":memory:"))?;
    let item = approved_fixture(&db, &path)?;
    let e = activation::open(&db, &item, "bad-image", 0).unwrap_err();
    assert!(
        e.contains("CP-203")
            && e.contains("CreateProcessW")
            && (e.contains("Windows 193 ") || e.contains("Windows 216 ")),
        "{e}"
    );
    Ok(())
}

#[test]
#[ignore = "compiles a disposable local Win32 fixture using rustc"]
fn isolated_restore_windows() -> Res<()> {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("desk-fixture.exe");
    let source = dir.path().join("fixture.rs");
    std::fs::write(&source, include_str!("../../../tests/desk-fixture.rs")).unwrap();
    let status = Command::new("rustc")
        .arg(source)
        .arg("-o")
        .arg(&path)
        .status()
        .unwrap();
    assert!(status.success());
    let db = Db::open(Path::new(":memory:"))?;
    let item = approved_fixture(&db, &path)?;
    db.put(
        "prefs",
        &Prefs {
            timeout: 3,
            position: false,
            ..Default::default()
        },
    )?;
    let mut child = Command::new(&path).spawn().unwrap();
    FIXTURE_PROCESSES.with(|ids| ids.borrow_mut().push(child.id()));
    let start = std::time::Instant::now();
    while windows().len() < 2 && start.elapsed().as_secs() < 8 {
        std::thread::sleep(std::time::Duration::from_millis(100));
    }
    let count = windows().len();
    let restore_start = std::time::Instant::now();
    let first = activation::open(&db, &item, "two", 0);
    let second = activation::open(&db, &item, "two", 1);
    println!("Two isolated window reuses {:?}", restore_start.elapsed());
    child.wait().unwrap();
    assert_eq!(count, 2);
    assert_eq!(first?, "Reused window");
    assert_eq!(second?, "Reused window");
    FIXTURE_PROCESSES.with(|ids| ids.borrow_mut().clear());
    std::fs::write(dir.path().join("headless"), b"").unwrap();
    let partial = activation::open(&db, &item, "headless", 0)?;
    assert!(partial.starts_with("CP-204"));
    let stop = std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_millis(300));
        activation::cancel()
    });
    let result = activation::open(&db, &item, "cancel", 0);
    stop.join().unwrap();
    assert_eq!(result.unwrap_err(), "Cancelled");
    Ok(())
}
