#![windows_subsystem = "windows"]
// A separate disposable process used only by platform::fixtures::isolated_restore_windows.
use std::{ffi::c_void, ptr::null_mut, time::Duration};
#[link(name = "user32")]
extern "system" {
    fn CreateWindowExW(
        ex_style: u32,
        class: *const u16,
        title: *const u16,
        style: u32,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        parent: *mut c_void,
        menu: *mut c_void,
        instance: *mut c_void,
        param: *mut c_void,
    ) -> *mut c_void;
    fn DestroyWindow(h: *mut c_void) -> i32;
    fn PeekMessageW(msg: *mut c_void, hwnd: *mut c_void, min: u32, max: u32, remove: u32) -> i32;
    fn DispatchMessageW(msg: *const c_void) -> isize;
}
fn main() {
    if std::path::Path::new("headless").exists() {
        return;
    }
    std::thread::sleep(Duration::from_millis(1100));
    let name: Vec<u16> = "Fixture window\0".encode_utf16().collect();
    let class: Vec<u16> = "STATIC\0".encode_utf16().collect();
    unsafe {
        let handles = [60, 380].map(|x| {
            CreateWindowExW(
                0x08000000,
                class.as_ptr(),
                name.as_ptr(),
                0x90c00000,
                x,
                100,
                300,
                150,
                null_mut(),
                null_mut(),
                null_mut(),
                null_mut(),
            )
        });
        let mut msg = [0u64; 16];
        for _ in 0..180 {
            while PeekMessageW(msg.as_mut_ptr().cast(), null_mut(), 0, 0, 1) != 0 {
                DispatchMessageW(msg.as_ptr().cast());
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        for h in handles {
            DestroyWindow(h);
        }
    }
}
