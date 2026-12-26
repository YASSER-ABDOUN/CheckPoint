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
    TestProvider,
    Background,
    PickBackground,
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
        prefs: Box<Prefs>,
        expected: Box<Prefs>,
        schedule: Option<(String, i64, u32)>,
    },
    Scan {
        #[serde(default)]
        previous: Vec<Item>,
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
    Bulk {
        action: String,
        targets: Vec<(String, i64, i64)>,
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
    Storage,
    OpenDataFolder,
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
fn scan(db: &Db, project: &str, previous: Vec<Item>) -> Res<Value> {
    check(previous.len() <= 1000, "Too many captured items")?;
    let prefs = db.prefs()?;
    let p = db.find(project)?;
    let (mut items, git) = capture(db, project, false)?;
    for item in &mut items {
        item.origin = match item.kind.as_str() {
            "tab" => "browser",
            "code" => "editor",
            _ => "scan",
        }
        .into();
    }
    let allowed = previous
        .iter()
        .enumerate()
        .filter_map(|(n, i)| (i.validate().is_ok() && prefs.allows(i, &p)).then_some(n))
        .collect::<Vec<_>>();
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
    Ok(json!({"allowed":allowed,"custom":custom,"items":items,"git":git,"owned":owned}))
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
            prefs.allows(i, &p) && (s.kind == "manual" || p.includes(i, &p.scope)),
            "This item is excluded",
        )?;
    }
    Ok(())
}
fn capture_write(db: &Db, save: Save, action: &str) -> Res<String> {
    let tx = db.writer()?;
    check_capture(db, &save)?;
    if !save.details.shot.is_empty() {
        let mut pending = SHOT.lock().map_err(|_| "Preview unavailable")?;
        let (_, item, image) = pending.as_ref().ok_or("Preview expired")?;
        check(
            save.items.contains(item)
                && *image == save.details.shot
                && platform::current_source(db, item),
            "Preview expired",
        )?;
        *pending = None;
    }
    let key = db.write_in_transaction(save, action)?;
    sql(tx.commit())?;
    Ok(key)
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
    // Only native picker destinations are eligible. Never replace live state.
    let dir = file
        .parent()
        .ok_or("Invalid destination")?
        .canonicalize()
        .map_err(|_| "Invalid destination")?;
    check(
        !dir.starts_with(
            home()?
                .canonicalize()
                .map_err(|_| "Local storage unavailable")?,
        ),
        "Choose a location outside application data",
    )?;
    let approved = if file.try_exists().map_err(|_| "Invalid destination")? {
        let (title, warning) = match db()?.prefs()?.lang.as_str() {
            "fr" => (
                "Remplacer le fichier ?",
                "Le fichier existant sera remplacé.",
            ),
            "ar" => ("استبدال الملف؟", "سيستبدل الملف الحالي بالنسخة الجديدة."),
            _ => (
                "Replace existing file?",
                "The current file will be replaced.",
            ),
        };
        check(
            rfd::MessageDialog::new()
                .set_title(title)
                .set_description(warning)
                .set_buttons(rfd::MessageButtons::YesNo)
                .show()
                == rfd::MessageDialogResult::Yes,
            "Cancelled",
        )?;
        true
    } else {
        false
    };
    write_export(&file, &mut data, approved)
}
fn write_export(file: &std::path::Path, mut data: impl Read, replace: bool) -> Res<()> {
    const ERROR: &str = "Write failed. Check disk space.";
    let dir = file.parent().ok_or(ERROR)?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(|_| ERROR)?;
    std::io::copy(&mut data, &mut tmp)
        .and_then(|_| tmp.as_file().sync_all())
        .map_err(|_| ERROR)?;
    if replace {
        check(
            file.symlink_metadata().is_ok_and(|m| m.is_file()),
            "Invalid destination",
        )?;
        tmp.persist(file).map_err(|_| ERROR)?;
    } else {
        tmp.persist_noclobber(file).map_err(|_| ERROR)?;
    }
    Ok(())
}
// Never accept a path or image bytes from IPC. Persist only the selected,
// re-encoded preview on Apply. A new selection expires the previous ticket.
static BACKGROUND: std::sync::Mutex<Option<(String, String)>> = std::sync::Mutex::new(None);
fn local_image(bytes: &[u8]) -> Res<String> {
    use base64::Engine;
    check(bytes.len() <= 12 * 1024 * 1024, "Invalid background")?;
    let format = image::guess_format(bytes).map_err(|_| "Invalid background")?;
    check(
        matches!(format, image::ImageFormat::Png | image::ImageFormat::Jpeg),
        "Invalid background",
    )?;
    let mut reader = image::ImageReader::with_format(std::io::Cursor::new(bytes), format);
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(8192);
    limits.max_image_height = Some(8192);
    limits.max_alloc = Some(96 * 1024 * 1024);
    reader.limits(limits);
    let decoded = reader.decode().map_err(|_| "Invalid background")?;
    let scaled = decoded
        .thumbnail(1920.min(decoded.width()), 1200.min(decoded.height()))
        .to_rgb8();
    let mut jpeg = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 82)
        .encode_image(&scaled)
        .map_err(|_| "Invalid background")?;
    Ok(base64::engine::general_purpose::STANDARD.encode(jpeg))
}
pub fn dispatch(app: tauri::AppHandle, r: Request) -> Res<Value> {
    use Request::*;
    let db = db()?;
    match r {
        Background => return Ok(json!(db.get::<String>("wallpaper")?)),
        PickBackground => {
            let path = rfd::FileDialog::new()
                .add_filter("PNG / JPEG", &["png", "jpg", "jpeg"])
                .pick_file()
                .ok_or("Cancelled")?;
            check(
                path.is_file() && !path.to_string_lossy().starts_with(r"\\") && !path.is_symlink(),
                "Invalid background",
            )?;
            let mut data = Vec::new();
            std::fs::File::open(path)
                .map_err(|_| "Invalid background")?
                .take(12 * 1024 * 1024 + 1)
                .read_to_end(&mut data)
                .map_err(|_| "Invalid background")?;
            let pair = (id(), local_image(&data)?);
            let preview = json!(pair);
            *BACKGROUND.lock().map_err(|_| "Invalid background")? = Some(pair);
            return Ok(preview);
        }
        Credential { remove } => crate::assistant::credential(remove)?,
        Prepare { text } => return crate::assistant::prepare(text),
        SendQuestion { token } => return Ok(json!(crate::assistant::send(&app, token)?)),
        TestProvider => return Ok(json!(crate::assistant::test_provider()?)),
        Models => return Ok(json!(crate::assistant::models()?)),
        StopAnswer => crate::assistant::cancel(),
        Query { criteria } => return Ok(json!(db.query(criteria)?)),
        Selected { ids } => return Ok(json!(db.selected(ids)?)),
        Library => {
            let library = db.library()?;
            crate::scheduler::start(app.clone());
            return Ok(json!(library));
        }
        Project { project } => {
            let tx = db.writer()?;
            if !project.id.is_empty() {
                check(
                    db.find(&project.id)?.updated == project.updated,
                    "Project changed",
                )?;
            }
            let key = db.project(project)?;
            crate::bridge::revalidate(&db, &db.prefs()?)?;
            sql(tx.commit())?;
            return Ok(json!(key));
        }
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
            sql(db.0.execute("DELETE FROM projects WHERE id=?", [&id]))?;
            sql(db
                .0
                .execute("DELETE FROM vault WHERE id=?", [format!("auto-{id}")]))?;
            db.migrate_pins()?;
            crate::bridge::revalidate(&db, &db.prefs()?)?;
            sql(tx.commit())?;
        }
        Preferences {
            prefs,
            expected,
            schedule,
        } => {
            let prefs = *prefs;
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
            crate::check_shortcuts(&prefs)?;
            check(prefs.ollama_port >= 1024, "Invalid settings")?;
            let tx = db.writer()?;
            let old = db.prefs()?;
            check(old == *expected, "Settings changed")?;
            check(
                matches!(prefs.fit.as_str(), "cover" | "contain" | "center")
                    && (40..=120).contains(&prefs.brightness)
                    && prefs.wallpaper_opacity <= 100
                    && prefs.soften <= 8,
                "Invalid background",
            )?;
            if prefs.wallpaper != old.wallpaper {
                if prefs.wallpaper.is_empty() {
                    sql(db.0.execute("DELETE FROM vault WHERE id='wallpaper'", []))?;
                } else {
                    let guard = BACKGROUND.lock().map_err(|_| "Invalid background")?;
                    let (_, image) = guard
                        .as_ref()
                        .filter(|(token, _)| token == &prefs.wallpaper)
                        .ok_or("Invalid background")?;
                    db.put("wallpaper", image)?;
                }
            }
            if let Some((id, updated, auto)) = schedule {
                let mut p = db.find(&id)?;
                check(p.updated == updated, "Project changed")?;
                p.auto = auto;
                check(
                    auto == 0 || (prefs.approved && p.reusable()),
                    "Configure scope",
                )?;
                db.project(p)?;
            }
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
            let rebind = old.global != prefs.global
                || old.shortcuts != prefs.shortcuts
                || old.globals != prefs.globals
                || old.assistant_key != prefs.assistant_key
                || old.hide_assistant != prefs.hide_assistant;
            if prefs.ai != old.ai
                || prefs.model != old.model
                || prefs.privacy
                || prefs.hide_assistant
                || prefs.ollama_port != old.ollama_port
            {
                crate::assistant::cancel()
            }
            if prefs.privacy || (old.approved && !prefs.approved) {
                forget(&db, "")?;
            } else if prefs.skip != old.skip
                || prefs.exclude != old.exclude
                || prefs.developer != old.developer
            {
                crate::bridge::revalidate(&db, &prefs)?;
            }
            db.put("prefs", &prefs)?;
            if rebind {
                if let Err(e) = crate::hotkeys(&app, &prefs) {
                    let _ = crate::hotkeys(&app, &old);
                    return Err(e);
                }
            }
            if old.startup != prefs.startup {
                if let Err(e) = startup(prefs.startup) {
                    if rebind {
                        let _ = crate::hotkeys(&app, &old);
                    }
                    return Err(e);
                }
            }
            if let Err(e) = sql(tx.commit()) {
                if rebind {
                    let _ = crate::hotkeys(&app, &old);
                }
                if old.startup != prefs.startup {
                    let _ = startup(old.startup);
                }
                return Err(e);
            }
        }
        Scan { project, previous } => return scan(&db, &project, previous),
        Pick { kind } => return Ok(json!(platform::pick(&kind)?)),
        Thumbnail { project, item } => {
            let shot = platform::screenshot(&db, &item, &db.find(&project)?)?;
            *SHOT.lock().map_err(|_| "Preview unavailable")? = Some((project, item, shot.clone()));
            return Ok(json!(shot));
        }
        Create { mut save } => {
            save.id.clear();
            return Ok(json!(capture_write(&db, save, "Created")?));
        }
        Overwrite { save } => {
            check(!save.id.is_empty(), "Save required")?;
            return Ok(json!(capture_write(&db, save, "Overwrite")?));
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
        Bulk { action, targets } => return Ok(json!(db.bulk(&action, &targets)?)),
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
            let password = zeroize::Zeroizing::new(password);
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
            let password = zeroize::Zeroizing::new(password);
            let path = rfd::FileDialog::new()
                .add_filter("Checkpoint", &["checkpoint"])
                .pick_file()
                .ok_or("Cancelled")?;
            let mut data = vec![];
            std::fs::File::open(path)
                .and_then(|f| f.take(security::SINGLE as u64 + 1).read_to_end(&mut data))
                .map_err(|_| "Cannot read file")?;
            let save = security::import(data, &password)?;
            *crate::PENDING.lock().map_err(|_| "Import unavailable")? = Some((now(), save.clone()));
            return Ok(json!(save));
        }
        Accept { token, project } => {
            let (at, mut s) = crate::PENDING
                .lock()
                .map_err(|_| "Import unavailable")?
                .take()
                .ok_or("Import expired")?;
            check(
                s.id == token && (0..600000).contains(&now().saturating_sub(at)),
                "Import expired",
            )?;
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
        Archive { password } => export_file(
            &crate::backup::export(&db, &zeroize::Zeroizing::new(password))?,
            "cpvault",
        )?,
        Inspect {
            password,
            scheduled,
        } => return crate::backup::preview(&zeroize::Zeroizing::new(password), &scheduled),
        RecoverBackup { token } => crate::backup::recover(&db, &token)?,
        Diagnostics { export } => {
            let report = crate::scheduler::report(&db)?;
            if export {
                export_file(report.to_string().as_bytes(), "json")?
            }
            return Ok(report);
        }
        Schedule { project } => return crate::scheduler::state(&db, &db.find(&project)?),
        Storage => return crate::backup::storage(&db),
        OpenDataFolder => platform::open_data_folder()?,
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
                sql(tx.execute_batch("DELETE FROM vault WHERE id IN ('prefs','wallpaper');"))?;
            }
            if has("companion") || has("settings") {
                forget(&db, "")?;
            }
            if has("diagnostics") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id='failures';"))?;
            }
            if has("history") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id LIKE 'chat%';"))?;
            }
            if has("all") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id NOT LIKE 'owned-%';"))?;
            }
            if has("checkpoints") || has("projects") {
                sql(tx.execute_batch("DELETE FROM vault WHERE id='home-pins'"))?;
            }
            if has("projects") {
                db.project(crate::model::Project {
                    name: "Personal Workspace".into(),
                    icon: "Layers".into(),
                    color: "#108575".into(),
                    ..Default::default()
                })?;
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
    fn background_accepts_only_bounded_rasters() -> Res<()> {
        assert!(local_image(b"<svg/>").is_err());
        let mut png = std::io::Cursor::new(vec![]);
        image::RgbImage::new(10, 12)
            .write_to(&mut png, image::ImageFormat::Png)
            .unwrap();
        assert!(local_image(&png.into_inner())?.starts_with("/9j/"));
        Ok(())
    }
    #[test]
    fn safe_replace() -> Res<()> {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join("save.checkpoint");
        write_export(&path, b"before".as_slice(), false)?;
        assert!(write_export(&path, b"bad".as_slice(), false).is_err());
        struct Fault;
        impl std::io::Read for Fault {
            fn read(&mut self, _: &mut [u8]) -> std::io::Result<usize> {
                Err(std::io::Error::other("full"))
            }
        }
        assert!(write_export(&path, Fault, true).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"before");
        assert_eq!(std::fs::read_dir(tmp.path()).unwrap().count(), 1);
        write_export(&path, b"after".as_slice(), true)?;
        assert_eq!(std::fs::read(path).unwrap(), b"after");
        Ok(())
    }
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
