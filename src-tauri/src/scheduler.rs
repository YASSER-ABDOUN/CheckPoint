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
#[derive(Default, serde::Serialize, serde::Deserialize)]
struct Timer {
    attempt: i64,
    success: i64,
    changed: i64,
    next: i64,
    failures: u32,
    error: String,
    interval: u32,
}
pub fn state(db: &Db, p: &Project) -> Res<Value> {
    let prefs = db.prefs()?;
    let reason = if p.auto == 0 {
        "Off"
    } else if p.archived {
        "Archived"
    } else if prefs.privacy {
        "Privacy mode"
    } else if prefs.paused {
        "Paused"
    } else if !prefs.approved {
        "Approve capture preferences first"
    } else if !p.schedulable(&prefs) {
        "Configure scope"
    } else {
        ""
    };
    let timer = db
        .get::<Timer>(&format!("auto-{}", p.id))?
        .unwrap_or_default();
    Ok(json!({"reason":reason,"timer":timer,"usable":p.schedulable(&prefs)}))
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
        .filter(|p| !p.archived && p.auto > 0 && p.schedulable(&prefs))
    {
        let key = format!("auto-{}", p.id);
        let mut t = db.get::<Timer>(&key)?.unwrap_or_default();
        let interval = i64::from(p.auto) * 60000;
        if t.next == 0 || t.interval != p.auto || t.next > now() + interval {
            t.interval = p.auto;
            t.next = now() + interval;
            db.put(&key, &t)?;
            continue;
        }
        if t.next <= now() {
            let prefs = db.prefs()?;
            if !prefs.approved || prefs.paused || prefs.privacy {
                break;
            }
            let p = db.find(&p.id)?;
            if p.archived || p.auto == 0 {
                continue;
            }
            t.attempt = now();
            let result = commands::rolling(&db, &p);
            t.record(now(), interval, &result, db.get("last-auto")?.unwrap_or(0));
            db.put(&key, &t)?;
            finish(app, &db, "last-attempt", result, "CP-302")?;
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
    #[cfg(not(windows))]
    let os = "";
    #[cfg(windows)]
    let os = winreg::RegKey::predef(winreg::enums::HKEY_LOCAL_MACHINE)
        .open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion")
        .and_then(|k| k.get_value::<String, _>("CurrentBuildNumber"))
        .unwrap_or_default();
    Ok(
        json!({"capabilities":crate::capabilities::report(),"version":env!("CARGO_PKG_VERSION"),"windowsBuild":os,"webview":tauri::webview_version().ok(),"healthy":backup::integrity(db).is_ok(),"bytes":bytes,"integrations":connections(db)?,"lastAuto":db.get::<i64>("last-auto")?,"errors":db.get::<Vec<(i64,String)>>("failures")?.unwrap_or_default()}),
    )
}

impl Timer {
    fn record(&mut self, at: i64, interval: i64, result: &Res<()>, last_changed: i64) {
        self.next = at + interval;
        match result {
            Ok(()) => {
                self.success = at;
                self.changed = last_changed;
                self.failures = 0;
                self.error.clear();
            }
            Err(e) => {
                self.failures += 1;
                self.error = if e == "CP-301" { "CP-301" } else { "CP-302" }.into();
                if self.failures <= 3 {
                    self.next = at + interval.min(30000 << (self.failures - 1))
                } else {
                    self.failures = 0
                }
            }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn retry_window_preserves_last_success() {
        let mut timer = Timer::default();
        timer.record(123, 300000, &Ok(()), 100);
        for (n, delay) in [30000, 60000, 120000, 300000].into_iter().enumerate() {
            let t = 500000 * (n as i64 + 1);
            timer.record(t, 300000, &Err("CP-301".into()), 0);
            assert_eq!(timer.next, t + delay);
            assert_eq!(timer.success, 123);
            assert_eq!(timer.changed, 100);
        }
        timer.record(4000000, 300000, &Ok(()), 100);
        assert_eq!(timer.changed, 100);
        assert!(timer.error.is_empty());
        assert_eq!(timer.failures, 0)
    }
    #[test]
    fn reusable_custom_schedule() -> Res<()> {
        let db = Db::open(std::path::Path::new(":memory:"))?;
        db.put(
            "prefs",
            &Prefs {
                approved: true,
                skip: vec![],
                ..Default::default()
            },
        )?;
        let mut p = db.projects()?.remove(0);
        p.auto = 15;
        p.scope = "custom".into();
        assert_eq!(state(&db, &p)?["reason"], "Configure scope");
        p.domains.push("example.test".into());
        db.project(p.clone())?;
        assert_eq!(state(&db, &db.find(&p.id)?)?["reason"], "");
        Ok(())
    }
}
