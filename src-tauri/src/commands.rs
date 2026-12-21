use crate::{bridge::*, db::*, model::*, platform, security};
use serde::Deserialize;
use serde_json::{json, Value};
use std::io::{Read, Write};
#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
pub enum Request {
    Library,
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
    },
    Preview {
        id: String,
    },
    Restore {
        id: String,
        index: usize,
    },
    Locate {
        id: String,
        index: usize,
    },
    Map {
        id: String,
        index: usize,
        item: Item,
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
    Send {
        id: String,
        indices: Vec<usize>,
        kind: String,
    },
    Clear,
    Backup,
    Forget,
}
fn capture(db: &Db, project: &str) -> Res<Value> {
    let prefs = db.prefs()?;
    let p = db.find(project)?;
    let mut items = platform::scan(db, &p, &prefs)?;
    let mut git = String::new();
    for k in ["tab", "code"] {
        if !prefs.skip.iter().any(|s| s == k) && !p.skip.iter().any(|s| s == k) {
            if let Some(m) = db.get::<Message>(k)? {
                if now() - m.time < 900000 {
                    if k == "code" && prefs.exclude.is_empty() {
                        git = m.git;
                    }
                    items.extend(m.items.into_iter().filter(|i| prefs.allows(i, &p)));
                }
            }
        }
    }
    Ok(json!({"items":items,"git":git}))
}
fn check_capture(db: &Db, s: &Save) -> Res<()> {
    let prefs = db.prefs()?;
    let p = db.find(&s.project)?;
    check(
        !p.archived && (s.details.shot.is_empty() || prefs.shots),
        "Permission required",
    )?;
    check(
        s.kind == "manual" || prefs.approved,
        "Approve capture preferences in Settings first",
    )?;
    for i in &s.items {
        check(prefs.allows(i, &p), "This item is excluded")?;
    }
    Ok(())
}
fn selected(s: &Save, index: usize) -> Res<&Item> {
    check(s.deleted == 0, "Recover this checkpoint first")?;
    s.items.get(index).ok_or("Unknown item".into())
}
fn export_file(data: &[u8], extension: &str) -> Res<()> {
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
        .open(file)
        .map_err(|_| "Choose a new file name")?;
    f.write_all(data)
        .and_then(|_| f.sync_all())
        .map_err(|_| "Write failed. Check disk space.".into())
}
pub fn dispatch(app: tauri::AppHandle, r: Request) -> Res<Value> {
    use Request::*;
    let db = db()?;
    match r {
        Library => return Ok(json!(db.library()?)),
        Project { project } => return Ok(json!(db.project(project)?)),
        DuplicateProject { id } => return Ok(json!(db.duplicate_project(&id)?)),
        DeleteProject { id } => {
            let lib = db.library()?;
            check(
                lib.projects.len() > 1
                    && !lib
                        .saves
                        .iter()
                        .any(|s| s.project == id && s.details.protected),
                "Keep one project and unlock protected saves first",
            )?;
            sql(db.0.execute("DELETE FROM projects WHERE id=?", [id]))?;
        }
        Preferences { prefs } => {
            check(
                (1..=500).contains(&prefs.retention)
                    && (1..=4096).contains(&prefs.budget)
                    && prefs.mode < 6
                    && prefs.delay <= 10000
                    && prefs.shortcuts.len() == 6
                    && prefs.shortcuts.iter().all(|v| valid(v, 60))
                    && prefs.exclude.len() < 1000
                    && matches!(prefs.lang.as_str(), "en" | "fr" | "ar")
                    && serde_json::to_vec(&prefs).is_ok_and(|v| v.len() < 256000),
                "Invalid settings",
            )?;
            let old = db.prefs()?;
            if old.global != prefs.global || old.shortcuts != prefs.shortcuts {
                if let Err(e) = crate::hotkeys(&app, &prefs) {
                    let _ = crate::hotkeys(&app, &old);
                    return Err(e);
                }
            }
            if old.startup != prefs.startup {
                startup(prefs.startup)?
            }
            for k in ["tab", "code"] {
                if prefs.skip.iter().any(|s| s == k) || prefs.exclude != old.exclude {
                    db.put(k, &Message::default())?;
                    db.put(&format!("out-{k}"), &Message::default())?;
                }
            }
            db.put("prefs", &prefs)?;
        }
        Scan { project } => return capture(&db, &project),
        Pick { kind } => return Ok(json!(platform::pick(&kind)?)),
        Thumbnail { project, item } => {
            return Ok(json!(platform::screenshot(
                &db,
                &item,
                &db.find(&project)?
            )?))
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
        Restored { id } => db.status(&id, "Restored")?,
        Preview { id } => {
            let s = db.save(&id)?;
            return Ok(json!(s
                .items
                .iter()
                .map(|i| match platform::preview(&db, i) {
                    Ok(msg) => json!({"ok":true,"msg":msg}),
                    Err(msg) => json!({"ok":false,"msg":msg}),
                })
                .collect::<Vec<_>>()));
        }
        Restore { id, index } => {
            let s = db.save(&id)?;
            let i = selected(&s, index)?;
            let n = s.items[..index].iter().filter(|v| v.key == i.key).count();
            return Ok(json!(platform::restore(&db, i, n)?));
        }
        Locate { id, index } => {
            let mut s = db.save(&id)?;
            let item = platform::pick(&selected(&s, index)?.kind)?;
            s.items[index] = item;
            db.write(s, "Overwrite")?;
        }
        Map { id, index, item } => {
            let mut s = db.save(&id)?;
            check(
                selected(&s, index)?.kind == "app" && item.kind == "app",
                "Choose a local application",
            )?;
            platform::preview(&db, &item)?;
            s.items[index] = item;
            db.write(s, "Overwrite")?;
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
            let bytes = security::portable(
                serde_json::to_vec(&s).map_err(|_| "Cannot export")?,
                &password,
                true,
            )?;
            export_file(&bytes, "checkpoint")?;
        }
        Import { password } => {
            let path = rfd::FileDialog::new()
                .add_filter("Checkpoint", &["checkpoint"])
                .pick_file()
                .ok_or("Cancelled")?;
            let mut data = vec![];
            std::fs::File::open(path)
                .and_then(|f| f.take(16777217).read_to_end(&mut data))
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
        Send { id, indices, kind } => {
            let s = db.save(&id)?;
            check(
                matches!(kind.as_str(), "tab" | "code") && indices.len() <= 1000,
                "Unsupported integration",
            )?;
            let mut items = vec![];
            for idx in indices {
                let i = selected(&s, idx)?;
                check(i.kind == kind, "Invalid selection")?;
                platform::preview(&db, i)?;
                items.push(i.clone());
            }
            db.put(
                &format!("out-{kind}"),
                &Message {
                    op: "restore".into(),
                    items,
                    time: now(),
                    ..Default::default()
                },
            )?;
        }
        Forget => {
            for k in ["tab", "code", "out-tab", "out-code"] {
                db.put(k, &Message::default())?;
            }
        }
        Backup => {
            let tmp = home()?.join(format!("{}.backup", id()));
            sql(db
                .0
                .backup("main", &tmp, None::<fn(rusqlite::backup::Progress)>))?;
            let data = std::fs::read(&tmp).map_err(|_| "Backup failed")?;
            let _ = std::fs::remove_file(tmp);
            export_file(&data, "sqlite")?;
        }
        Clear => {
            startup(false)?;
            crate::hotkeys(&app, &Prefs::default())?;
            sql(db.0.execute_batch(
                "BEGIN IMMEDIATE;DELETE FROM projects;DELETE FROM vault;COMMIT;VACUUM;",
            ))?;
        }
    }
    Ok(Value::Null)
}
