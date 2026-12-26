use super::{db::Db, model::*, platform, security};
#[test]
fn slots_versions_and_recovery() -> Res<()> {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("test.sqlite");
    let db = Db::open(&file)?;
    let mut p = db.projects()?.remove(0);
    assert_eq!(p.slots, 10);
    let mut s = Save {
        project: p.id.clone(),
        kind: "manual".into(),
        details: Details {
            name: "مرحبا".into(),
            ..Default::default()
        },
        ..Default::default()
    };
    for i in 1..=11 {
        s.slot = 0;
        let k = db.write(s.clone(), "Created")?;
        assert_eq!(db.save(&k)?.slot, i);
    }
    p = db.find(&p.id)?;
    assert_eq!(p.slots, 11);
    let mut v = db.library()?.saves[0].clone();
    v.details.name = "Résumé".into();
    v.details.protected = true;
    db.write(v.clone(), "Edit")?;
    let k = &v.id;
    assert!(db.write(db.save(k)?, "Overwrite").is_err());
    assert!(db.status(k, "Trash").is_err());
    assert_eq!(db.versions(k)?[0].details.name, "مرحبا");
    db.write(db.save(k)?, "Unlock")?;
    db.status(k, "Trash")?;
    db.status(k, "Recover")?;
    p.auto = 5;
    db.project(p)?;
    db.put(
        "prefs",
        &Prefs {
            retention: 2,
            approved: true,
            ..Default::default()
        },
    )?;
    for kind in ["auto", "quick"] {
        s.kind = kind.into();
        for _ in 0..4 {
            db.write(s.clone(), "Created")?;
        }
    }
    drop(db);
    let db = Db::open(&file)?;
    let l = db.library()?;
    assert_eq!(l.prefs.retention, 2);
    assert_eq!(l.saves.len(), 14);
    assert_eq!(db.save(k)?.details.name, "Résumé");
    let second = db.project(Project {
        name: "B".into(),
        ..Default::default()
    })?;
    s.project = second;
    s.slot = 1;
    s.kind = "manual".into();
    db.write(s.clone(), "Created")?;
    assert!(db.write(s, "Created").is_err());
    assert_eq!(db.library()?.saves.len(), 15);
    let new_project = db.duplicate_project(&db.projects()?[0].id)?;
    assert_eq!(
        db.library()?
            .saves
            .iter()
            .filter(|x| x.project == new_project)
            .count(),
        11
    );
    Ok(())
}

#[test]
fn interrupted_replacement_rolls_back() -> Res<()> {
    let db = Db::open(std::path::Path::new(":memory:"))?;
    let s = Save {
        project: db.projects()?[0].id.clone(),
        kind: "manual".into(),
        details: Details {
            name: "first".into(),
            ..Default::default()
        },
        ..Default::default()
    };
    let k = db.write(s, "Created")?;
    let mut update = db.save(&k)?;
    update.details.name = "replacement".into();
    update.items.push(Item {
        kind: "folder".into(),
        name: "fixture".into(),
        ..Default::default()
    });
    db.0.execute_batch("CREATE TRIGGER interrupt BEFORE INSERT ON items BEGIN SELECT RAISE(ABORT,'interrupted'); END;").unwrap();
    assert!(db.write(update, "Overwrite").is_err());
    assert_eq!(db.save(&k)?.details.name, "first");
    assert!(db.versions(&k)?.is_empty());
    Ok(())
}
#[test]
fn protected_storage_and_import() -> Res<()> {
    let s = Save {
        details: Details {
            name: "sensitive notes".into(),
            ..Default::default()
        },
        items: vec![Item {
            kind: "app".into(),
            key: "exe-untrusted".into(),
            path: "x.exe".into(),
            ..Default::default()
        }],
        ..Default::default()
    };
    let mut bytes = security::seal(&s)?;
    assert!(!String::from_utf8_lossy(&bytes).contains("sensitive"));
    assert_eq!(security::read::<Save>(&bytes)?.details, s.details);
    bytes.truncate(10);
    assert!(security::read::<Save>(&bytes).is_err());
    let pass = "test only passphrase";
    let mut data = security::portable(serde_json::to_vec(&s).unwrap(), pass, true)?;
    let loaded = security::import(data.clone(), pass)?;
    assert!(loaded.items[0].key.is_empty() && loaded.items[0].path.is_empty());
    data[45] ^= 1;
    assert!(security::import(data, pass).is_err());
    Ok(())
}
#[test]
fn privacy() {
    for input in [
        "file:///C:/test",
        "javascript:alert(1)",
        "https://foo.io/login",
        "https://user:key@foo.com",
    ] {
        assert!(clean_url(input).is_none())
    }
    assert_eq!(
        clean_url("https://example.org/home?a=key#x").unwrap(),
        "https://example.org/home"
    );
    #[cfg(windows)]
    assert!(!platform::allowed("KeePass.exe"));
    #[cfg(windows)]
    assert!(platform::local(r"\\host\share").is_none());
    let prefs = Prefs {
        exclude: vec!["secret".into()],
        ..Default::default()
    };
    assert!(!prefs.allows(
        &Item {
            name: "SECRET".into(),
            ..Default::default()
        },
        &Project::default()
    ));
}
#[test]
fn missing_resource() -> Res<()> {
    let db = Db::open(std::path::Path::new(":memory:"))?;
    assert!(platform::preview(
        &db,
        &Item {
            kind: "app".into(),
            path: "untrusted.exe".into(),
            ..Default::default()
        }
    )
    .is_err());
    assert!(platform::preview(
        &db,
        &Item {
            kind: "document".into(),
            path: r"C:\nonexistent.checkpoint-test".into(),
            ..Default::default()
        }
    )
    .is_err());
    Ok(())
}

