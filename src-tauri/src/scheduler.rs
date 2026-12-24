use crate::{
    backup,
    bridge::*,
    commands,
    db::{sql, Db},
    model::*,
};
use serde_json::{json, Value};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
fn due(db: &Db, key: &str, minutes: u32) -> Res<bool> {
    if minutes == 0 {
        return Ok(false);
    }
    let current = now();
    let last = db.get::<i64>(key)?;
    if last.is_none() || last.is_some_and(|v| v > current) {
        db.put(key, &current)?;
        return Ok(false);
    }
    Ok(current - last.unwrap_or(current) >= minutes as i64 * 60000)
}
fn finish(app: &AppHandle, db: &Db, key: &str, result: Res<()>, fallback: &str) -> Res<()> {
    let code = match result {
        Ok(()) => "",
        Err(e) if e == "CP-301" => "CP-301",
        Err(_) => fallback,
    };
    if !code.is_empty() {
        let mut errors = db
            .get::<Vec<(i64, String)>>("failures")?
            .unwrap_or_default();
        errors.insert(0, (now(), code.into()));
        errors.truncate(15);
        db.put("failures", &errors)?
    }
    db.put(key, &now())?;
    let _ = app.emit("scheduled", code);
    Ok(())
}
fn tick(app: &AppHandle) -> Res<()> {
    let db = db()?;
    let prefs = db.prefs()?;
    if prefs.backup_hours > 0 && due(&db, "last-backup", prefs.backup_hours.saturating_mul(60))? {
        finish(
            app,
            &db,
            "last-backup",
            backup::snapshot(&db, true),
            "CP-303",
        )?;
    }
    if !prefs.approved || prefs.paused || prefs.privacy {
        return Ok(());
    }
    for p in db
        .projects()?
        .into_iter()
        .filter(|p| !p.archived && p.auto > 0 && p.scope != "custom")
    {
        let key = format!("schedule-{}", p.id);
        if due(&db, &key, p.auto)? {
            let prefs = db.prefs()?;
            if !prefs.approved || prefs.paused || prefs.privacy {
                break;
            }
            let p = db.find(&p.id)?;
            if p.archived || p.auto == 0 {
                continue;
            }
            finish(app, &db, &key, commands::rolling(&db, &p), "CP-302")?;
        }
    }
    Ok(())
}
pub fn start(app: AppHandle) {
    std::thread::spawn(move || loop {
        if tick(&app).is_err() {
            let _ = app.emit("scheduled", "CP-302");
        }
        std::thread::sleep(Duration::from_secs(30));
    });
}
pub fn report(db: &Db) -> Res<Value> {
    let bytes: i64 = sql(db.0.query_row(
        "SELECT page_count*page_size FROM pragma_page_count,pragma_page_size",
        [],
        |r| r.get(0),
    ))?;
    let os = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
        .open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion")
        .and_then(|k| k.get_value::<String, _>("CurrentBuildNumber"))
        .unwrap_or_default();
    Ok(
        json!({"version":env!("CARGO_PKG_VERSION"),"windowsBuild":os,"webview":tauri::webview_version().ok(),"healthy":backup::integrity(db).is_ok(),"bytes":bytes,"integrations":connections(db)?,"lastAuto":db.get::<i64>("last-auto")?,"errors":db.get::<Vec<(i64,String)>>("failures")?.unwrap_or_default()}),
    )
}
