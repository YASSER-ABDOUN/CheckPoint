use crate::{bridge::*, db::*, model::*, platform, security};
use serde::Deserialize;
use serde_json::{json, Value};
use std::io::Read;
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Request {
    Credential {
        remove: bool,
    },
    Prepare {
        text: String,
    },
    SendQuestion {
        token: String,
    },
    Models,
    StopAnswer,
    Query {
        criteria: crate::catalog::Query,
    },
    Selected {
        ids: Vec<String>,
    },
    Library,
    Full {
        id: String,
    },
    Page {
        offset: usize,
    },
    Connections,
    Unregister {
        browser: String,
    },
    Diagnostics {
        export: bool,
    },
    Backups,
    Archive {
        password: String,
    },
    Inspect {
        password: String,
        scheduled: String,
    },
    RecoverBackup {
        token: String,
    },
    CompareGit {
        id: String,
    },
    Review {
        id: String,
        index: usize,
        source: String,
    },
    Approve {
        token: String,
        persist: bool,
    },
    Cancel,
    Project {
        project: Project,
    },
    DeleteProject {
        id: String,
    },
    DuplicateProject {
        id: String,
    },
    Preferences {
        prefs: Prefs,
    },
    Scan {
        project: String,
    },
    Pick {
        kind: String,
    },
    Thumbnail {
        project: String,
        item: Item,
    },
    Create {
        save: Save,
    },
    Edit {
        id: String,
        details: Details,
        updated: i64,
    },
    Overwrite {
        save: Save,
    },
    Unlock {
        id: String,
    },
    Trash {
        id: String,
    },
    Recover {
        id: String,
    },
    Versions {
        id: String,
    },
    Restored {
        id: String,
        updated: i64,
    },
    Preview {
        id: String,
    },
    Restore {
        id: String,
        index: usize,
        updated: i64,
        run: String,
        attempt: u32,
        token: String,
    },
    Export {
        id: String,
        password: String,
    },
    Import {
        password: String,
    },
    Accept {
        project: String,
        token: String,
    },
    Register {
        browser: String,
        extension: String,
    },
    Poll {
        transfer: String,
    },
    CancelTransfer {
        transfer: String,
    },
    Send {
        policy: String,
        id: String,
        indices: Vec<usize>,
        updated: i64,
        tokens: Vec<String>,
        kind: String,
    },
    Clear {
        parts: Vec<String>,
    },
    Removal,
    Schedule {
        project: String,
    },
    Backup,
    Forget,
}
pub fn capture(db: &Db, project: &str, automatic: bool) -> Res<(Vec<Item>, String)> {
    let prefs = db.prefs()?;
    let p = db.find(project)?;
    let mut items = platform::scan_scoped(db, &p, &prefs, automatic)?;
    let mut git = String::new();
    if !prefs.privacy {
        for channel in db.get::<Vec<String>>("channels")?.unwrap_or_default() {
            if let Some(m) = db.get::<Message>(&channel)? {
                if (0..900000).contains(&(now() - m.time)) {
                    if channel == "code"
                        && prefs.developer
                        && prefs.exclude.is_empty()
                        && p.exclude.is_empty()
                        && m.items.iter().all(|i| p.owns(i) && prefs.allows(i, &p))
                    {
                        git = m.git;
                    }
                    items.extend(m.items.into_iter().filter(|i| prefs.allows(i, &p)));
                }
            }
        }
    }
    Ok((items, git))
}
fn scan(db: &Db, project: &str) -> Res<Value> {
    let p = db.find(project)?;
    let (items, git) = capture(db, project, false)?;
    let owned = items
        .iter()
        .enumerate()
        .filter(|(_, i)| p.owns(i))
        .map(|(idx, _)| idx)
        .collect::<Vec<_>>();
    let custom = items
        .iter()
        .enumerate()
        .filter_map(|(n, i)| p.includes(i, "custom").then_some(n))
        .collect::<Vec<_>>();
    Ok(json!({"custom":custom,"items":items,"git":git,"owned":owned}))
}
pub fn rolling(db: &Db, p: &Project) -> Res<()> {
    let (mut items, mut git) = capture(db, &p.id, true)?;
    if items
        .iter()
        .any(|i| i.kind == "code" && !p.includes(i, &p.scope))
    {
        git.clear()
    }
    items.retain(|i| p.includes(i, &p.scope));
    if !items.iter().any(|i| i.kind == "code") {
        git.clear()
    }
    check(!items.is_empty(), "CP-301")?;
    let s = Save {
        kind: "auto".into(),
        project: p.id.clone(),
        items,
        details: Details {
            name: match db.prefs()?.lang.as_str() {
                "ar" => "حفظ تلقائي",
                "fr" => "Enregistrement automatique",
                _ => "Auto save",
            }
            .into(),
            git,
            ..Default::default()
        },
        ..Default::default()
    };
    let tx = sql(rusqlite::Transaction::new_unchecked(
        &db.0,
        rusqlite::TransactionBehavior::Immediate,
    ))?;
    check(!db.prefs()?.privacy, "CP-301")?;
    check_capture(db, &s)?;
    let key = db.write_in_transaction(s, "Created")?;
    sql(tx.commit())?;
    db.put("last-auto", &db.save(&key)?.updated)
}
static SHOT: std::sync::Mutex<Option<(String, Item, String)>> = std::sync::Mutex::new(None);
pub(crate) fn check_capture(db: &Db, s: &Save) -> Res<()> {
    let prefs = db.prefs()?;
    let p = db.find(&s.project)?;
    check(!s.items.is_empty(), "Select at least one resource")?;
    if !s.details.shot.is_empty() {
        check(
            SHOT.lock()
                .map_err(|_| "Preview unavailable")?
                .as_ref()
                .is_some_and(|(project, i, shot)| {
                    project == &p.id && s.items.contains(i) && shot == &s.details.shot
                }),
            "Preview expired",
        )?;
    }
    check(
        !p.archived && (s.details.shot.is_empty() || prefs.shots && !prefs.privacy),
        "Permission required",
    )?;
    check(
        s.kind == "manual" || prefs.approved,
        "Approve capture preferences in Settings first",
    )?;
    for i in &s.items {
        check(
            prefs.allows(i, &p) && (s.kind != "auto" || p.includes(i, &p.scope)),
            "This item is excluded",
        )?;
    }
    Ok(())
}
pub fn export_file(data: &[u8], extension: &str) -> Res<()> {
    export_stream(data, extension)
}
pub fn export_stream(mut data: impl Read, extension: &str) -> Res<()> {
    let file = rfd::FileDialog::new()
        .set_file_name(format!("Checkpoint-{}.{}", now(), extension))
        .add_filter("Checkpoint", &[extension])
        .save_file()
        .ok_or("Cancelled")?;
    check(
        file.extension().is_some_and(|e| e == extension),
        "Incorrect file extension",
    )?;
    let mut f = std::fs::OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(&file)
        .map_err(|_| "Choose a new file name")?;
    if std::io::copy(&mut data, &mut f)
        .and_then(|_| f.sync_all())
        .is_err()
    {
        drop(f);
        let _ = std::fs::remove_file(file);
        return Err("Write failed. Check disk space.".into());
    }
    Ok(())
}
pub fn dispatch(app: tauri::AppHandle, r: Request) -> Res<Value> {
    use Request::*;
    let db = db()?;
    match r {
        Credential { remove } => crate::assistant::credential(remove)?,
        Prepare { text } => return crate::assistant::prepare(text),
        SendQuestion { token } => return Ok(json!(crate::assistant::send(&app, token)?)),
        Models => return Ok(json!(crate::assistant::models()?)),
        StopAnswer => crate::assistant::cancel(),
        Query { criteria } => return Ok(json!(db.query(criteria)?)),
        Selected { ids } => return Ok(json!(db.selected(ids)?)),
        Library => return Ok(json!(db.library()?)),
        Project { project } => return Ok(json!(db.project(project)?)),
        DuplicateProject { id } => return Ok(json!(db.duplicate_project(&id)?)),
        DeleteProject { id } => {
            let tx = sql(db.0.unchecked_transaction())?;
            check(
                db.projects()?.iter().any(|p| p.id != id && !p.archived),
                "Keep one active project",
            )?;
            let keys = sql(sql(db.0.prepare("SELECT id FROM saves WHERE project=?"))?
                .query_map([&id], |r| r.get::<_, String>(0)))?
            .collect::<rusqlite::Result<Vec<_>>>();
            for k in sql(keys)? {
                check(!db.entry_protected(&k)?, "Unlock protected saves first")?;
            }
            sql(db.0.execute("DELETE FROM projects WHERE id=?", [id]))?;
            sql(tx.commit())?;
        }
        Preferences { prefs } => {
            check(
                (30..=300).contains(&prefs.ai_wait)
                    && (600..=8000).contains(&prefs.verify_ms)
                    && (90..=125).contains(&prefs.zoom)
                    && prefs.blur <= 36
                    && (68..=100).contains(&prefs.opacity)
                    && valid(&prefs.assistant_key, 60)
                    && (1..=500).contains(&prefs.retention)
                    && (1..=4096).contains(&prefs.budget)
                    && prefs.mode < 6
                    && (3..=90).contains(&prefs.timeout)
                    && (1..=50).contains(&prefs.backup_keep)
                    && valid(&prefs.model, 100)
                    && matches!(prefs.ai.as_str(), "offline" | "ollama" | "openai")
                    && prefs.delay <= 10000
                    && prefs.shortcuts.len() == 6
                    && prefs.shortcuts.iter().all(|v| valid(v, 60))
                    && prefs.exclude.len() < 1000
                    && matches!(prefs.lang.as_str(), "en" | "fr" | "ar")
                    && serde_json::to_vec(&prefs).is_ok_and(|v| v.len() < 256000),
                "Invalid settings",
            )?;
            let old = db.prefs()?;
            if prefs.privacy {
                crate::catalog::clear_cache()
            }
            if prefs.privacy
                || !prefs.shots
                || prefs.exclude != old.exclude
                || prefs.skip != old.skip
            {
                *SHOT.lock().map_err(|_| "Preview unavailable")? = None;
            }
            if old.global != prefs.global || old.shortcuts != prefs.shortcuts {
                if let Err(e) = crate::hotkeys(&app, &prefs) {
                    let _ = crate::hotkeys(&app, &old);
                    return Err(e);
                }
            }
            if old.startup != prefs.startup {
                startup(prefs.startup)?
            }
            if prefs.ai != old.ai || prefs.model != old.model || prefs.privacy {
                crate::assistant::cancel()
            }
            if old.privacy != prefs.privacy
                || prefs.skip != old.skip
                || old.exclude != prefs.exclude
            {
                forget(&db, "")?;
            }
            db.put("prefs", &prefs)?;
        }
        Scan { project } => return scan(&db, &project),
        Pick { kind } => return Ok(json!(platform::pick(&kind)?)),
        Thumbnail { project, item } => {
            let shot = platform::screenshot(&db, &item, &db.find(&project)?)?;
            *SHOT.lock().map_err(|_| "Preview unavailable")? = Some((project, item, shot.clone()));
            return Ok(json!(shot));
        }
        Create { mut save } => {
            check_capture(&db, &save)?;
            save.id.clear();
            return Ok(json!(db.write(save, "Created")?));
        }
        Overwrite { save } => {
            check_capture(&db, &save)?;
            check(!save.id.is_empty(), "Save required")?;
            return Ok(json!(db.write(save, "Overwrite")?));
        }
        Edit {
            id,
            details,
            updated,
        } => {
            let mut s = db.save(&id)?;
            check(
                details.shot.is_empty() || details.shot == s.details.shot,
                "Preview expired",
            )?;
            s.details = details;
            s.updated = updated;
            db.write(s, "Edit")?;
        }
        Unlock { id } => {
            db.write(db.save(&id)?, "Unlock")?;
        }
        Trash { id } => db.status(&id, "Trash")?,
        Recover { id } => db.status(&id, "Recover")?,
        Versions { id } => return Ok(json!(db.versions(&id)?)),
        Restored { id, updated } => db.status_checked(&id, "Restored", Some(updated))?,
        Full { id } => return Ok(json!(db.save(&id)?)),
        Page { offset } => return Ok(json!(db.page(offset)?)),
        CompareGit { id } => {
            let s = db.save(&id)?;
            let prefs = db.prefs()?;
            if !prefs.privacy
                && prefs.developer
                && !s.details.git.is_empty()
                && !prefs.skip.contains(&"code".into())
            {
                let p = db.find(&s.project)?;
                if let Some(latest) = db.get::<Message>("code")? {
                    if !latest.git.is_empty()
                        && latest.git != s.details.git
                        && (0..900000).contains(&(now() - latest.time))
                        && latest
                            .items
                            .iter()
                            .all(|i| p.owns(i) && prefs.allows(i, &p))
                    {
                        return Ok(json!(latest.git));
                    }
                }
            }
            return Ok(Value::Null);
        }
        Review { id, index, source } => {
            return platform::review(&db, &db.save(&id)?, index, &source)
        }
        Approve { token, persist } => return platform::approve(&db, token, persist),
        Cancel => platform::activation::cancel(),
        Preview { id } => {
            let s = db.save(&id)?;
            let prefs = db.prefs()?;
            let project = db.find(&s.project)?;
            let reports=s.items.iter().map(|i|{
            let outcome=if !prefs.allows(i,&project){Err("This item is excluded".to_string())}
              else if i.kind=="tab"{i.validate().and_then(|_|channel(&db,i).map(|_|"Ready".to_owned()))}
              else{platform::preview(&db,i).and_then(|msg|{if i.kind=="code"{channel(&db,i)?;}Ok(msg)})};
            match outcome{
              Ok(msg)=>json!({"ok":true,"msg":if i.layout.as_ref().is_some_and(platform::display_changed){"Display changed"}else{&msg}}),
              Err(msg)=>json!({"ok":false,"msg":if platform::disconnected(&i.path){"Disconnected"}else{&msg}}),
            }
          }).collect::<Vec<_>>();
            return Ok(json!(reports));
        }
        Restore {
            id,
            index,
            updated,
            run,
            attempt,
            token,
        } => {
            let s = db.save(&id)?;
            check(s.updated == updated && valid(&run, 64), "Refresh library")?;
            let i = platform::repaired(&s, index, &token)?;
            check(
                db.prefs()?.allows(&i, &db.find(&s.project)?)
                    && !matches!(i.kind.as_str(), "tab" | "code"),
                "This item is excluded",
            )?;
            let start = std::time::Instant::now();
            let result = if i.kind == "app" {
                platform::activation::open_resource(&db, &i, &run, 0)
            } else {
                platform::restore_resource(&db, &i, 0)
            };
            return Ok(json!(result
                .unwrap_or_else(crate::restore::Outcome::failure)
                .identify(&s, index, attempt, start.elapsed().as_millis() as u64)));
        }
        Export { id, password } => {
            let mut s = db.save(&id)?;
            s.details.shot.clear();
            for i in &mut s.items {
                i.icon.clear();
                i.key.clear();
                if i.kind == "app" {
                    i.path.clear()
                }
            }
            let data = serde_json::to_vec(&s).map_err(|_| "Cannot export")?;
            check(
                security::fits(data.len(), security::SINGLE),
                "File too large",
            )?;
            let bytes = security::portable(data, &password, true)?;
            export_file(&bytes, "checkpoint")?;
        }
        Import { password } => {
            let path = rfd::FileDialog::new()
                .add_filter("Checkpoint", &["checkpoint"])
                .pick_file()
                .ok_or("Cancelled")?;
            let mut data = vec![];
            std::fs::File::open(path)
                .and_then(|f| f.take(security::SINGLE as u64 + 1).read_to_end(&mut data))
                .map_err(|_| "Cannot read file")?;
            let save = security::import(data, &password)?;
            *crate::PENDING.lock().map_err(|_| "Import unavailable")? = Some(save.clone());
            return Ok(json!(save));
        }
        Accept { token, project } => {
            let mut s = crate::PENDING
                .lock()
                .map_err(|_| "Import unavailable")?
                .take()
                .ok_or("Import expired")?;
            check(s.id == token, "Import expired")?;
            s.id.clear();
            s.project = project;
            return Ok(json!(db.write(s, "Imported")?));
        }
        Register { browser, extension } => register(&db, &browser, &extension)?,
        Poll { transfer } => return poll(&db, &transfer, false),
        CancelTransfer { transfer } => return poll(&db, &transfer, true),
        Send {
            policy,
            id,
            indices,
            kind,
            updated,
            tokens,
        } => {
            let s = db.save(&id)?;
            let prefs = db.prefs()?;
            let p = db.find(&s.project)?;
            check(
                s.updated == updated
                    && matches!(kind.as_str(), "tab" | "code")
                    && indices.len() <= 1000,
                "Unsupported integration",
            )?;
            let mut items = vec![];
            for (n, index) in indices.into_iter().enumerate() {
                let i = platform::repaired(&s, index, tokens.get(n).map_or("", String::as_str))?;
                check(i.kind == kind && prefs.allows(&i, &p), "Invalid selection")?;
                i.validate()?;
                if i.kind == "code" {
                    platform::preview(&db, &i)?;
                }
                items.push(i)
            }
            check(
                matches!(policy.as_str(), "allow" | "window" | "profile" | "global"),
                "Invalid selection",
            )?;
            return Ok(json!(queue(&db, items, s.project, policy)?));
        }
        Connections => return Ok(json!(connections(&db)?)),
        Unregister { browser } => remove(&db, &browser)?,
        Forget => forget(&db, "")?,
        Backup => crate::backup::snapshot(&db, false)?,
        Backups => return Ok(json!(crate::backup::list()?)),
        Archive { password } => export_file(&crate::backup::export(&db, &password)?, "cpvault")?,
        Inspect {
            password,
            scheduled,
        } => return crate::backup::preview(&password, &scheduled),
        RecoverBackup { token } => crate::backup::recover(&db, &token)?,
        Diagnostics { export } => {
            let report = crate::scheduler::report(&db)?;
            if export {
                export_file(report.to_string().as_bytes(), "json")?
            }
            return Ok(report);
        }
        Schedule { project } => return crate::scheduler::state(&db, &db.find(&project)?),
        Removal => {
            return Ok(
                json!({"backups":crate::backup::owned(&db,0,false)?,"projects":db.projects()?.len(),"saves":db.ids()?.len()}),
            )
        }
        Clear { parts } => {
            crate::catalog::clear_cache();
            let has = |v: &str| parts.iter().any(|x| x == "all" || x == v);
            crate::assistant::cancel();
            *SHOT.lock().map_err(|_| "Preview unavailable")? = None;
            *crate::PENDING.lock().map_err(|_| "Import unavailable")? = None;
            if has("credentials") {
                crate::assistant::credential(true)?;
            }
            if has("registrations") {
                for b in ["chrome", "edge", "brave"] {
                    if db.get::<String>(b)?.is_some_and(|s| !s.is_empty()) {
                        remove(&db, b)?;
                    }
                }
                forget(&db, "")?;
            }
            if has("settings") {
                if db.prefs()?.startup {
                    startup(false)?;
                }
                crate::hotkeys(&app, &Prefs::default())?;
            }
            if has("backups") {
                crate::backup::owned(&db, 0, true)?;
            }
            if has("projects") || has("checkpoints") {
                forget(&db, "")?;
                crate::backup::discard();
            }
            let tx = sql(db.0.unchecked_transaction())?;
            if has("projects") || has("checkpoints") {
                sql(tx.execute_batch("DELETE FROM saves; DELETE FROM vault WHERE id LIKE 'schedule-%' OR id='last-auto' OR id LIKE 'auto-%';"))?;
            }
            if has("projects") {
                sql(tx.execute_batch("DELETE FROM projects;"))?;
            }
            if has("settings") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id='prefs';"))?;
            }
            if has("history") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id LIKE 'chat%';"))?;
            }
            if has("all") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id NOT LIKE 'owned-%';"))?;
            }
            sql(tx.commit())?;
            sql(db.0.execute_batch("VACUUM;"))?;
        }
    }
    Ok(Value::Null)
}

#[cfg(test)]
mod validation {
    use super::*;
    #[test]
    fn screenshot_must_belong_to_selection() -> Res<()> {
        let db = Db::open(std::path::Path::new(":memory:"))?;
        db.put(
            "prefs",
            &Prefs {
                shots: true,
                ..Default::default()
            },
        )?;
        let item = Item {
            kind: "app".into(),
            name: "demo".into(),
            ..Default::default()
        };
        let mut save = Save {
            kind: "manual".into(),
            project: db.projects()?[0].id.clone(),
            details: Details {
                shot: "fixture".into(),
                ..Default::default()
            },
            items: vec![item.clone()],
            ..Default::default()
        };
        *SHOT.lock().unwrap() = Some((save.project.clone(), item.clone(), "fixture".into()));
        check_capture(&db, &save)?;
        save.items[0].name = "other".into();
        assert!(check_capture(&db, &save).is_err());
        save.items = vec![item];
        db.put(
            "prefs",
            &Prefs {
                privacy: true,
                shots: true,
                ..Default::default()
            },
        )?;
        assert!(check_capture(&db, &save).is_err());
        *SHOT.lock().unwrap() = None;
        Ok(())
    }
}