#[test]
#[ignore = "synthetic load benchmark"]
fn benchmark_library() -> Res<()> {
    let tmp = tempfile::tempdir().unwrap();
    let db = Db::open(&tmp.path().join("bench.sqlite"))?;
    let tx = db.0.unchecked_transaction().unwrap();
    for n in 0..100 {
        let project = if n == 0 {
            db.projects()?[0].id.clone()
        } else {
            db.project(Project {
                name: format!("P{n}"),
                ..Default::default()
            })?
        };
        for j in 1..=10 {
            let s = Save {
                project: project.clone(),
                slot: j,
                kind: "manual".into(),
                details: Details {
                    name: format!("Session {n}-{j}"),
                    shot: "X".repeat(8192),
                    ..Default::default()
                },
                items: (0..11)
                    .map(|i| Item {
                        kind: "document".into(),
                        name: format!("File {i}"),
                        ..Default::default()
                    })
                    .collect(),
                ..Default::default()
            };
            db.write_in_transaction(s, "Created")?;
        }
    }
    tx.commit().unwrap();
    let start = std::time::Instant::now();
    let legacy = db
        .ids()?
        .into_iter()
        .map(|k| db.raw_save(&k))
        .collect::<Res<Vec<_>>>()?;
    let old = start.elapsed();
    let begin = std::time::Instant::now();
    let first = db.library()?;
    let new = begin.elapsed();
    println!(
        "100 projects 1000 saves 11000 references. Legacy {:?} {} bytes, first page {:?} {} bytes",
        old,
        serde_json::to_vec(&legacy).unwrap().len(),
        new,
        serde_json::to_vec(&first).unwrap().len()
    );
    assert_eq!(first.saves.len(), 40);
    assert_eq!(first.total, 1000);
    let criteria: crate::catalog::Query =
        serde_json::from_value(serde_json::json!({"query":"Session 99-10"})).unwrap();
    let search = std::time::Instant::now();
    let matches = db.query(criteria)?;
    println!(
        "Protected full-library search {:?}, {} matches",
        search.elapsed(),
        matches.len()
    );
    assert_eq!(matches.len(), 1);
    let q: crate::catalog::Query =
        serde_json::from_value(serde_json::json!({"query":"Session 88-10"})).unwrap();
    let warm = std::time::Instant::now();
    assert_eq!(db.query(q)?.len(), 1);
    println!("Warm protected search {:?}", warm.elapsed());
    Ok(())
}

