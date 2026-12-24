use crate::{db::Db, model::*};
use serde::{Deserialize, Serialize};
use std::{
    io::{Read, Write},
    path::PathBuf,
};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};
pub fn home() -> Res<PathBuf> {
    let p = PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Local storage unavailable")?)
        .join("app.checkpoint.local");
    std::fs::create_dir_all(&p).map_err(|_| "Cannot create storage directory")?;
    Ok(p)
}
pub fn db() -> Res<Db> {
    Db::open(&home()?.join("checkpoint.sqlite"))
}
pub fn startup(enable: bool) -> Res<()> {
    let key = RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Run")
        .map_err(|_| "Startup settings unavailable")?
        .0;
    if enable {
        let exe = std::env::current_exe().map_err(|_| "Application unavailable")?;
        key.set_value("Checkpoint", &format!("\"{}\"", exe.display()))
            .map_err(|_| "Startup permission denied")?;
    } else if key.get_value::<String, _>("Checkpoint").is_ok() {
        key.delete_value("Checkpoint")
            .map_err(|_| "Cannot disable startup")?
    }
    Ok(())
}
const BROWSERS: [&str; 3] = ["chrome", "edge", "brave"];
fn host(browser: &str) -> Res<(&'static str, String)> {
    let (branch, name) = match browser {
        "chrome" => (r"Software\Google\Chrome", "app.checkpoint.local"),
        "brave" => (r"Software\Google\Chrome", "app.checkpoint.brave"),
        "edge" => (r"Software\Microsoft\Edge", "app.checkpoint.edge"),
        _ => return Err("Unsupported browser".into()),
    };
    Ok((name, format!(r"{branch}\NativeMessagingHosts\{name}")))
}
pub fn register(db: &Db, browser: &str, ext: &str) -> Res<()> {
    let (name, branch) = host(browser)?;
    check(
        ext.len() == 32 && ext.bytes().all(|b| (b'a'..=b'p').contains(&b)),
        "Enter the unpacked extension ID",
    )?;
    let origin = format!("chrome-extension://{ext}/");
    let manifest = serde_json::json!({"name":name,"description":"Checkpoint","path":std::env::current_exe().map_err(|_|"Host unavailable")?,"type":"stdio","allowed_origins":[origin]});
    let file = home()?.join(format!("{browser}.json"));
    std::fs::write(&file, manifest.to_string())
        .map_err(|_| "Cannot write native host configuration")?;
    RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(branch)
        .and_then(|(k, _)| k.set_value("", &file.to_string_lossy().as_ref()))
        .map_err(|_| "Cannot register extension")?;
    if db.get::<String>(browser)?.as_ref() != Some(&origin) {
        forget(db, browser)?;
    }
    db.put(browser, &origin)
}
#[derive(Serialize, Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
pub struct Message {
    pub browser: String,
    pub profile: String,
    pub op: String,
    pub items: Vec<Item>,
    pub git: String,
    pub time: i64,
}
pub fn exchange(origin: &str) -> Res<()> {
    let db = db()?;
    let code = origin == "--checkpoint-vscode";
    let kind = if code { "code" } else { "tab" };
    let prefs = db.prefs()?;
    check(
        !prefs.privacy && !prefs.skip.iter().any(|s| s == kind),
        "Integration disabled",
    )?;
    let mut stdin = std::io::stdin();
    let mut len = [0; 4];
    stdin.read_exact(&mut len).map_err(|_| "Missing message")?;
    let n = u32::from_le_bytes(len) as usize;
    check(n <= 950000, "Message too large")?;
    let mut data = vec![0; n];
    stdin.read_exact(&mut data).map_err(|_| "Bad message")?;
    let mut m: Message = serde_json::from_slice(&data).map_err(|_| "Bad data")?;
    let box_id = if code {
        "code".into()
    } else {
        check(
            BROWSERS.contains(&m.browser.as_str())
                && db.get::<String>(&m.browser)?.as_deref() == Some(origin)
                && origin.starts_with("chrome-extension://")
                && uuid::Uuid::parse_str(&m.profile).is_ok(),
            "Unregistered origin",
        )?;
        format!("{}-{}", m.browser, m.profile)
    };
    let tx = crate::db::sql(rusqlite::Transaction::new_unchecked(
        &db.0,
        rusqlite::TransactionBehavior::Immediate,
    ))?;
    let fresh = db.prefs()?;
    check(
        !fresh.privacy && !fresh.skip.iter().any(|s| s == kind),
        "Integration disabled",
    )?;
    if !code {
        check(
            db.get::<String>(&m.browser)?.as_deref() == Some(origin),
            "Unregistered origin",
        )?
    }
    let prefs = fresh;
    let mut channels = db.get::<Vec<String>>("channels")?.unwrap_or_default();
    if !channels.contains(&box_id) {
        check(channels.len() < 64, "Too many profiles")?;
        channels.push(box_id.clone());
        db.put("channels", &channels)?
    }
    db.put(&format!("seen-{box_id}"), &now())?;
    let mut reply = Message {
        op: "ok".into(),
        ..Default::default()
    };
    if m.op == "capture" {
        check(
            m.items.len() <= 1000 && valid(&m.git, 32768),
            "Oversized capture",
        )?;
        for item in &mut m.items {
            check(item.kind == kind, "Wrong integration")?;
            item.browser = if code {
                String::new()
            } else {
                m.browser.clone()
            };
            item.profile = if code {
                String::new()
            } else {
                m.profile.clone()
            };
            item.validate()?;
            item.layout = None;
            item.key.clear();
            item.icon.clear();
        }
        m.items.retain(|i| prefs.allows(i, &Project::default()));
        if !code || !prefs.developer || !prefs.exclude.is_empty() {
            m.git.clear()
        }
        m.time = now();
        db.put(&box_id, &m)?;
    } else if m.op == "restore" {
        let k = format!("out-{box_id}");
        if let Some(mut saved) = db.get::<Message>(&k)? {
            if now() - saved.time < 600000 {
                saved.items.retain(|i| prefs.allows(i, &Project::default()));
                reply = saved;
            }
            db.put(&k, &Message::default())?;
        }
    } else if m.op != "ping" {
        return Err("Unknown message".into());
    }
    crate::db::sql(tx.commit())?;
    let bytes = serde_json::to_vec(&reply).map_err(|_| "Cannot reply")?;
    check(bytes.len() < 1000000, "Reply too large")?;
    let mut out = std::io::stdout();
    out.write_all(&(bytes.len() as u32).to_le_bytes())
        .and_then(|_| out.write_all(&bytes))
        .map_err(|_| "Cannot send reply".into())
}

