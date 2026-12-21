use super::*;
use std::time::{Duration, Instant};

// Only this opt-in test starts external programs. Never use a normal editor or
// browser profile, and never post messages to windows outside the fixture PIDs.
#[test]
#[ignore = "requires an interactive Windows desktop, isolated Chrome and Code profiles"]
fn two_workspaces() -> Res<()> {
    let base = tempfile::tempdir().map_err(|_| "Temporary directory unavailable")?;
    let root = base.path();
    let code = std::env::var_os("CHECKPOINT_FIXTURE_CODE").ok_or("Set CHECKPOINT_FIXTURE_CODE")?;
    let browser =
        std::env::var_os("CHECKPOINT_FIXTURE_CHROME").ok_or("Set CHECKPOINT_FIXTURE_CHROME")?;
    let db_file = root.join("fixture.sqlite");
    let db = Db::open(&db_file)?;
    let project = db.projects()?.remove(0);
    let mut prefs = Prefs {
        position: false,
        reuse: false,
        ..Default::default()
    };
    db.put("prefs", &prefs)?;
    let dirs = [root.join("Project"), root.join("References")];
    for d in &dirs {
        std::fs::create_dir(d).map_err(|_| "Fixture creation failed")?;
        let folder = Item {
            kind: "folder".into(),
            path: d.to_string_lossy().into(),
            ..Default::default()
        };
        restore(&db, &folder, 0)?;
    }
    let mut launch = Command::new(&code);
    if Path::new(&code)
        .file_name()
        .is_some_and(|name| name.eq_ignore_ascii_case("notepad.exe"))
    {
        let note = dirs[0].join("fixture.txt");
        std::fs::write(&note, "Checkpoint test fixture")
            .map_err(|_| "Cannot write test document")?;
        launch.arg(note);
    } else {
        launch
            .env_remove("ELECTRON_RUN_AS_NODE")
            .arg("--user-data-dir")
            .arg(root.join("editor"))
            .arg("--extensions-dir")
            .arg(root.join("plugins"))
            .args([
                "--disable-extensions",
                "--disable-telemetry",
                "--new-window",
            ])
            .arg(&dirs[0]);
    }
    let editor = launch.spawn().map_err(|_| "Cannot start fixture editor")?;
    FIXTURE_PROCESSES.with(|ids| ids.borrow_mut().push(editor.id()));
    struct Fixtures;
    impl Drop for Fixtures {
        fn drop(&mut self) {
            for w in windows() {
                unsafe {
                    PostMessageW(w.h, WM_CLOSE, 0, 0);
                }
            }
            let start = Instant::now();
            while !windows().is_empty() && start.elapsed() < Duration::from_secs(10) {
                std::thread::sleep(Duration::from_millis(200));
            }
            std::thread::sleep(Duration::from_secs(2));
        }
    }
    let _fixtures = Fixtures;
    let chrome = Command::new(browser)
        .arg(format!(
            "--user-data-dir={}",
            root.join("browser").display()
        ))
        .args([
            "--disable-background-networking",
            "--disable-sync",
            "--no-first-run",
            "--no-default-browser-check",
            "--new-window",
            "about:blank",
            "about:blank",
            "about:blank",
        ])
        .spawn()
        .map_err(|_| "Cannot start Chrome")?;
    FIXTURE_PROCESSES.with(|ids| ids.borrow_mut().push(chrome.id()));
    FIXTURE_FOLDER.with(|dir| *dir.borrow_mut() = root.to_owned());
    let start = Instant::now();
    while windows().len() < 2 && start.elapsed() < Duration::from_secs(90) {
        std::thread::sleep(Duration::from_secs(1));
    }
    prefs.reuse = true;
    db.put("prefs", &prefs)?;
    let items = scan(&db, &project, &prefs)?;
    let apps = items.iter().filter(|i| i.kind == "app").count();
    let folders = items.iter().filter(|i| i.kind == "folder").count();
    println!("Fixture apps {apps}, folders {folders}");
    check(apps >= 2 && folders >= 2, "Fixture windows unavailable")?;
    let mut save = Save {
        kind: "manual".into(),
        items,
        project: project.id,
        details: Details {
            name: "First".into(),
            ..Default::default()
        },
        ..Default::default()
    };
    let first = db.write(save.clone(), "Created")?;
    save.details.name = "Second".into();
    save.items.truncate(1);
    let second = db.write(save, "Created")?;
    let before = serde_json::to_vec(&db.save(&second)?).unwrap();
    drop(db);
    let db = Db::open(&db_file)?;
    assert_eq!(db.library()?.saves.len(), 2);
    for item in db.save(&first)?.items {
        if item.kind == "app" {
            check(
                windows().iter().any(|w| w.path == item.path),
                "Fixture was closed",
            )?;
        }
        let message = restore(&db, &item, 0)?;
        check(
            matches!(message.as_str(), "Reused window" | "Already open"),
            "Unexpected duplicate",
        )?;
    }
    db.status(&first, "Restored")?;
    assert_eq!(before, serde_json::to_vec(&db.save(&second)?).unwrap());
    Ok(())
}