#[test]
fn scope_and_url_modes() {
    let p = Project {
        path: r"/work".into(),
        apps: vec!["brave.exe".into()],
        domains: vec!["example.test".into()],
        ..Default::default()
    };
    for (kind, path, owns) in [
        ("folder", r"/work/notes", true),
        ("folder", r"/work2", false),
        ("folder", r"/work/../private", false),
        ("tab", "https://docs.example.test/", true),
        ("tab", "https://evil-example.test/", false),
    ] {
        let i = Item {
            kind: kind.into(),
            path: path.into(),
            ..Default::default()
        };
        assert_eq!(p.includes(&i, "project"), owns);
        assert!(!p.includes(&i, "custom"));
    }
    let sample = "https://example.test/?page=5&ref=manual#intro";
    assert_eq!(
        sanitize_url(sample, "strict").unwrap(),
        "https://example.test/"
    );
    assert_eq!(
        sanitize_url(sample, "balanced").unwrap(),
        "https://example.test/?page=5"
    );
    assert_eq!(sanitize_url(sample, "full").unwrap(), sample);
    assert!(sanitize_url("https://example.test/?token=private", "full").is_none());
}
#[test]
fn schema_and_integrity() -> Res<()> {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("v1.sqlite");
    let c = rusqlite::Connection::open(&file).unwrap();
    c.execute_batch(include_str!("../migrations/001.sql"))
        .unwrap();
    drop(c);
    let db = Db::open(&file)?;
    let key = db.write(
        Save {
            project: db.projects()?[0].id.clone(),
            kind: "manual".into(),
            details: Details {
                name: "upgrade".into(),
                ..Default::default()
            },
            items: vec![Item {
                kind: "folder".into(),
                ..Default::default()
            }],
            ..Default::default()
        },
        "Created",
    )?;
    db.0.execute("DELETE FROM items WHERE owner=?", [&key])
        .unwrap();
    assert!(db.save(&key).is_err());
    Ok(())
}
#[test]
fn concurrent_project_jobs() -> Res<()> {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("jobs.sqlite");
    let db = Db::open(&file)?;
    let mut a = db.projects()?[0].clone();
    a.auto = 5;
    db.project(a.clone())?;
    let mut b = a.clone();
    b.id.clear();
    b.name = "Second".into();
    b.id = db.project(b.clone())?;
    db.put(
        "prefs",
        &Prefs {
            approved: true,
            ..Default::default()
        },
    )?;
    let mut work = vec![];
    for (p, kind) in [
        (a.clone(), "quick"),
        (a.clone(), "auto"),
        (b, "manual"),
        (a, "auto"),
    ] {
        let path = file.clone();
        work.push(std::thread::spawn(move || {
            Db::open(&path)?.write(
                Save {
                    project: p.id,
                    kind: kind.into(),
                    details: Details {
                        name: kind.into(),
                        ..Default::default()
                    },
                    ..Default::default()
                },
                "Created",
            )
        }));
    }
    for job in work {
        job.join().unwrap()?;
    }
    assert_eq!(db.ids()?.len(), 3);
    Ok(())
}
#[test]
fn urls_v3() {
    #[derive(serde::Deserialize)]
    struct Fixture {
        id: String,
        input: String,
        mode: String,
        exclusions: Vec<String>,
        accepted: bool,
        normalized: Option<String>,
        rejection: Option<String>,
    }
    let rows: Vec<Fixture> = serde_json::from_str(include_str!("../../tests/urls.json")).unwrap();
    for row in rows {
        let res = review_url(&row.input, &row.mode, &row.exclusions);
        assert_eq!(res.is_ok(), row.accepted, "{}", row.id);
        assert_eq!(res.as_ref().ok(), row.normalized.as_ref(), "{}", row.id);
        assert_eq!(res.err(), row.rejection.as_deref(), "{}", row.id);
    }
}
#[test]
fn scope_v3() -> Res<()> {
    let db = Db::open(std::path::Path::new(":memory:"))?;
    let mut p = db.projects()?.remove(0);
    assert_eq!(p.scope, "project");
    assert!(!p.reusable());
    let s = Save {
        project: p.id.clone(),
        kind: "manual".into(),
        ..Default::default()
    };
    assert!(crate::commands::check_capture(&db, &s).is_err());
    p.scope = "custom".into();
    p.refs.push("app-key".into());
    assert!(p.reusable());
    let i = Item {
        kind: "app".into(),
        key: "app-key".into(),
        ..Default::default()
    };
    assert!(p.includes(&i, "custom"));
    Ok(())
}

