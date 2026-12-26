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
#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct BackupTimer {
    attempt: i64,
    success: i64,
    next: i64,
    retry: i64,
    failures: u32,
    hours: u32,
}
pub fn backup_state(db: &Db) -> Res<BackupTimer> {
    Ok(db.get("backup-timer")?.unwrap_or_default())
}
impl BackupTimer {
    fn record(&mut self, at: i64, ok: bool) {
        self.attempt = at;
        if ok {
            self.success = at;
            self.failures = 0;
            self.retry = 0;
            self.next = at + i64::from(self.hours) * 3600000;
        } else {
            self.failures = self.failures.saturating_add(1);
            self.retry = at + (60000_i64 << (self.failures - 1).min(6)).min(3600000);
        }
    }
}
fn backup_tick(db: &Db, app: &AppHandle, hours: u32) -> Res<()> {
    let mut timer = backup_state(db)?;
    let at = now();
    let interval = i64::from(hours) * 3600000;
    if timer.hours != hours || timer.next > at + interval || timer.attempt > at {
        timer.hours = hours;
        timer.retry = 0;
        timer.failures = 0;
        timer.next = if hours == 0 { 0 } else { at + interval };
        return db.put("backup-timer", &timer);
    }
    if hours == 0 || at < timer.retry.max(timer.next) {
        return Ok(());
    }
    let result = backup::snapshot(db, true);
    timer.record(now(), result.is_ok());
    db.put("backup-timer", &timer)?;
    if timer.failures <= 1 {
        finish(app, db, "last-backup-attempt", result, "CP-303")?;
    }
    Ok(())
}
#[test]
fn backup_retries_do_not_postpone_success() {
    let mut t = BackupTimer {
        hours: 24,
        ..Default::default()
    };
    t.record(100, true);
    let due = t.next;
    t.record(due, false);
    assert_eq!(t.retry, due + 60000);
    assert_eq!(t.success, 100);
    t.record(t.retry, false);
    assert_eq!(t.failures, 2);
    assert_eq!(t.retry, due + 180000);
    t.record(t.retry, true);
    assert_eq!(t.retry, 0);
    assert_eq!(t.failures, 0);
    assert_eq!(t.next, t.success + 86400000);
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
    backup_tick(&db, app, prefs.backup_hours)?;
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
    static STARTED: std::sync::Once = std::sync::Once::new();
    STARTED.call_once(|| {
        std::thread::spawn(move || {
            let mut next = 0;
            let mut cursor = 0;
            loop {
                let at = now();
                backup::expire_previews(at);
                if cursor > 0 || at >= next || next > at + 600000 {
                    if let Ok(row) = db().and_then(|db| retire(&db, at, cursor)) {
                        cursor = row;
                    }
                    next = at + 600000;
                }
                if tick(&app).is_err() {
                    let _ = app.emit("scheduled", "CP-302");
                }
                std::thread::sleep(Duration::from_secs(30));
            }
        });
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
        json!({"backupTimer":backup_state(db)?,"capabilities":crate::capabilities::report(),"version":env!("CARGO_PKG_VERSION"),"windowsBuild":os,"webview":tauri::webview_version().ok(),"healthy":backup::integrity(db).is_ok(),"bytes":bytes,"integrations":connections(db)?,"backupTimer":backup_state(db)?,"lastAuto":db.get::<i64>("last-auto")?,"errors":db.get::<Vec<(i64,String)>>("failures")?.unwrap_or_default()}),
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
