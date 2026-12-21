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