pub fn forget(db: &Db, which: &str) -> Res<()> {
    let mut channels = db.get::<Vec<String>>("channels")?.unwrap_or_default();
    channels.push("tab".into());
    for channel in &channels {
        if which.is_empty() || channel.starts_with(which) {
            db.put(channel, &Message::default())?;
            db.put(&format!("out-{channel}"), &Message::default())?;
            db.put(&format!("seen-{channel}"), &0i64)?;
        }
    }
    channels.retain(|k| k != "tab" && !k.starts_with(which));
    db.put("channels", &channels)
}
pub fn remove(db: &Db, browser: &str) -> Res<()> {
    let (_, key) = host(browser)?;
    let file = home()?.join(format!("{browser}.json"));
    let root = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(k) =
        root.open_subkey_with_flags(&key, winreg::enums::KEY_READ | winreg::enums::KEY_SET_VALUE)
    {
        check(
            k.get_value::<String, _>("")
                .is_ok_and(|x| std::path::Path::new(&x) == file),
            "Registration belongs to another installation",
        )?;
        k.delete_value("")
            .map_err(|_| "Cannot remove registration")?;
    }
    db.put(browser, &"")?;
    forget(db, browser)
}
pub fn connections(db: &Db) -> Res<Vec<serde_json::Value>> {
    let mut result = Vec::new();
    for name in BROWSERS.into_iter().chain(["code"]) {
        let origin = db
            .get::<String>(if name == "code" { "unused" } else { name })?
            .unwrap_or_default();
        let registered = if name == "code" {
            true
        } else {
            let (_, key) = host(name)?;
            let file = home()?.join(format!("{name}.json"));
            !origin.is_empty()
                && RegKey::predef(HKEY_CURRENT_USER)
                    .open_subkey(key)
                    .and_then(|k| k.get_value::<String, _>(""))
                    .is_ok_and(|x| std::path::Path::new(&x) == file)
                && std::fs::read(file)
                    .ok()
                    .and_then(|v| serde_json::from_slice::<serde_json::Value>(&v).ok())
                    .is_some_and(|m| {
                        m["path"] == serde_json::json!(std::env::current_exe().ok())
                            && m["allowed_origins"] == serde_json::json!([origin])
                    })
        };
        let mut seen = 0;
        for c in db
            .get::<Vec<String>>("channels")?
            .unwrap_or_default()
            .iter()
            .filter(|x| x.starts_with(name))
        {
            seen = seen.max(db.get::<i64>(&format!("seen-{c}"))?.unwrap_or_default())
        }
        result.push(serde_json::json!({"name":name,"registered":registered,"seen":seen}));
    }
    Ok(result)
}
pub fn channel(db: &Db, i: &Item) -> Res<String> {
    let key = if i.kind == "code" {
        "code".into()
    } else {
        check(
            !i.browser.is_empty() && !i.profile.is_empty(),
            "Reconnect browser",
        )?;
        check(
            connections(db)?
                .iter()
                .any(|c| c["name"] == i.browser && c["registered"] == true),
            "Reconnect browser",
        )?;
        format!("{}-{}", i.browser, i.profile)
    };
    check(
        db.get::<i64>(&format!("seen-{key}"))?
            .is_some_and(|v| (0..900000).contains(&(now() - v))),
        "Transfer expired",
    )?;
    Ok(key)
}
pub fn queue(db: &Db, items: Vec<Item>) -> Res<()> {
    let mut batches = std::collections::HashMap::<String, Vec<Item>>::new();
    for i in items {
        batches.entry(channel(db, &i)?).or_default().push(i)
    }
    let tx = crate::db::sql(rusqlite::Transaction::new_unchecked(
        &db.0,
        rusqlite::TransactionBehavior::Immediate,
    ))?;
    for (channel, items) in batches {
        let k = format!("out-{channel}");
        check(
            !db.get::<Message>(&k)?
                .is_some_and(|m| !m.items.is_empty() && now() - m.time < 600000),
            "Pending transfer",
        )?;
        let message = Message {
            items,
            op: "restore".into(),
            time: now(),
            ..Default::default()
        };
        check(
            serde_json::to_vec(&message).is_ok_and(|v| v.len() < 990000),
            "Select fewer resources",
        )?;
        db.put(&k, &message)?;
    }
    crate::db::sql(tx.commit())
}