#[test]
fn migration_v2_backup_and_private_default() -> Res<()> {
    let tmp = tempfile::tempdir().unwrap();
    let file = tmp.path().join("db.sqlite");
    let c = rusqlite::Connection::open(&file).unwrap();
    c.execute_batch(include_str!("../migrations/001.sql"))
        .unwrap();
    c.execute_batch(include_str!("../migrations/002.sql"))
        .unwrap();
    let p = Project {
        id: "legacy".into(),
        name: "private".into(),
        slots: 10,
        auto: 5,
        ..Default::default()
    };
    let mut old = serde_json::to_value(&p).unwrap();
    old.as_object_mut().unwrap().remove("refs");
    c.execute(
        "INSERT INTO projects VALUES('legacy',?)",
        [security::seal(&old)?],
    )
    .unwrap();
    drop(c);
    let db = Db::open(&file)?;
    let changed = db.find("legacy")?;
    assert_eq!(changed.scope, "project");
    assert!(!changed.reusable());
    assert_eq!(changed.auto, 5);
    let backup = std::fs::read_dir(tmp.path())
        .unwrap()
        .flatten()
        .find(|e| e.file_name().to_string_lossy().contains("before-v3"))
        .unwrap();
    let old = Db(rusqlite::Connection::open(backup.path()).unwrap());
    assert!(old.find("legacy")?.scope.is_empty());
    Ok(())
}
#[test]
fn size_boundary() {
    for max in [security::SINGLE, security::ARCHIVE] {
        assert!(security::fits(max - security::OVERHEAD, max));
        assert!(!security::fits(max - security::OVERHEAD + 1, max));
        assert!(!security::fits(usize::MAX, max));
    }
}

#[test]
fn foreign_marker_fails_before_migration() {
    let tmp = tempfile::tempdir().unwrap();
    let p = tmp.path().join("foreign.sqlite");
    let c = rusqlite::Connection::open(&p).unwrap();
    c.execute_batch("PRAGMA user_version=2;PRAGMA application_id=123;")
        .unwrap();
    drop(c);
    assert!(Db::open(&p).is_err());
    assert_eq!(std::fs::read_dir(tmp.path()).unwrap().count(), 1);
}

