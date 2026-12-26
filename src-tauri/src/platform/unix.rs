//! Strictly local NSWorkspace / GIO adapters. No command lines cross this boundary.
use crate::{
    db::Db,
    model::*,
    restore::{distance, Outcome, Status},
};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    ffi::{c_char, c_void, CStr, CString},
    path::{Path, PathBuf},
    sync::Mutex,
};
type Visit =
    extern "C" fn(*mut c_void, *const c_char, *const c_char, u64, i32, i32, i32, i32, i32, i32);
extern "C" {
    fn cp_list(ctx: *mut c_void, visit: Visit);
    fn cp_open(path: *const c_char, app: i32) -> i32;
    fn cp_focus(handle: u64, x: i32, y: i32, w: i32, h: i32) -> i32;
    fn cp_prompt(out: *mut c_char) -> i32;
    #[cfg(not(test))]
    fn cp_secret(candidate: *const c_char, out: *mut c_char) -> i32;
    #[cfg(target_os = "macos")]
    fn cp_access() -> i32;
}
#[cfg(target_os = "macos")]
pub fn accessibility() -> bool {
    unsafe { cp_access() != 0 }
}
#[cfg(not(test))]
pub fn secret() -> Res<[u8; 32]> {
    use aes_gcm::aead::{rand_core::RngCore, OsRng};
    static KEY: Mutex<Option<[u8; 32]>> = Mutex::new(None);
    let mut cache = KEY.lock().map_err(|_| "Keyring unavailable")?;
    if let Some(key) = *cache {
        return Ok(key);
    }
    let mut key = [0u8; 32];
    OsRng.fill_bytes(&mut key);
    let text = key.iter().map(|v| format!("{v:02x}")).collect::<String>();
    let candidate = CString::new(text).unwrap();
    let mut buf = [0 as c_char; 65];
    // SAFETY: both sides use 64 ASCII hex digits and one terminator.
    check(
        unsafe { cp_secret(candidate.as_ptr(), buf.as_mut_ptr()) } == 1,
        "Unlock Keychain or Secret Service and reopen Checkpoint",
    )?;
    let hex = unsafe { CStr::from_ptr(buf.as_ptr()) }
        .to_str()
        .map_err(|_| "Keyring unavailable")?;
    check(hex.len() == 64 && hex.is_ascii(), "Keyring unavailable")?;
    for (n, byte) in key.iter_mut().enumerate() {
        *byte =
            u8::from_str_radix(&hex[n * 2..n * 2 + 2], 16).map_err(|_| "Keyring unavailable")?;
    }
    buf.fill(0);
    *cache = Some(key);
    Ok(key)
}
pub fn credential() -> Res<String> {
    let mut buf = [0 as c_char; 513];
    check(unsafe { cp_prompt(buf.as_mut_ptr()) } == 1, "Cancelled")?;
    let answer = unsafe { CStr::from_ptr(buf.as_ptr()) }
        .to_string_lossy()
        .into_owned();
    buf.fill(0);
    Ok(answer)
}
#[derive(Clone)]
struct Window {
    handle: u64,
    item: Item,
}
extern "C" fn visit(
    ctx: *mut c_void,
    path: *const c_char,
    name: *const c_char,
    handle: u64,
    x: i32,
    y: i32,
    w: i32,
    h: i32,
    mw: i32,
    mh: i32,
) {
    if ctx.is_null() || path.is_null() || name.is_null() {
        return;
    }
    // SAFETY: cp_list calls this synchronously and never retains the context.
    let (windows, path, name) = unsafe {
        (
            &mut *ctx.cast::<Vec<Window>>(),
            CStr::from_ptr(path),
            CStr::from_ptr(name),
        )
    };
    let (Ok(path), Ok(name)) = (path.to_str(), name.to_str()) else {
        return;
    };
    if windows.len() >= 500
        || !Path::new(path).is_absolute()
        || [
            "checkpoint",
            "keychain",
            "keepass",
            "1password",
            "bitwarden",
        ]
        .iter()
        .any(|s| name.to_lowercase().contains(s))
    {
        return;
    }
    let layout = (w > 0 && h > 0).then(|| Layout {
        x,
        y,
        w,
        h,
        mw,
        mh,
        dpi: 96,
        monitor: "desktop".into(),
        ..Default::default()
    });
    windows.push(Window {
        handle,
        item: Item {
            kind: "app".into(),
            path: path.into(),
            name: name.into(),
            layout,
            ..Default::default()
        },
    });
}
fn windows() -> Vec<Window> {
    let mut v = Vec::new();
    if crate::capabilities::report()["session"] == "Wayland" {
        return v;
    }
    unsafe { cp_list((&mut v as *mut Vec<Window>).cast(), visit) }
    v
}
fn path(s: &str) -> Res<PathBuf> {
    let p = Path::new(s);
    check(
        p.is_absolute()
            && !s.starts_with("//")
            && !s.contains('\0')
            && !p
                .components()
                .any(|c| matches!(c, std::path::Component::ParentDir)),
        "Unsafe path",
    )?;
    let actual = p.canonicalize().map_err(|_| "Missing")?;
    check(actual == p, "Locate the original file")?;
    Ok(actual)
}
fn identity(value: &str) -> Res<String> {
    let p = path(value)?;
    #[cfg(target_os = "linux")]
    let files = {
        check(
            p.extension().is_some_and(|x| x == "desktop") && p.is_file(),
            "Unsupported",
        )?;
        vec![p]
    };
    #[cfg(target_os = "macos")]
    let files = {
        check(
            p.extension().is_some_and(|x| x == "app") && p.is_dir(),
            "Unsupported",
        )?;
        let mut files = vec![p.join("Contents/Info.plist")];
        let mut bin: Vec<_> = std::fs::read_dir(p.join("Contents/MacOS"))
            .map_err(|_| "Missing")?
            .flatten()
            .map(|e| e.path())
            .filter(|v| v.is_file())
            .collect();
        bin.sort();
        check(!bin.is_empty() && bin.len() < 128, "Unsupported")?;
        files.extend(bin);
        files
    };
    let mut hash = Sha256::new();
    hash.update(value.as_bytes());
    for f in files {
        let mut file = std::fs::File::open(f).map_err(|_| "Missing")?;
        std::io::copy(&mut file, &mut hash).map_err(|_| "Missing")?;
    }
    Ok(format!("{:x}", hash.finalize()))
}
fn remember(db: &Db, i: &mut Item) -> Res<()> {
    let digest = identity(&i.path)?;
    i.key = format!("desktop-{digest}");
    db.put(&i.key, &i.path)
}
pub fn scan_scoped(db: &Db, p: &Project, prefs: &Prefs, automatic: bool) -> Res<Vec<Item>> {
    let mut items = vec![];
    if !prefs.skip.contains(&"app".to_owned()) && !p.skip.contains(&"app".to_owned()) {
        for Window { mut item, .. } in windows() {
            if prefs.allows(&item, p)
                && remember(db, &mut item).is_ok()
                && (!automatic || p.includes(&item, &p.scope))
            {
                items.push(item)
            }
        }
    }
    for root in std::iter::once(&p.path).chain(&p.roots) {
        if !root.is_empty() && Path::new(root).is_dir() {
            let item = local_item("folder", Path::new(root));
            if prefs.allows(&item, p) {
                items.push(item)
            }
        }
    }
    Ok(items)
}
fn local_item(kind: &str, p: &Path) -> Item {
    Item {
        kind: kind.into(),
        path: p.to_string_lossy().into_owned(),
        name: p
            .file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned(),
        ..Default::default()
    }
}
pub fn pick(kind: &str) -> Res<Item> {
    let dialog = rfd::FileDialog::new();
    let file = match kind {
        "folder" => dialog.pick_folder(),
        "code" | "document" => dialog.pick_file(),
        "app" => dialog
            .add_filter(
                "Application",
                if cfg!(target_os = "linux") {
                    &["desktop"]
                } else {
                    &["app"]
                },
            )
            .pick_file(),
        _ => return Err("Unsupported".into()),
    }
    .ok_or("Cancelled")?;
    let mut item = local_item(kind, &file.canonicalize().map_err(|_| "Missing")?);
    if kind == "app" {
        remember(&crate::bridge::db()?, &mut item)?;
    }
    Ok(item)
}
pub fn open_data_folder() -> Res<()> {
    let path = crate::bridge::home()?;
    check(
        path.symlink_metadata().is_ok_and(|m| m.is_dir()),
        "Unsafe directory",
    )?;
    let path = CString::new(path.to_str().ok_or("Invalid destination")?)
        .map_err(|_| "Invalid destination")?;
    check(
        unsafe { cp_open(path.as_ptr(), 0) } == 1,
        "Cannot open data folder",
    )
}
pub fn current_source(_: &Db, _: &Item) -> bool {
    false
}
pub fn screenshot(_: &Db, _: &Item, _: &Project) -> Res<String> {
    Err("Unsupported".into())
}
pub fn preview(db: &Db, i: &Item) -> Res<String> {
    i.validate()?;
    let p = path(&i.path)?;
    match i.kind.as_str() {
        "app" => check(
            i.key == format!("desktop-{}", identity(&i.path)?)
                && db.get::<String>(&i.key)?.as_ref() == Some(&i.path),
            "Application updated",
        )?,
        "folder" => check(p.is_dir(), "Missing")?,
        "document" => {
            let ext = p
                .extension()
                .and_then(|s| s.to_str())
                .unwrap_or_default()
                .to_lowercase();
            check(
                p.is_file()
                    && matches!(
                        ext.as_str(),
                        "pdf"
                            | "md"
                            | "txt"
                            | "png"
                            | "jpg"
                            | "jpeg"
                            | "docx"
                            | "pptx"
                            | "xlsx"
                            | "odt"
                            | "ods"
                            | "rtf"
                            | "epub"
                            | "rvt"
                            | "dwg"
                            | "blend"
                            | "psd"
                            | "csv"
                    ),
                "Unsupported",
            )?;
        }
        "code" => check(p.is_dir() || p.is_file(), "Missing")?,
        _ => return Err("Unsupported".into()),
    }
    Ok("Ready".into())
}
pub fn restore_resource(db: &Db, i: &Item, _: usize) -> Res<Outcome> {
    preview(db, i)?;
    check(
        matches!(i.kind.as_str(), "folder" | "document" | "app"),
        "Unsupported",
    )?;
    let target = CString::new(i.path.as_bytes()).map_err(|_| "Unsafe path")?;
    check(
        unsafe { cp_open(target.as_ptr(), i32::from(i.kind == "app")) } == 1,
        "Open failed",
    )?;
    Ok(Outcome::new(Status::LaunchRequested, "Requested").via("desktop"))
}
pub mod activation {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};
    static CANCEL: AtomicU64 = AtomicU64::new(0);
    pub fn cancel() {
        CANCEL.fetch_add(1, Ordering::SeqCst);
    }
    static USED: Mutex<Option<(String, Vec<u64>)>> = Mutex::new(None);
    pub fn open_resource(db: &Db, i: &Item, run: &str, _ordinal: usize) -> Res<Outcome> {
        let epoch = CANCEL.load(Ordering::SeqCst);
        preview(db, i)?;
        let prefs = db.prefs()?;
        let candidates = windows();
        let mut used = USED.lock().map_err(|_| "Cancelled")?;
        let (current, taken) = used.get_or_insert_with(|| (run.to_owned(), vec![]));
        if current != run {
            *current = run.to_owned();
            taken.clear()
        }
        let Some(win) = candidates
            .into_iter()
            .filter(|w| w.item.path == i.path && !taken.contains(&w.handle))
            .min_by_key(|w| {
                w.item
                    .layout
                    .as_ref()
                    .map_or(u64::MAX, |l| distance(i.layout.as_ref(), l))
            })
        else {
            return restore_resource(db, i, 0);
        };
        if !prefs.reuse {
            return restore_resource(db, i, 0);
        }
        taken.push(win.handle);
        drop(used);
        let saved = i.layout.as_ref().filter(|_| prefs.position);
        let (x, y, w, h) = saved.map_or((0, 0, 0, 0), |l| (l.x, l.y, l.w, l.h));
        check(
            unsafe { cp_focus(win.handle, x, y, w, h) } == 1,
            "Permission required",
        )?;
        if saved.is_some() {
            for _ in 0..6 {
                std::thread::sleep(std::time::Duration::from_millis(140));
                check(epoch == CANCEL.load(Ordering::SeqCst), "Cancelled")?;
                if let Some(l) = windows()
                    .into_iter()
                    .find(|a| a.handle == win.handle && a.item.path == i.path)
                    .and_then(|w| w.item.layout)
                {
                    let error = [
                        x.abs_diff(l.x),
                        y.abs_diff(l.y),
                        w.abs_diff(l.w),
                        h.abs_diff(l.h),
                    ]
                    .into_iter()
                    .max()
                    .unwrap_or(u32::MAX);
                    if error <= 32 {
                        return Ok(Outcome::new(
                            if error <= 4 {
                                Status::PositionConfirmed
                            } else {
                                Status::PositionApproximate
                            },
                            "Window detected",
                        )
                        .via("native"));
                    }
                }
            }
            return Ok(Outcome::new(
                Status::PartiallyRestored,
                "Layout unconfirmed",
            ));
        }
        Ok(Outcome::new(Status::WindowReused, "Window reused"))
    }
}
pub fn display_changed(l: &Layout) -> bool {
    windows()
        .iter()
        .filter_map(|w| w.item.layout.as_ref())
        .next()
        .is_some_and(|m| m.mw != l.mw || m.mh != l.mh)
}
pub fn disconnected(_: &str) -> bool {
    false
}
struct Repair {
    token: String,
    id: String,
    revision: i64,
    index: usize,
    time: i64,
    item: Item,
    approved: bool,
}
static REVIEWS: Mutex<Vec<Repair>> = Mutex::new(Vec::new());
pub fn review(db: &Db, s: &Save, index: usize, source: &str) -> Res<Value> {
    let old = s.items.get(index).ok_or("Missing")?;
    let item = if source == "pick" {
        if old.kind == "code" && old.group == "folder" {
            let mut item = pick("folder")?;
            item.kind = "code".into();
            item.group = "folder".into();
            item
        } else {
            pick(&old.kind)?
        }
    } else {
        check(old.kind == "app", "Unsupported")?;
        let mut i = if source.starts_with("desktop-") {
            let path = db.get::<String>(source)?.ok_or("Application unavailable")?;
            let found = windows()
                .into_iter()
                .find(|w| w.item.path == path)
                .ok_or("Window disappeared")?;
            check(
                source == format!("desktop-{}", identity(&path)?),
                "Application updated",
            )?;
            found.item
        } else {
            old.clone()
        };
        remember(db, &mut i)?;
        i
    };
    preview(db, &item)?;
    let token = id();
    let result = json!({"token":token,"path":item.path,"after":if item.kind=="app"{Some(json!({"digest":identity(&item.path)?,"path":item.path,"publisher":""}))}else{None}});
    let mut list = REVIEWS.lock().map_err(|_| "Review expired")?;
    list.retain(|r| now() - r.time < 900000);
    check(list.len() < 500, "Review expired")?;
    list.push(Repair {
        token,
        id: s.id.clone(),
        revision: s.updated,
        index,
        time: now(),
        item,
        approved: false,
    });
    Ok(result)
}
pub fn approve(db: &Db, token: String, persist: bool) -> Res<Value> {
    let mut list = REVIEWS.lock().map_err(|_| "Review expired")?;
    let r = list
        .iter_mut()
        .find(|r| r.token == token && !r.approved && now() - r.time < 300000)
        .ok_or("Review expired")?;
    let mut s = db.save(&r.id)?;
    check(s.deleted == 0 && s.updated == r.revision, "Refresh library")?;
    preview(db, &r.item)?;
    r.approved = true;
    if persist {
        s.items[r.index] = r.item.clone();
        db.write(s, "Overwrite")?;
        Ok(Value::Null)
    } else {
        Ok(json!({"token":r.token,"item":r.item}))
    }
}
pub fn repaired(s: &Save, index: usize, token: &str) -> Res<Item> {
    if token.is_empty() {
        return s.items.get(index).cloned().ok_or("Missing".into());
    }
    REVIEWS
        .lock()
        .map_err(|_| "Review expired")?
        .iter()
        .find(|r| {
            r.approved
                && r.token == token
                && r.id == s.id
                && r.index == index
                && s.updated == r.revision
                && now() - r.time < 900000
        })
        .map(|r| r.item.clone())
        .ok_or("Review expired".into())
}
