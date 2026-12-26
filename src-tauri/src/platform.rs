use crate::{
    db::Db,
    model::*,
    restore::{Outcome, Status},
};
#[cfg(test)]
mod fixtures;
#[cfg(test)]
mod scenario;
use base64::{engine::general_purpose::STANDARD, Engine};
use sha2::{Digest, Sha256};
use std::{
    io::Read,
    path::{Path, PathBuf},
    process::Command,
    ptr::null_mut,
};
use windows_sys::Win32::{
    Foundation::*,
    Graphics::Gdi::*,
    Storage::Xps::PrintWindow,
    System::Threading::*,
    UI::{HiDpi::GetDpiForWindow, Shell::ShellExecuteW, WindowsAndMessaging::*},
};

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
fn string(buf: &[u16]) -> String {
    String::from_utf16_lossy(&buf[..buf.iter().position(|x| *x == 0).unwrap_or(buf.len())])
}
pub fn local(path: &str) -> Option<PathBuf> {
    let b = path.as_bytes();
    if b.len() < 3
        || !b[0].is_ascii_alphabetic()
        || &b[1..3] != b":\\"
        || path[2..].contains([':', '/', '"', '\0'])
    {
        return None;
    }
    let p = std::fs::canonicalize(path).ok()?;
    let raw = p.to_str()?.strip_prefix(r"\\?\")?;
    if raw.as_bytes().get(1) != Some(&b':') {
        return None;
    }
    Some(PathBuf::from(raw))
}
fn safe_doc(p: &Path) -> bool {
    p.is_file()
        && p.extension().and_then(|v| v.to_str()).is_some_and(|v| {
            matches!(
                v.to_ascii_lowercase().as_str(),
                "txt"
                    | "pdf"
                    | "png"
                    | "jpg"
                    | "jpeg"
                    | "docx"
                    | "pptx"
                    | "xlsx"
                    | "odt"
                    | "csv"
                    | "md"
                    | "rvt"
                    | "dwg"
                    | "blend"
                    | "psd"
                    | "epub"
                    | "ipynb"
                    | "sln"
                    | "ods"
                    | "odp"
                    | "rtf"
                    | "webp"
                    | "tiff"
            )
        })
}
pub fn allowed(name: &str) -> bool {
    let lower = name.to_lowercase();
    ![
        "checkpoint",
        "1password",
        "pass",
        "bitwarden",
        "vault",
        "dashlane",
        "keeper",
        "auth",
        "wallet",
        "credential",
        "private",
        "incognito",
        "security",
        "defender",
        "lockapp",
        "logonui",
        "shellexperience",
        "startmenu",
        "searchhost",
        "searchapp",
        "applicationframehost",
        "systemsettings",
        "textinput",
        "taskmgr",
        "runtimebroker",
        "conhost",
        "sihost",
        "mstsc",
        "screenclip",
        "snippingtool",
        "cmd.exe",
        "powershell",
        "pwsh",
        "wscript",
        "cscript",
        "rundll",
        "regedit",
        "mshta",
        "python",
        "node.exe",
        "java.exe",
        "msiexec",
        "dllhost",
    ]
    .iter()
    .any(|s| lower.contains(s))
}
fn identity(p: &Path) -> Res<String> {
    let mut f = std::fs::File::open(p).map_err(|_| "File unavailable")?;
    let mut hash = Sha256::new();
    let mut block = [0; 65536];
    loop {
        let n = f.read(&mut block).map_err(|_| "Cannot verify file")?;
        if n == 0 {
            break;
        }
        hash.update(&block[..n]);
    }
    Ok(format!("{:x}", hash.finalize()))
}
mod trust;
use trust::*;
pub use trust::{approve, repaired, review};
pub mod activation;
struct Window {
    package: String,
    h: HWND,
    path: String,
    name: String,
    layout: Layout,
}
#[cfg(test)]
thread_local! {
    static FIXTURE_PROCESSES: std::cell::RefCell<Vec<u32>> = const { std::cell::RefCell::new(Vec::new()) };
    static FIXTURE_FOLDER: std::cell::RefCell<PathBuf> = const {std::cell::RefCell::new(PathBuf::new())};
}
fn windows() -> Vec<Window> {
    unsafe extern "system" fn visit(h: HWND, ctx: LPARAM) -> i32 {
        unsafe {
            if IsWindowVisible(h) == 0
                || GetWindowTextLengthW(h) == 0
                || !GetWindow(h, GW_OWNER).is_null()
                || GetWindowLongW(h, GWL_EXSTYLE) & WS_EX_TOOLWINDOW as i32 != 0
            {
                return 1;
            }
            let mut pid = 0;
            GetWindowThreadProcessId(h, &mut pid);
            #[cfg(test)]
            if !FIXTURE_PROCESSES.with(|ids| ids.borrow().contains(&pid)) {
                return 1;
            }
            if pid <= 4 || pid == std::process::id() {
                return 1;
            }
            let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
            if process.is_null() {
                return 1;
            }
            let mut buf = vec![0; 32768];
            let mut size = 32768;
            let ok = QueryFullProcessImageNameW(process, 0, buf.as_mut_ptr(), &mut size);
            let mut package = [0; 256];
            let mut len = 256;
            let package = if windows_sys::Win32::Storage::Packaging::Appx::GetApplicationUserModelId(
                process,
                &mut len,
                package.as_mut_ptr(),
            ) == 0
            {
                string(&package)
            } else {
                String::new()
            };
            CloseHandle(process);
            if ok == 0 {
                return 1;
            }
            let path = string(&buf);
            let name = Path::new(&path)
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .to_string();
            if !allowed(&name)
                || path.to_lowercase().contains("\\windows\\system32\\")
                || name.eq_ignore_ascii_case("explorer.exe")
            {
                return 1;
            }
            let mut title = [0; 1024];
            GetWindowTextW(h, title.as_mut_ptr(), 1024);
            let t = string(&title).to_lowercase();
            if [
                "inprivate",
                "incognito",
                "private browsing",
                "keepass",
                "bitwarden",
                "1password",
                "password manager",
            ]
            .iter()
            .any(|s| t.contains(s))
            {
                return 1;
            }
            let mut pos = WINDOWPLACEMENT {
                length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
                ..Default::default()
            };
            if GetWindowPlacement(h, &mut pos) == 0 {
                return 1;
            }
            let rect = pos.rcNormalPosition;
            let m = monitor(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST));
            // WINDOWPLACEMENT is relative to the workspace. Store offsets relative to the work area.
            let r = m.monitorInfo.rcWork;
            let layout = Layout {
                x: rect.left - m.monitorInfo.rcMonitor.left,
                y: rect.top - m.monitorInfo.rcMonitor.top,
                w: rect.right - rect.left,
                h: rect.bottom - rect.top,
                state: pos.showCmd as i32,
                monitor: string(&m.szDevice),
                mw: r.right - r.left,
                mh: r.bottom - r.top,
                dpi: GetDpiForWindow(h),
            };
            if layout.w >= 100 && layout.h >= 60 {
                (*(ctx as *mut Vec<Window>)).push(Window {
                    package,
                    h,
                    path,
                    name,
                    layout,
                });
            }
            1
        }
    }
    let mut out = Vec::new();
    unsafe {
        EnumWindows(Some(visit), &mut out as *mut _ as isize);
    }
    out
}
fn monitor(h: HMONITOR) -> MONITORINFOEXW {
    let mut info = MONITORINFOEXW::default();
    info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
    unsafe {
        GetMonitorInfoW(h, &mut info.monitorInfo);
    }
    info
}
#[cfg(test)]
fn position(h: HWND, l: &Layout) {
    position_on(
        h,
        l,
        "adapt",
        800,
        activation::CANCEL.load(std::sync::atomic::Ordering::SeqCst),
    );
}
fn position_on(h: HWND, l: &Layout, mode: &str, verify_ms: u32, epoch: u64) -> Outcome {
    use Status::*;
    unsafe extern "system" fn find(h: HMONITOR, _: HDC, _: *mut RECT, data: LPARAM) -> i32 {
        unsafe {
            let pair = &mut *(data as *mut (&str, RECT));
            let m = monitor(h);
            if string(&m.szDevice) == pair.0 {
                pair.1 = m.monitorInfo.rcWork;
                return 0;
            }
            1
        }
    }
    unsafe {
        let mut target = (
            l.monitor.as_str(),
            monitor(MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST))
                .monitorInfo
                .rcWork,
        );
        if mode == "current" {
            let mut point = POINT::default();
            GetCursorPos(&mut point);
            target.1 = monitor(MonitorFromPoint(point, MONITOR_DEFAULTTOPRIMARY))
                .monitorInfo
                .rcWork;
        } else {
            EnumDisplayMonitors(
                null_mut(),
                std::ptr::null(),
                Some(find),
                &mut target as *mut _ as isize,
            );
        }
        let r = target.1;
        let (w, hgt) = (r.right - r.left, r.bottom - r.top);
        if w < 100 || hgt < 100 {
            return Outcome::new(PartiallyRestored, "Positioning unavailable");
        }
        let mut sx = w as f64 / l.mw.max(1) as f64;
        let mut sy = hgt as f64 / l.mh.max(1) as f64;
        if mode == "original" {
            sx = f64::from(GetDpiForWindow(h).max(96)) / f64::from(l.dpi.max(96));
            sy = sx
        }
        let width = ((l.w as f64 * sx) as i32).clamp(100, w);
        let height = ((l.h as f64 * sy) as i32).clamp(100, hgt);
        ShowWindowAsync(h, SW_RESTORE);
        let x = r.left + ((l.x as f64 * sx) as i32).clamp(0, w - width);
        let y = r.top + ((l.y as f64 * sy) as i32).clamp(0, hgt - height);
        let moved = SetWindowPos(
            h,
            null_mut(),
            r.left + ((l.x as f64 * sx) as i32).clamp(0, w - width),
            r.top + ((l.y as f64 * sy) as i32).clamp(0, hgt - height),
            width,
            height,
            SWP_NOACTIVATE | SWP_NOZORDER | SWP_ASYNCWINDOWPOS,
        );
        if moved == 0 {
            let err = std::io::Error::last_os_error();
            let mut out = Outcome::new(
                PartiallyRestored,
                if err.raw_os_error() == Some(5) {
                    "Permission denied"
                } else {
                    "Positioning failed"
                },
            );
            out.native_error = Some(err.to_string());
            return out;
        }
        if matches!(l.state, 2 | 3) {
            ShowWindowAsync(h, l.state);
        }
        let started = std::time::Instant::now();
        let mut last = None;
        let mut stable = 0;
        let mut delay = 35u64;
        loop {
            if activation::CANCEL.load(std::sync::atomic::Ordering::SeqCst) != epoch {
                return Outcome::new(Cancelled, "Cancelled");
            }
            std::thread::sleep(std::time::Duration::from_millis(delay));
            delay = (delay + 30).min(220);
            if IsWindow(h) == 0 {
                return Outcome::new(PartiallyRestored, "Window disappeared");
            }
            let mut rect = RECT::default();
            if GetWindowRect(h, &mut rect) == 0 {
                let err = std::io::Error::last_os_error();
                let mut o = Outcome::new(PartiallyRestored, "Positioning unavailable");
                o.native_error = Some(err.to_string());
                return o;
            }
            let actual = (
                rect.left,
                rect.top,
                rect.right - rect.left,
                rect.bottom - rect.top,
                IsZoomed(h) != 0,
                IsIconic(h) != 0,
            );
            if last == Some(actual) {
                stable += 1
            } else {
                stable = 0;
                last = Some(actual)
            }
            let tolerance = GetDpiForWindow(h).max(96) / 6;
            let pos = actual.0.abs_diff(x).max(actual.1.abs_diff(y));
            let size = actual.2.abs_diff(width).max(actual.3.abs_diff(height));
            let on_display = MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST)
                == MonitorFromRect(&r, MONITOR_DEFAULTTONEAREST);
            let state = match l.state {
                3 => actual.4 && on_display,
                2 => actual.5,
                _ => !actual.4 && !actual.5 && on_display,
            };
            let exact = state && (matches!(l.state, 2 | 3) || pos.max(size) <= 2);
            if exact && stable >= 1 {
                return Outcome::new(PositionConfirmed, "Window positioned");
            }
            if stable >= 2 && state && pos.max(size) <= tolerance {
                return Outcome::new(PositionApproximate, "Approximate position");
            }
            if started.elapsed().as_millis() >= verify_ms.clamp(450, 8000) as u128 {
                return Outcome::new(
                    PartiallyRestored,
                    if stable > 0 && state && pos <= tolerance && size > tolerance {
                        "Application constrained dimensions"
                    } else {
                        "Application controls layout"
                    },
                );
            }
        }
    }
}
fn folders() -> Vec<String> {
    use windows::{
        core::Interface,
        Win32::{
            System::{Com::*, Variant::VARIANT},
            UI::Shell::{IShellWindows, IWebBrowser2, ShellWindows},
        },
    };
    let mut out = Vec::new();
    unsafe {
        if CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_err() {
            return out;
        }
        if let Ok(shell) = CoCreateInstance::<_, IShellWindows>(&ShellWindows, None, CLSCTX_ALL) {
            for n in 0..shell.Count().unwrap_or(0).min(500) {
                if let Ok(browser) = shell
                    .Item(&VARIANT::from(n))
                    .and_then(|d| d.cast::<IWebBrowser2>())
                {
                    if let Ok(url) = browser.LocationURL() {
                        if let Some(p) = url::Url::parse(&url.to_string())
                            .ok()
                            .and_then(|u| u.to_file_path().ok())
                            .and_then(|p| local(p.to_str()?))
                        {
                            if p.is_dir() {
                                out.push(p.to_string_lossy().to_string())
                            }
                        }
                    }
                }
            }
        }
        CoUninitialize();
    }
    out
}
#[cfg(test)]
pub fn scan(db: &Db, p: &Project, prefs: &Prefs) -> Res<Vec<Item>> {
    scan_scoped(db, p, prefs, false)
}
pub fn scan_scoped(db: &Db, p: &Project, prefs: &Prefs, automatic: bool) -> Res<Vec<Item>> {
    let mut out = vec![];
    if !prefs.skip.contains(&"app".into()) && !p.skip.contains(&"app".into()) {
        for win in windows() {
            let mut i = Item {
                kind: "app".into(),
                name: win.name,
                path: win.path.clone(),
                layout: Some(win.layout),
                ..Default::default()
            };
            if !prefs.allows(&i, p) {
                continue;
            }
            let Some(path) = local(&win.path) else {
                continue;
            };
            if path != Path::new(&win.path) || !i.name.to_lowercase().ends_with(".exe") {
                continue;
            }
            // A local update receives a different key. An earlier save must never
            // inherit a different binary's identity merely because the path matches.
            let Ok(meta) = path.metadata() else { continue };
            let Ok(modified) = meta.modified() else {
                continue;
            };
            let record_id = format!("{}|{}|{:?}", win.path, meta.len(), modified);
            i.key = format!("exe-{:x}", Sha256::digest(record_id.as_bytes()));
            if automatic && !p.includes(&i, &p.scope) || !prefs.allows(&i, p) {
                continue;
            }
            if db.get::<AppRecord>(&i.key)?.is_none() {
                let Ok(app) = observed(&path, win.package) else {
                    continue;
                };
                db.put(&i.key, &app)?;
            }
            i.icon = bitmap(win.h, false).unwrap_or_default();
            out.push(i);
        }
    }
    if !prefs.skip.contains(&"folder".into()) && !p.skip.contains(&"folder".into()) {
        for path in folders() {
            #[cfg(test)]
            if !FIXTURE_FOLDER.with(|dir| {
                !dir.borrow().as_os_str().is_empty() && Path::new(&path).starts_with(&*dir.borrow())
            }) {
                continue;
            }
            let i = Item {
                kind: "folder".into(),
                name: Path::new(&path)
                    .file_name()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into(),
                path,
                ..Default::default()
            };
            if prefs.allows(&i, p) {
                out.push(i)
            }
        }
    }
    Ok(out)
}
pub fn open_data_folder() -> Res<()> {
    let path = crate::bridge::home()?;
    check(
        path.symlink_metadata().is_ok_and(|m| m.is_dir()),
        "Unsafe directory",
    )?;
    let result = unsafe {
        ShellExecuteW(
            null_mut(),
            wide("open").as_ptr(),
            wide(path.to_str().ok_or("Invalid destination")?).as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    check(result as isize > 32, "Cannot open data folder")
}
pub fn current_source(db: &Db, i: &Item) -> bool {
    trusted(db, i).is_ok_and(|path| {
        windows()
            .into_iter()
            .any(|w| Path::new(&w.path) == path && Some(&w.layout) == i.layout.as_ref())
    })
}
pub fn screenshot(db: &Db, i: &Item, p: &Project) -> Res<String> {
    let prefs = db.prefs()?;
    check(
        !prefs.privacy && prefs.shots && prefs.allows(i, p) && i.kind == "app",
        "Screenshot permission required",
    )?;
    let path = trusted(db, i)?;
    let w = windows()
        .into_iter()
        .find(|w| Path::new(&w.path) == path && Some(&w.layout) == i.layout.as_ref())
        .ok_or("Window changed. Rescan first.")?;
    check(
        ![
            "chrome", "firefox", "msedge", "brave", "opera", "vivaldi", "browser", "tor.exe",
            "arc.exe",
        ]
        .iter()
        .any(|s| w.name.to_lowercase().contains(s)),
        "Browser screenshots are disabled",
    )?;
    bitmap(w.h, true).ok_or("Preview unavailable".into())
}
fn bitmap(h: HWND, shot: bool) -> Option<String> {
    unsafe {
        let mut r = RECT::default();
        GetWindowRect(h, &mut r);
        let (w, height) = if shot {
            (r.right - r.left, r.bottom - r.top)
        } else {
            (32, 32)
        };
        if !(1..=5120).contains(&w) || !(1..=3200).contains(&height) {
            return None;
        }
        let dc = CreateCompatibleDC(null_mut());
        if dc.is_null() {
            return None;
        }
        let mut info = BITMAPINFO::default();
        info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
        info.bmiHeader.biWidth = w;
        info.bmiHeader.biHeight = -height;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        let mut bits = null_mut();
        let bm = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if bm.is_null() {
            DeleteDC(dc);
            return None;
        }
        let prev = SelectObject(dc, bm);
        let ok = if shot {
            PrintWindow(h, dc, 2)
        } else {
            let icon = GetClassLongPtrW(h, GCLP_HICON) as HICON;
            if icon.is_null() {
                0
            } else {
                DrawIconEx(dc, 0, 0, icon, w, height, 0, null_mut(), DI_NORMAL)
            }
        };
        GdiFlush();
        let mut raw =
            std::slice::from_raw_parts(bits as *const u8, (w * height * 4) as usize).to_vec();
        SelectObject(dc, prev);
        DeleteObject(bm);
        DeleteDC(dc);
        if ok == 0 || raw.iter().all(|v| *v == 0) {
            return None;
        }
        for px in raw.as_chunks_mut::<4>().0 {
            px.swap(0, 2);
            if shot {
                px[3] = 255;
            }
        }
        let img = image::DynamicImage::ImageRgba8(image::RgbaImage::from_raw(
            w as u32,
            height as u32,
            raw,
        )?);
        let mut result = std::io::Cursor::new(vec![]);
        if shot {
            img.thumbnail(640, 400)
                .to_rgb8()
                .write_to(&mut result, image::ImageFormat::Jpeg)
                .ok()?;
        } else {
            img.write_to(&mut result, image::ImageFormat::Png).ok()?;
        }
        Some(STANDARD.encode(result.into_inner()))
    }
}
pub fn preview(db: &Db, i: &Item) -> Res<String> {
    i.validate()?;
    match i.kind.as_str() {
        "app" => {
            trusted(db, i)?;
            Ok("Ready".into())
        }
        "tab" if i.browser.is_empty() => Ok("Default browser".into()),
        "tab" => Err("Use browser companion".into()),
        "code" => {
            check(local(&i.path).is_some(), "File missing")?;
            Ok("Use VS Code companion".into())
        }
        _ => {
            let p = local(&i.path).ok_or("Missing or unsupported path")?;
            check(
                if i.kind == "document" {
                    safe_doc(&p)
                } else {
                    p.is_dir()
                },
                "Unsupported file type",
            )?;
            Ok("Ready".into())
        }
    }
}
#[cfg(test)]
pub fn restore(db: &Db, i: &Item, ordinal: usize) -> Res<String> {
    Ok(restore_resource(db, i, ordinal)?.msg)
}
pub fn restore_resource(db: &Db, i: &Item, ordinal: usize) -> Res<Outcome> {
    let prefs = db.prefs()?;
    if i.kind == "app" {
        return activation::open_resource(db, i, "", ordinal);
    }
    preview(db, i)?;
    if i.kind == "code" {
        return Err("Use the VS Code restore command".into());
    }
    if i.kind == "terminal" {
        let path = local(&i.path).ok_or("Directory missing")?;
        let shell = if i.group == "cmd" {
            r"C:\Windows\System32\cmd.exe"
        } else {
            r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe"
        };
        use std::os::windows::process::CommandExt;
        Command::new(shell)
            .arg(if i.group == "cmd" { "/D" } else { "-NoProfile" })
            .current_dir(path)
            .creation_flags(0x10)
            .spawn()
            .map_err(|_| "Terminal unavailable")?;
        return Ok(Outcome::new(Status::ProcessStarted, "Terminal requested"));
    }
    if prefs.reuse
        && i.kind == "folder"
        && folders().iter().any(|s| s.eq_ignore_ascii_case(&i.path))
    {
        return Ok(Outcome::new(Status::Confirmed, "Already open"));
    }
    check(
        matches!(i.kind.as_str(), "folder" | "document"),
        "Unsupported file type",
    )?;
    let target = local(&i.path)
        .ok_or("Missing path")?
        .to_string_lossy()
        .into_owned();
    let result = unsafe {
        ShellExecuteW(
            null_mut(),
            wide("open").as_ptr(),
            wide(&target).as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if result as isize <= 32 {
        return Err(format!(
            "CP-203 · ShellExecuteW · {}",
            std::io::Error::last_os_error()
        ));
    }
    Ok(Outcome::new(Status::LaunchRequested, "Open requested"))
}
pub fn pick(kind: &str) -> Res<Item> {
    let d = rfd::FileDialog::new();
    let p = match kind {
        "folder" | "terminal" => d.pick_folder(),
        "document" => d.pick_file(),
        _ => return Err("Unsupported selection".into()),
    }
    .ok_or("Cancelled")?;
    let path = p.to_string_lossy().to_string();
    let p = local(&path).ok_or("Choose a local path")?;
    check(
        if kind == "document" {
            safe_doc(&p)
        } else {
            p.is_dir()
        },
        "Unsupported file type",
    )?;
    Ok(Item {
        kind: kind.into(),
        name: p.file_name().unwrap_or_default().to_string_lossy().into(),
        path,
        ..Default::default()
    })
}

pub fn disconnected(path: &str) -> bool {
    path.as_bytes().get(1..3) == Some(b":\\")
        && path.as_bytes()[0].is_ascii_alphabetic()
        && !Path::new(&path[..3]).exists()
}
pub fn display_changed(layout: &Layout) -> bool {
    unsafe extern "system" fn visit(h: HMONITOR, _: HDC, _: *mut RECT, data: LPARAM) -> i32 {
        let l = unsafe { &*(data as *const Layout) };
        let m = monitor(h);
        let r = m.monitorInfo.rcWork;
        i32::from(
            string(&m.szDevice) != l.monitor
                || l.mw != r.right - r.left
                || l.mh != r.bottom - r.top,
        )
    }
    unsafe {
        EnumDisplayMonitors(
            null_mut(),
            std::ptr::null(),
            Some(visit),
            layout as *const Layout as isize,
        ) != 0
    }
}
