use super::*;
use serde_json::{json, Value};
use std::sync::Mutex;
use windows_sys::Win32::Security::{
    Cryptography::{CertGetNameStringW, CERT_NAME_SIMPLE_DISPLAY_TYPE},
    WinTrust::*,
};
#[derive(Clone, serde::Serialize, serde::Deserialize, Default)]
#[serde(default)]
pub struct AppRecord {
    pub(super) path: String,
    pub(super) digest: String,
    pub(super) publisher: String,
    pub(super) package: String,
    pub(super) approved: bool,
}
fn publisher(path: &Path) -> String {
    let name = wide(&path.to_string_lossy());
    let mut info = WINTRUST_FILE_INFO {
        cbStruct: std::mem::size_of::<WINTRUST_FILE_INFO>() as u32,
        pcwszFilePath: name.as_ptr(),
        ..Default::default()
    };
    let mut trust = WINTRUST_DATA {
        cbStruct: std::mem::size_of::<WINTRUST_DATA>() as u32,
        dwUIChoice: WTD_UI_NONE,
        dwUnionChoice: WTD_CHOICE_FILE,
        Anonymous: WINTRUST_DATA_0 { pFile: &mut info },
        dwStateAction: WTD_STATEACTION_VERIFY,
        dwProvFlags: WTD_CACHE_ONLY_URL_RETRIEVAL,
        ..Default::default()
    };
    let mut action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
    let mut display = [0; 512];
    // A publisher is shown only for a successful offline Authenticode policy result.
    unsafe {
        if WinVerifyTrust(
            -1isize as HWND,
            &mut action,
            (&mut trust as *mut WINTRUST_DATA).cast(),
        ) == 0
        {
            let provider = WTHelperProvDataFromStateData(trust.hWVTStateData);
            if !provider.is_null() {
                let signer = WTHelperGetProvSignerFromChain(provider, 0, 0, 0);
                if !signer.is_null() {
                    let cert = WTHelperGetProvCertFromChain(signer, 0);
                    if !cert.is_null() && !(*cert).pCert.is_null() {
                        CertGetNameStringW(
                            (*cert).pCert,
                            CERT_NAME_SIMPLE_DISPLAY_TYPE,
                            0,
                            null_mut(),
                            display.as_mut_ptr(),
                            512,
                        );
                    }
                }
            }
        }
        trust.dwStateAction = WTD_STATEACTION_CLOSE;
        WinVerifyTrust(
            -1isize as HWND,
            &mut action,
            (&mut trust as *mut WINTRUST_DATA).cast(),
        );
    }
    string(&display)
}
fn executable(raw: &str) -> Res<PathBuf> {
    let p = local(raw).ok_or("Application missing")?;
    let name = p.file_name().and_then(|n| n.to_str()).unwrap_or_default();
    check(
        p.is_file()
            && allowed(name)
            && name.to_ascii_lowercase().ends_with(".exe")
            && p == Path::new(raw),
        "Unsupported application",
    )?;
    Ok(p)
}
pub(super) fn observed(path: &Path, package: String) -> Res<AppRecord> {
    let publisher = publisher(path);
    Ok(AppRecord {
        path: path.to_string_lossy().into(),
        digest: identity(path)?,
        approved: !publisher.is_empty(),
        publisher,
        package,
    })
}
pub(super) fn record(db: &Db, i: &Item) -> Res<AppRecord> {
    check(
        i.kind == "app" && i.key.starts_with("exe-"),
        "Map this app to an open local window",
    )?;
    let a = if let Some(a) = db.get::<AppRecord>(&i.key)? {
        a
    } else {
        TEMP.lock()
            .map_err(|_| "Review expired")?
            .iter()
            .find(|c| c.item.key == i.key && now() - c.time < 900000)
            .and_then(|c| c.application.clone())
            .ok_or("Unknown app")?
    };
    check(
        a.path == i.path
            && Path::new(&a.path)
                .file_name()
                .is_some_and(|n| n.eq_ignore_ascii_case(&i.name)),
        "Application reference mismatch",
    )?;
    Ok(a)
}
pub(super) fn verified(db: &Db, i: &Item) -> Res<AppRecord> {
    let a = record(db, i)?;
    let p = executable(&a.path)?;
    check(identity(&p)? == a.digest, "Application updated")?;
    check(a.approved, "Requires approval")?;
    Ok(a)
}
pub(super) fn trusted(db: &Db, i: &Item) -> Res<PathBuf> {
    Ok(verified(db, i)?.path.into())
}
struct Candidate {
    token: String,
    id: String,
    revision: i64,
    index: usize,
    time: i64,
    item: Item,
    application: Option<AppRecord>,
}
static REVIEWS: Mutex<Vec<Candidate>> = Mutex::new(Vec::new());
pub fn review(db: &Db, s: &Save, index: usize, source: &str) -> Res<Value> {
    let old = s.items.get(index).ok_or("Resource missing")?;
    check(s.deleted == 0, "Recover first")?;
    let mut next = old.clone();
    let mut app = None;
    let previous = if old.kind == "app" {
        record(db, old).ok()
    } else {
        None
    };
    if old.kind == "app" {
        let (candidate, package) = match source {
            "current" => {
                let a = previous.as_ref().ok_or("Locate application")?;
                (a.path.clone(), a.package.clone())
            }
            "pick" => {
                let p = rfd::FileDialog::new()
                    .add_filter("Application", &["exe"])
                    .pick_file()
                    .ok_or("Cancelled")?;
                (p.to_string_lossy().into(), String::new())
            }
            k if k.starts_with("exe-") => {
                let a = db.get::<AppRecord>(k)?.ok_or("Unknown app")?;
                check(
                    windows().iter().any(|w| w.path == a.path),
                    "Window changed. Rescan first.",
                )?;
                (a.path, a.package)
            }
            _ => return Err("Unsupported repair".into()),
        };
        let p = executable(&candidate)?;
        let a = observed(&p, package)?;
        next.name = p.file_name().unwrap_or_default().to_string_lossy().into();
        next.path = candidate;
        next.icon.clear();
        next.key = format!("exe-{}", id());
        app = Some(a);
    } else if old.kind == "code" {
        let dialog = rfd::FileDialog::new();
        let p = if old.group == "folder" {
            dialog.pick_folder()
        } else {
            dialog.pick_file()
        }
        .ok_or("Cancelled")?;
        next.path = p.to_string_lossy().into();
        next.name = p.file_name().unwrap_or_default().to_string_lossy().into();
        check(local(&next.path).is_some(), "Missing file")?;
    } else {
        next = pick(&old.kind)?;
    }
    let token = id();
    let response = json!({"token":token,"before":previous,"after":app,"path":next.path});
    let mut list = REVIEWS.lock().map_err(|_| "Review unavailable")?;
    list.retain(|c| now() - c.time < 300000);
    check(list.len() < 64, "Too many pending reviews")?;
    list.push(Candidate {
        token,
        id: s.id.clone(),
        revision: s.updated,
        index,
        time: now(),
        item: next,
        application: app,
    });
    Ok(response)
}
pub fn approve(db: &Db, token: String, persist: bool) -> Res<Value> {
    let mut list = REVIEWS.lock().map_err(|_| "Review unavailable")?;
    let pos = list
        .iter()
        .position(|c| c.token == token)
        .ok_or("Review expired")?;
    let mut c = list.remove(pos);
    drop(list);
    let mut s = db.save(&c.id)?;
    check(
        now() - c.time < 300000
            && s.updated == c.revision
            && s.deleted == 0
            && c.index < s.items.len(),
        "Review expired",
    )?;
    if let Some(a) = c.application.as_mut() {
        let p = executable(&a.path)?;
        check(
            identity(&p)? == a.digest && publisher(&p) == a.publisher,
            "Application updated",
        )?;
        a.approved = true;
    }
    if persist {
        let tx = crate::db::sql(db.0.unchecked_transaction())?;
        if let Some(a) = &c.application {
            db.put(&c.item.key, a)?
        }
        s.items[c.index] = c.item;
        db.write_in_transaction(s, "Overwrite")?;
        crate::db::sql(tx.commit())?;
        Ok(Value::Null)
    } else {
        let token = id();
        let item = c.item.clone();
        let mut list = TEMP.lock().map_err(|_| "Review expired")?;
        list.retain(|c| now() - c.time < 900000);
        check(list.len() < 1000, "Review expired")?;
        list.push(Candidate {
            token: token.clone(),
            ..c
        });
        Ok(json!({"item":item,"token":token}))
    }
}
static TEMP: Mutex<Vec<Candidate>> = Mutex::new(Vec::new());
pub fn repaired(s: &Save, index: usize, token: &str) -> Res<Item> {
    check(s.deleted == 0, "Recover first")?;
    if token.is_empty() {
        return s.items.get(index).cloned().ok_or("Unknown item".into());
    }
    TEMP.lock()
        .map_err(|_| "Review expired")?
        .iter()
        .find(|c| {
            c.id == s.id
                && c.revision == s.updated
                && c.index == index
                && c.token == token
                && now() - c.time < 900000
        })
        .map(|c| c.item.clone())
        .ok_or("Review expired".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn brave_update() -> Res<()> {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("brave.exe");
        std::fs::write(&p, b"v1").unwrap();
        let db = Db::open(Path::new(":memory:"))?;
        let mut app = observed(&p, String::new())?;
        let i = Item {
            kind: "app".into(),
            name: "brave.exe".into(),
            key: "exe-test".into(),
            path: app.path.clone(),
            ..Default::default()
        };
        assert!(!app.approved);
        app.approved = true;
        db.put(&i.key, &app)?;
        assert!(trusted(&db, &i).is_ok());
        std::fs::write(&p, b"v2").unwrap();
        assert_eq!(trusted(&db, &i).unwrap_err(), "Application updated");
        std::fs::rename(&p, dir.path().join("moved.exe")).unwrap();
        assert_eq!(trusted(&db, &i).unwrap_err(), "Application missing");
        Ok(())
    }
}
