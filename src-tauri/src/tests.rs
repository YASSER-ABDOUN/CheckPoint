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
    assert!(!platform::allowed("KeePass.exe"));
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
