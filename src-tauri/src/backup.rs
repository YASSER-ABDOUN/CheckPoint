use crate::{
    bridge::home,
    db::{sql, Db},
    model::*,
    security::{portable, seal},
};
use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    fs,
    path::Path,
    sync::Mutex,
};

#[derive(Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct Archive {
    schema: u8,
    projects: Vec<Project>,
    entries: Vec<(Save, Vec<Save>)>,
}
static PENDING: Mutex<Option<(String, i64, Archive)>> = Mutex::new(None);
const LIMIT: u64 = crate::security::ARCHIVE as u64;
pub fn expire_previews(at: i64) {
    if let Ok(mut single) = crate::PENDING.lock() {
        if single
            .as_ref()
            .is_some_and(|(created, _)| !(0..600000).contains(&at.saturating_sub(*created)))
        {
            *single = None;
        }
    }
    if let Ok(mut archive) = PENDING.lock() {
        if archive
            .as_ref()
            .is_some_and(|(_, created, _)| !(0..600000).contains(&at.saturating_sub(*created)))
        {
            *archive = None;
        }
    }
}
pub fn discard() {
    if let Ok(mut pending) = PENDING.lock() {
        *pending = None
    }
}
pub fn integrity(db: &Db) -> Res<()> {
    let result: String = sql(db.0.query_row("PRAGMA quick_check", [], |r| r.get(0)))?;
    check(
        result == "ok"
            && !sql(db.0.query_row(
                "SELECT EXISTS(SELECT 1 FROM pragma_foreign_key_check)",
                [],
                |r| r.get::<_, bool>(0),
            ))?,
        "CP-102 · Database damaged",
    )
}
fn collect(db: &Db) -> Res<Archive> {
    let tx = sql(db.0.unchecked_transaction())?;
    integrity(db)?;
    let mut entries = Vec::new();
    for key in db.ids()? {
        entries.push((db.save(&key)?, db.versions(&key)?))
    }
    let data = Archive {
        schema: 1,
        projects: db.projects()?,
        entries,
    };
    sql(tx.commit())?;
    Ok(data)
}
fn validate(mut data: Archive, external: bool) -> Res<Archive> {
    check(
        data.schema == 1
            && !data.projects.is_empty()
            && data.projects.len() <= 10000
            && data.entries.len() <= 100000,
        "Invalid archive",
    )?;
    let mut projects = HashMap::new();
    for p in &mut data.projects {
        check(
            !p.id.is_empty()
                && projects.insert(p.id.clone(), p.slots).is_none()
                && (10..=100000).contains(&p.slots)
                && valid(&p.name, 256)
                && !p.name.trim().is_empty()
                && serde_json::to_vec(&p).is_ok_and(|v| v.len() < 128000),
            "Invalid project",
        )?;
        p.auto = 0;
        p.scope = "project".into();
        p.favorite = false;
        if external {
            p.refs.clear();
            p.apps.clear();
            p.domains.clear();
            p.roots.clear();
            p.path.clear();
            p.color = "#137b70".into();
            p.icon = "Layers".into();
        }
    }
    let mut ids = HashSet::new();
    let mut slots = HashSet::new();
    for (s, versions) in &mut data.entries {
        let slots_count = projects.get(&s.project).ok_or("Invalid project")?;
        check(
            !s.id.is_empty()
                && ids.insert(s.id.clone())
                && versions.len() <= 500
                && match s.kind.as_str() {
                    "manual" => {
                        (1..=*slots_count).contains(&s.slot)
                            && (s.deleted != 0 || slots.insert((s.project.clone(), s.slot)))
                    }
                    "auto" | "quick" => s.slot == 0,
                    _ => false,
                },
            "Invalid checkpoint",
        )?;
        let owner = s.id.clone();
        let project = s.project.clone();
        for v in std::iter::once(s).chain(versions) {
            check(
                v.id == owner
                    && v.project == project
                    && v.items.len() <= 1000
                    && v.created >= 0
                    && v.updated >= v.created
                    && v.details.captured >= 0
                    && [
                        v.created,
                        v.details.captured,
                        v.updated,
                        v.deleted,
                        v.restored,
                    ]
                    .iter()
                    .all(|x| (0..=253402300799999).contains(x)),
                "Invalid history",
            )?;
            v.details.validate()?;
            v.details.imported = true;
            if external {
                v.details.shot.clear();
            }
            for i in &mut v.items {
                i.validate()?;
                i.key.clear();
                i.icon.clear();
                if i.kind == "app" || external && i.kind != "tab" {
                    i.path.clear()
                }
                if external {
                    i.layout = None;
                }
            }
        }
    }
    Ok(data)
}
pub fn export(db: &Db, pass: &str) -> Res<Vec<u8>> {
    let tx = sql(db.0.unchecked_transaction())?;
    integrity(db)?;
    let projects = db.projects()?;
    let head = validate(
        Archive {
            schema: 1,
            projects: projects.clone(),
            entries: vec![],
        },
        true,
    )?;
    // Stream entries independently without relying on serde field order.
    let mut data = br#"{"schema":1,"projects":"#.to_vec();
    serde_json::to_writer(&mut data, &head.projects).map_err(|_| "Invalid archive")?;
    data.extend_from_slice(br#","entries":["#);
    let keys = db.ids()?;
    check(keys.len() <= 100000, "File too large")?;
    let by_id: HashMap<_, _> = projects.into_iter().map(|p| (p.id.clone(), p)).collect();
    for (n, k) in keys.into_iter().enumerate() {
        let save = db.save(&k)?;
        let project = by_id.get(&save.project).ok_or("Invalid project")?.clone();
        let part = validate(
            Archive {
                schema: 1,
                projects: vec![project],
                entries: vec![(save, db.versions(&k)?)],
            },
            true,
        )?;
        if n > 0 {
            data.push(b',');
        }
        serde_json::to_writer(&mut data, &part.entries[0]).map_err(|_| "Invalid archive")?;
        check(
            crate::security::fits(data.len() + 2, LIMIT as usize),
            "File too large",
        )?;
    }
    data.extend_from_slice(b"]}");
    sql(tx.commit())?;
    portable(data, pass, true)
}
fn local(path: &Path) -> Res<Archive> {
    let c = sql(Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY,
    ))?;
    sql(c.execute_batch("PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;"))?;
    crate::db::local_format(&c)?;
    let version: i32 = sql(c.query_row("PRAGMA user_version", [], |r| r.get(0)))?;
    check((1..=4).contains(&version), "Unknown backup schema")?;
    if version == 1 {
        sql(c.execute_batch("PRAGMA query_only=OFF;CREATE TEMP TABLE catalog(owner TEXT PRIMARY KEY,data BLOB);PRAGMA query_only=ON;"))?
    }
    validate(collect(&Db(c))?, false)
}
pub fn preview(pass: &str, scheduled: &str) -> Res<Value> {
    let ext = if pass.is_empty() { "sqlite" } else { "cpvault" };
    let path = if scheduled.is_empty() {
        rfd::FileDialog::new()
            .add_filter("Checkpoint", &[ext])
            .pick_file()
            .ok_or("Cancelled")?
    } else {
        check(
            backup_list(&home()?.join("backups"))?.contains(&scheduled.to_owned()),
            "Unknown backup",
        )?;
        home()?.join("backups").join(scheduled)
    };
    check(
        path.extension().is_some_and(|x| x == ext),
        "Incorrect file extension",
    )?;
    let data = if pass.is_empty() {
        local(&path)?
    } else {
        use std::io::Read;
        let mut bytes = Vec::new();
        fs::File::open(path)
            .and_then(|f| f.take(LIMIT + 1).read_to_end(&mut bytes))
            .map_err(|_| "Cannot read file")?;
        validate(
            serde_json::from_slice(&portable(bytes, pass, false)?)
                .map_err(|_| "Invalid archive")?,
            true,
        )?
    };
    let token = id();
    let info = json!({"token":token,"projects":data.projects.iter().map(|p|&p.name).collect::<Vec<_>>(),"count":data.entries.len(),"versions":data.entries.iter().map(|(_,v)|v.len()).sum::<usize>()});
    *PENDING.lock().map_err(|_| "Import unavailable")? = Some((token, now(), data));
    Ok(info)
}
pub fn recover(db: &Db, token: &str) -> Res<()> {
    let (key, time, data) = PENDING
        .lock()
        .map_err(|_| "Import unavailable")?
        .take()
        .ok_or("Import expired")?;
    check(
        key == token && (0..600000).contains(&now().saturating_sub(time)),
        "Import expired",
    )?;
    insert(db, data)
}
fn insert(db: &Db, data: Archive) -> Res<()> {
    let tx = sql(db.0.unchecked_transaction())?;
    let mut map = HashMap::new();
    for mut p in data.projects {
        let old = std::mem::replace(&mut p.id, id());
        map.insert(old, p.id.clone());
        let base = p
            .name
            .trim_end_matches(" · ↺")
            .chars()
            .take(60)
            .collect::<String>();
        p.name = format!("{base} · ↺");
        sql(db
            .0
            .execute("INSERT INTO projects VALUES(?,?)", params![p.id, seal(&p)?]))?;
    }
    for (mut s, hist) in data.entries {
        s.id = id();
        s.project = map.get(&s.project).ok_or("Invalid project")?.clone();
        sql(db.0.execute(
            "INSERT INTO saves VALUES(?,?,?,?,?,?,?,?,?)",
            params![
                s.id,
                s.project,
                s.slot,
                s.kind,
                s.created,
                s.updated,
                s.restored,
                s.deleted,
                seal(&s.details)?
            ],
        ))?;
        for (idx, i) in s.items.iter().enumerate() {
            sql(db.0.execute(
                "INSERT INTO items VALUES(?,?,?)",
                params![s.id, idx as i64, seal(i)?],
            ))?;
        }
        for mut v in hist.into_iter().rev() {
            v.id = s.id.clone();
            v.project = s.project.clone();
            sql(db.0.execute(
                "INSERT INTO versions(owner,data) VALUES(?,?)",
                params![s.id, seal(&v)?],
            ))?;
        }
        db.index(&s)?;
        db.event(&s.id, "Imported")?;
    }
    integrity(db)?;
    sql(tx.commit())
}
fn backup_list(dir: &Path) -> Res<Vec<String>> {
    if !dir.exists() {
        return Ok(vec![]);
    }
    let mut names = fs::read_dir(dir)
        .map_err(|_| "Backup unavailable")?
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|s| {
            s.strip_prefix("auto-")
                .and_then(|s| s.strip_suffix(".sqlite"))
                .is_some_and(|n| n.len() == 13 && n.bytes().all(|b| b.is_ascii_digit()))
        })
        .collect::<Vec<_>>();
    names.sort_unstable();
    names.reverse();
    Ok(names)
}
pub fn storage(db: &Db) -> Res<Value> {
    let home = home()?;
    let mut migrations = 0;
    let mut scheduled = 0;
    for entry in fs::read_dir(&home)
        .map_err(|_| "Storage unavailable")?
        .flatten()
    {
        let name = entry.file_name();
        let n = name.to_string_lossy();
        if n.starts_with("checkpoint.before-v")
            && n.ends_with(".sqlite")
            && entry.file_type().is_ok_and(|v| v.is_file())
        {
            migrations += entry.metadata().map(|m| m.len()).unwrap_or_default();
        }
    }
    for name in list()? {
        scheduled += home
            .join("backups")
            .join(name)
            .symlink_metadata()
            .ok()
            .filter(|m| m.is_file())
            .map_or(0, |m| m.len());
    }
    let mut st=sql(db.0.prepare("SELECT CASE WHEN deleted>0 THEN 'trash' ELSE kind END,count(*),sum(length(details)+coalesce((SELECT sum(length(data)) FROM items WHERE owner=saves.id),0)) FROM saves GROUP BY 1"))?;
    let rows = sql(sql(st.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, i64>(2)?,
        ))
    }))?
    .collect::<rusqlite::Result<Vec<_>>>())?;
    let history = sql(db.0.query_row(
        "SELECT count(*),coalesce(sum(length(data)),0) FROM versions",
        [],
        |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)),
    ))?;
    let database = home
        .join("checkpoint.sqlite")
        .metadata()
        .map_err(|_| "Storage unavailable")?
        .len();
    Ok(
        json!({"database":database,"migrations":migrations,"scheduled":scheduled,"rows":rows,"history":history,"timer":crate::scheduler::backup_state(db)?}),
    )
}
pub fn list() -> Res<Vec<String>> {
    backup_list(&home()?.join("backups"))
}
struct Partial(std::path::PathBuf);
impl Drop for Partial {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}
fn directory() -> Res<std::path::PathBuf> {
    let dir = home()?.join("backups");
    fs::create_dir_all(&dir).map_err(|_| "Backup unavailable")?;
    check(
        dir.symlink_metadata().is_ok_and(|m| m.is_dir()),
        "Unsafe directory",
    )?;
    Ok(dir)
}
pub fn cleanup(db: &Db) -> Res<()> {
    let dir = directory()?;
    for e in fs::read_dir(&dir)
        .map_err(|_| "Backup unavailable")?
        .flatten()
    {
        let path = e.path();
        if path.extension().is_some_and(|s| s == "partial")
            && path
                .file_stem()
                .and_then(|s| s.to_str())
                .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
            && e.file_type().is_ok_and(|t| t.is_file())
            && db.get::<bool>(&format!("temp-{}", path.display()))? == Some(true)
        {
            let _ = fs::remove_file(path);
        }
    }
    clear_missing_markers(db, &dir)
}
fn clear_missing_markers(db: &Db, dir: &Path) -> Res<()> {
    let tx = db.writer()?;
    let keys = {
        let mut st =
            sql(tx.prepare("SELECT id FROM vault WHERE id GLOB 'owned-*' OR id GLOB 'temp-*'"))?;
        let rows = sql(st.query_map([], |r| r.get::<_, String>(0)))?;
        sql(rows.collect::<rusqlite::Result<Vec<_>>>())?
    };
    for key in keys {
        let Some(raw) = ["owned-hash-", "owned-", "temp-"]
            .iter()
            .find_map(|head| key.strip_prefix(head))
        else {
            continue;
        };
        let path = Path::new(raw);
        if path.parent() != Some(dir) {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let known = if key.starts_with("temp-") {
            name.strip_suffix(".partial")
                .is_some_and(|s| uuid::Uuid::parse_str(s).is_ok())
        } else {
            name.strip_prefix("auto-")
                .and_then(|s| s.strip_suffix(".sqlite"))
                .is_some_and(|n| n.len() == 13 && n.bytes().all(|b| b.is_ascii_digit()))
        };
        if known
            && path
                .symlink_metadata()
                .is_err_and(|e| e.kind() == std::io::ErrorKind::NotFound)
        {
            sql(tx.execute("DELETE FROM vault WHERE id=?", [key]))?;
        }
    }
    sql(tx.commit())
}
fn file_digest(path: &Path) -> Res<Vec<u8>> {
    use sha2::{Digest, Sha256};
    let mut f = fs::File::open(path).map_err(|_| "Backup unavailable")?;
    let mut h = Sha256::new();
    std::io::copy(&mut f, &mut h).map_err(|_| "Backup unavailable")?;
    Ok(h.finalize().to_vec())
}
pub fn owned(db: &Db, keep: usize, delete: bool) -> Res<Value> {
    tracked(db, &directory()?, keep, delete)
}
fn tracked(db: &Db, dir: &Path, keep: usize, delete: bool) -> Res<Value> {
    let mut bytes = 0;
    let mut count = 0;
    for name in backup_list(dir)? {
        let file = dir.join(name);
        let key = format!("owned-{}", file.display());
        if db.get::<bool>(&key)? == Some(true) {
            let meta = file.symlink_metadata().map_err(|_| "Backup unavailable")?;
            check(meta.is_file(), "Backup unavailable")?;
            let stamp = format!("owned-hash-{}", file.display());
            if let Some(digest) = db.get::<Vec<u8>>(&stamp)? {
                if file_digest(&file)? != digest {
                    continue;
                }
            } else if delete && local(&file).is_err() {
                continue;
            }
            bytes += meta.len();
            count += 1;
            if delete && count > keep {
                fs::remove_file(&file).map_err(|_| "Backup retention failed")?;
                sql(db
                    .0
                    .execute("DELETE FROM vault WHERE id IN (?,?)", [key, stamp]))?;
            }
        }
    }
    Ok(json!({"count":count,"bytes":bytes}))
}
pub fn snapshot(db: &Db, scheduled: bool) -> Res<()> {
    let dir = directory()?;
    let temp = Partial(dir.join(format!("{}.partial", id())));
    let key = format!("temp-{}", temp.0.display());
    db.put(&key, &true)?;
    let result = (|| {
        sql(db
            .0
            .backup("main", &temp.0, None::<fn(rusqlite::backup::Progress)>))?;
        let copy = Db(sql(Connection::open_with_flags(
            &temp.0,
            OpenFlags::SQLITE_OPEN_READ_ONLY,
        ))?);
        integrity(&copy)?;
        for id in copy.ids()? {
            copy.save(&id)?;
            copy.versions(&id)?;
        }
        drop(copy);
        if scheduled {
            let path = dir.join(format!("auto-{}.sqlite", now()));
            let digest = file_digest(&temp.0)?;
            fs::hard_link(&temp.0, &path).map_err(|_| "Backup unavailable")?;
            // A crash before commit can leave an untracked copy, never a
            // marker authorizing deletion of a different file.
            let tx = db.writer()?;
            db.put(&format!("owned-hash-{}", path.display()), &digest)?;
            db.put(&format!("owned-{}", path.display()), &true)?;
            sql(tx.commit())?;
            owned(db, db.prefs()?.backup_keep.clamp(1, 50), true)?;
            Ok(())
        } else {
            crate::commands::export_stream(
                fs::File::open(&temp.0).map_err(|_| "Backup failed")?,
                "sqlite",
            )
        }
    })();
    let path = temp.0.clone();
    drop(temp);
    if !path.exists() {
        sql(db.0.execute("DELETE FROM vault WHERE id=?", [key]))?;
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn retire_only_missing_owned_markers() -> Res<()> {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(Path::new(":memory:"))?;
        let path = dir.path().join("auto-1700000000000.sqlite");
        let marker = format!("owned-hash-{}", path.display());
        db.put(&marker, &true)?;
        db.put("owned-unrelated", &true)?;
        clear_missing_markers(&db, dir.path())?;
        assert_eq!(db.get::<bool>(&marker)?, None);
        assert_eq!(db.get::<bool>("owned-unrelated")?, Some(true));
        Ok(())
    }
    #[test]
    fn rotation_leaves_external_files() -> Res<()> {
        let db = Db::open(Path::new(":memory:"))?;
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        let own = dir.join("auto-1234567890001.sqlite");
        let user = dir.join("auto-1234567890002.sqlite");
        let replaced = dir.join("auto-1234567890003.sqlite");
        for p in [&own, &replaced] {
            fs::write(p, b"owned").unwrap();
            db.put(&format!("owned-{}", p.display()), &true)?;
            db.put(&format!("owned-hash-{}", p.display()), &file_digest(p)?)?;
        }
        fs::write(&user, b"not tracked").unwrap();
        fs::write(&replaced, b"user copy").unwrap();
        assert_eq!(tracked(&db, dir, 0, false)?["count"], 1);
        assert!(own.exists());
        tracked(&db, dir, 0, true)?;
        assert!(!own.exists());
        assert!(user.exists() && replaced.exists());
        Ok(())
    }
    #[test]
    fn temp_guard_cleans_on_early_exit() {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("fixture.partial");
        fs::write(&file, b"fixture").unwrap();
        let other = tmp.path().join("external.partial");
        fs::write(&other, b"owned by user").unwrap();
        drop(Partial(file.clone()));
        assert!(!file.exists());
        assert!(other.exists());
    }
    #[test]
    fn additive_recovery() -> Res<()> {
        let db = Db::open(Path::new(":memory:"))?;
        let s = Save {
            project: db.projects()?[0].id.clone(),
            kind: "manual".into(),
            details: Details {
                name: "Fixture".into(),
                protected: true,
                ..Default::default()
            },
            items: vec![Item {
                kind: "app".into(),
                name: "brave.exe".into(),
                key: "exe-fixture".into(),
                ..Default::default()
            }],
            ..Default::default()
        };
        let original = db.write(s, "Created")?;
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("fixture.sqlite");
        sql(db
            .0
            .backup("main", &file, None::<fn(rusqlite::backup::Progress)>))?;
        insert(&db, local(&file)?)?;
        assert_eq!(db.projects()?.len(), 2);
        assert!(db.save(&original)?.details.protected);
        assert!(db.save(&db.ids()?[1])?.details.protected);
        assert!(db.save(&db.ids()?[1])?.items[0].key.is_empty());
        let encrypted = export(&db, "اختبار-é-本-12345")?;
        let roundtrip: Archive =
            serde_json::from_slice(&portable(encrypted.clone(), "اختبار-é-本-12345", false)?)
                .unwrap();
        let portable_data = validate(roundtrip, true)?;
        assert!(portable_data.entries[0].0.items[0].key.is_empty());
        let mut invalid = encrypted;
        invalid[45] ^= 1;
        assert!(portable(invalid, "اختبار-é-本-12345", false).is_err());
        let mut bad = collect(&db)?;
        bad.entries[0].0.kind = "bad".into();
        assert!(validate(bad, true).is_err());
        Ok(())
    }
}