#[test]
fn serialized_migration_and_fresh_start() -> Res<()> {
    for version in 0..=3 {
        let tmp = tempfile::tempdir().unwrap();
        let file = tmp.path().join("test.sqlite");
        let c = rusqlite::Connection::open(&file).unwrap();
        for migration in [
            include_str!("../migrations/001.sql"),
            include_str!("../migrations/002.sql"),
            include_str!("../migrations/003.sql"),
        ]
        .iter()
        .take(version)
        {
            c.execute_batch(migration).unwrap();
        }
        drop(c);
        let gate = std::sync::Barrier::new(6);
        std::thread::scope(|scope| {
            for _ in 0..6 {
                scope.spawn(|| {
                    gate.wait();
                    let db = Db::open(&file).unwrap();
                    assert_eq!(db.projects().unwrap().len(), 1);
                    assert_eq!(
                        db.0.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0))
                            .unwrap(),
                        4
                    );
                });
            }
        });
        assert_eq!(
            std::fs::read_dir(tmp.path())
                .unwrap()
                .filter_map(Result::ok)
                .filter(|e| e.file_name().to_string_lossy().contains("before-v"))
                .count(),
            usize::from(version > 0)
        );
    }
    Ok(())
}
#[test]
fn incompatible_migrations_remain_untouched() {
    for version in [2, 5] {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("db.sqlite");
        let c = rusqlite::Connection::open(&file).unwrap();
        c.execute_batch("CREATE TABLE projects(id TEXT PRIMARY KEY,data BLOB);INSERT INTO projects VALUES('broken',X'0000');").unwrap();
        c.pragma_update(None, "user_version", version).unwrap();
        assert!(Db::open(&file).is_err());
        assert_eq!(
            c.query_row("PRAGMA user_version", [], |r| r.get::<_, i32>(0))
                .unwrap(),
            version
        );
        assert!(!c.table_exists(None, "search_data").unwrap());
        assert_eq!(
            c.query_row("SELECT count(*) FROM projects", [], |r| r.get::<_, i32>(0))
                .unwrap(),
            1
        );
    }
}
#[test]
fn home_pins_tags_and_atomic_trash() -> Res<()> {
    let db = Db::open(std::path::Path::new(":memory:"))?;
    let project = db.projects()?[0].id.clone();
    let mut keys = vec![];
    for n in 0..16 {
        let id = db.write(
            Save {
                kind: "manual".into(),
                project: project.clone(),
                details: Details {
                    name: format!("Test {n}"),
                    tags: if n == 0 {
                        " UI ، Code ".into()
                    } else {
                        "build,guide,liquid".into()
                    },
                    pinned: n == 0,
                    ..Default::default()
                },
                ..Default::default()
            },
            "Created",
        )?;
        keys.push(id);
    }
    let query = |v| db.query(serde_json::from_value(v).unwrap());
    let home = query(serde_json::json!({"page":"Home"}))?;
    assert_eq!(home.len(), 12);
    assert_eq!(home[0].0, keys[0]);
    assert_eq!(query(serde_json::json!({"tag":"ui,code"}))?.len(), 1);
    assert_eq!(query(serde_json::json!({"tag":"ui"}))?.len(), 1);
    let mut s = db.save(&keys[1])?;
    let at = s.details.captured;
    s.details.favorite = true;
    db.write(s, "Edit")?;
    assert!(db.versions(&keys[1])?.is_empty());
    assert_eq!(db.save(&keys[1])?.details.captured, at);
    assert_eq!(query(serde_json::json!({"page":"Home"}))?[1].0, keys[15]);
    let pick = |n: usize| -> Res<_> {
        let s = db.save(&keys[n])?;
        Ok((s.id, s.updated, s.deleted))
    };
    let pair = [pick(1)?, pick(2)?];
    assert!(db.bulk("Purge", &pair).is_err());
    db.bulk("Trash", &pair)?;
    assert!(db.bulk("Purge", &pair).is_err());
    let deleted = [pick(1)?, pick(2)?];
    db.bulk("Recover", &deleted[1..])?;
    assert!(db.bulk("Purge", &deleted).is_err());
    assert!(db.save(&keys[1])?.deleted > 0);
    db.bulk("Purge", &deleted[..1])?;
    assert!(db.save(&keys[1]).is_err());
    super::backup::integrity(&db)
}
#[test]
#[ignore = "isolated journal and library scale measurements"]
fn measure_scale() -> Res<()> {
    use std::time::Instant;
    let tmp = tempfile::tempdir().unwrap();
    for mode in ["delete", "wal"] {
        let path = tmp.path().join(format!("{mode}.sqlite"));
        let db = Db::open(&path)?;
        let active: String =
            db.0.query_row(&format!("PRAGMA journal_mode={mode}"), [], |r| r.get(0))
                .unwrap();
        let start = Instant::now();
        for n in 0..100 {
            db.put("fixture", &n)?;
        }
        let writes = start.elapsed();
        let dest = tmp.path().join(format!("copy-{mode}.sqlite"));
        let start = Instant::now();
        db.0.backup("main", &dest, None::<fn(rusqlite::backup::Progress)>)
            .unwrap();
        let backup = start.elapsed();
        let copy = Db::open(&dest)?;
        crate::backup::integrity(&copy)?;
        assert_eq!(copy.get::<i64>("fixture")?, Some(99));
        println!("mode={active} commits100={writes:?} backup={backup:?}");
    }
    let db = Db::open(&tmp.path().join("scale.sqlite"))?;
    let mut total = 0;
    for goal in [10, 100, 1000, 5000, 10000] {
        let start = Instant::now();
        let tx = db.writer()?;
        while total < goal {
            let project = db.project(Project {
                name: format!("Scope {total}"),
                ..Default::default()
            })?;
            for slot in 1..=10 {
                let s = Save {
                    kind: "manual".into(),
                    slot,
                    project: project.clone(),
                    details: Details {
                        name: format!("Task {total}"),
                        tags: if slot == 9 { "ui" } else { "build" }.into(),
                        ..Default::default()
                    },
                    items: vec![Item {
                        kind: "folder".into(),
                        name: "Example".into(),
                        ..Default::default()
                    }],
                    ..Default::default()
                };
                db.write_in_transaction(s, "Created")?;
                total += 1;
            }
        }
        tx.commit().unwrap();
        println!("count={goal} fill={:?}", start.elapsed());
        for input in [
            serde_json::json!({"page":"Home"}),
            serde_json::json!({"query":"Task 9"}),
            serde_json::json!({"tag":"ui"}),
        ] {
            let criteria = serde_json::from_value(input.clone()).unwrap();
            let start = Instant::now();
            let ids = db.query(criteria)?;
            let search = start.elapsed();
            let load = Instant::now();
            db.selected(ids.iter().take(40).map(|(key, _)| key.clone()).collect())?;
            println!(
                "count={goal} {input} hits={} query={search:?} page={:?}",
                ids.len(),
                load.elapsed()
            );
            if input.get("tag").is_some() {
                assert_eq!(ids.len(), goal / 10);
            }
        }
    }
    Ok(())
}
#[test]
fn valid_shortcut_configuration() -> Res<()> {
    let mut p = Prefs::default();
    crate::check_shortcuts(&p)?;
    p.assistant_key = p.shortcuts[2].clone();
    assert!(crate::check_shortcuts(&p).is_err());
    Ok(())
}
