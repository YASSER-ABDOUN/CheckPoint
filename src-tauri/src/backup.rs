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
const LIMIT: u64 = 128 * 1024 * 1024;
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
                    && v.updated >= 0
                    && v.updated < i64::MAX
                    && v.deleted >= 0,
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
    let clean = validate(collect(db)?, true)?;
    let data = serde_json::to_vec(&clean).map_err(|_| "Invalid archive")?;
    check(data.len() <= LIMIT as usize - 55, "File too large")?;
    portable(data, pass, true)
}
fn local(path: &Path) -> Res<Archive> {
    let c = sql(Connection::open_with_flags(
        path,
        OpenFlags::SQLITE_OPEN_READ_ONLY,
    ))?;
    sql(c.execute_batch("PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;"))?;
    let version: i32 = sql(c.query_row("PRAGMA user_version", [], |r| r.get(0)))?;
    check((1..=2).contains(&version), "Unknown backup schema")?;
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
    check(key == token && now() - time < 600000, "Import expired")?;
    insert(db, data)
}
fn insert(db: &Db, data: Archive) -> Res<()> {
    let tx = sql(db.0.unchecked_transaction())?;
    let mut map = HashMap::new();
    for mut p in data.projects {
        let old = std::mem::replace(&mut p.id, id());
        map.insert(old, p.id.clone());
        p.name = format!("{} · ↺", p.name.chars().take(60).collect::<String>());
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
pub fn list() -> Res<Vec<String>> {
    backup_list(&home()?.join("backups"))
}
pub fn snapshot(db: &Db, scheduled: bool) -> Res<()> {
    let dir = home()?.join("backups");
    fs::create_dir_all(&dir).map_err(|_| "Backup unavailable")?;
    let temp = dir.join(format!("{}.partial", id()));
    sql(db
        .0
        .backup("main", &temp, None::<fn(rusqlite::backup::Progress)>))?;
    local(&temp)?;
    if scheduled {
        let path = dir.join(format!("auto-{}.sqlite", now()));
        fs::hard_link(&temp, &path).map_err(|_| "Backup unavailable")?;
        let keep = db.prefs()?.backup_keep.clamp(1, 50);
        for name in backup_list(&dir)?.into_iter().skip(keep) {
            let file = dir.join(name);
            if db.get::<bool>(&format!("owned-{}", file.display()))? == Some(true) {
                fs::remove_file(file).map_err(|_| "Backup retention failed")?;
            }
        }
        db.put(&format!("owned-{}", path.display()), &true)?;
    } else {
        let result =
            crate::commands::export_file(&fs::read(&temp).map_err(|_| "Backup failed")?, "sqlite");
        let _ = fs::remove_file(temp);
        return result;
    }
    let _ = fs::remove_file(temp);
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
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
        assert!(db.save(&db.ids()?[1])?.items[0].key.is_empty());
        let encrypted = export(&db, "test-passphrase")?;
        let roundtrip: Archive =
            serde_json::from_slice(&portable(encrypted.clone(), "test-passphrase", false)?)
                .unwrap();
        let portable_data = validate(roundtrip, true)?;
        assert!(portable_data.entries[0].0.items[0].key.is_empty());
        let mut invalid = encrypted;
        invalid[45] ^= 1;
        assert!(portable(invalid, "test-passphrase", false).is_err());
        let mut bad = collect(&db)?;
        bad.entries[0].0.kind = "bad".into();
        assert!(validate(bad, true).is_err());
        Ok(())
    }
}
