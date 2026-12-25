use crate::{db::Db, model::*};
use serde::{Deserialize, Serialize};
use std::{
    io::{Read, Write},
    path::PathBuf,
};
#[cfg(windows)]
use winreg::{enums::HKEY_CURRENT_USER, RegKey};
pub fn home() -> Res<PathBuf> {
    #[cfg(target_os = "linux")]
    let p = xdg("XDG_DATA_HOME", ".local/share")?.join("app.checkpoint.local");
    #[cfg(target_os = "macos")]
    let p = user_home()?.join("Library/Application Support/app.checkpoint.local");
    #[cfg(windows)]
    let p = PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Local storage unavailable")?)
        .join("app.checkpoint.local");
    std::fs::create_dir_all(&p).map_err(|_| "Cannot create storage directory")?;
    Ok(p)
}
pub fn db() -> Res<Db> {
    Db::open(&home()?.join("checkpoint.sqlite"))
}
#[cfg(not(windows))]
fn user_home() -> Res<PathBuf> {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or("Home unavailable".into())
}
#[cfg(target_os = "linux")]
fn xdg(key: &str, suffix: &str) -> Res<PathBuf> {
    Ok(std::env::var_os(key)
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .unwrap_or(user_home()?.join(suffix)))
}
#[cfg(not(windows))]
pub fn startup(enable: bool) -> Res<()> {
    check(!enable, "Use system login settings")
}
#[cfg(windows)]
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
fn manifest_path(browser: &str) -> Res<PathBuf> {
    let (_name, _) = host(browser)?;
    #[cfg(windows)]
    return Ok(home()?.join(format!("{browser}.json")));
    #[cfg(target_os = "linux")]
    let root = xdg("XDG_CONFIG_HOME", ".config")?.join(match browser {
        "brave" => "BraveSoftware/Brave-Browser",
        "edge" => "microsoft-edge",
        "chrome" if std::env::var_os("CHECKPOINT_CHROMIUM").is_some() => "chromium",
        _ => "google-chrome",
    });
    #[cfg(target_os = "macos")]
    let root = user_home()?
        .join("Library/Application Support")
        .join(match browser {
            "brave" => "BraveSoftware/Brave-Browser",
            "edge" => "Microsoft Edge",
            _ => "Google/Chrome",
        });
    #[cfg(not(windows))]
    Ok(root
        .join("NativeMessagingHosts")
        .join(format!("{_name}.json")))
}
pub fn register(db: &Db, browser: &str, ext: &str) -> Res<()> {
    let (name, _branch) = host(browser)?;
    check(
        ext.len() == 32 && ext.bytes().all(|b| (b'a'..=b'p').contains(&b)),
        "Enter the unpacked extension ID",
    )?;
    let origin = format!("chrome-extension://{ext}/");
    let manifest = serde_json::json!({"name":name,"description":"Checkpoint","path":std::env::current_exe().map_err(|_|"Host unavailable")?,"type":"stdio","allowed_origins":[origin]});
    let file = manifest_path(browser)?;
    #[cfg(not(windows))]
    {
        std::fs::create_dir_all(file.parent().ok_or("Host unavailable")?)
            .map_err(|_| "Host unavailable")?;
        if file.exists() {
            check(
                db.get::<String>(browser)?.is_some_and(|s| !s.is_empty())
                    && file.symlink_metadata().is_ok_and(|m| m.is_file()),
                "Registration belongs to another installation",
            )?;
        }
    }
    std::fs::write(&file, manifest.to_string())
        .map_err(|_| "Cannot write native host configuration")?;
    #[cfg(windows)]
    RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(_branch)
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
    pub transfer: String,
    pub states: Vec<String>,
    pub slot: usize,
    pub status: String,
    pub delivered: i64,
    pub expires: i64,
    pub project: String,
    pub policy: String,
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
        m.states.clear();
        m.transfer.clear();
        m.project.clear();
        db.put(&box_id, &m)?;
    } else if matches!(m.op.as_str(), "restore" | "begin" | "ack") {
        let k = format!("out-{box_id}");
        let mut saved = db.get::<Message>(&k)?.unwrap_or_default();
        if !saved.items.is_empty() && (0..600000).contains(&(now() - saved.time)) {
            if saved.transfer.is_empty() {
                saved.transfer = id();
                saved.states = vec!["WaitingForCompanion".into(); saved.items.len()];
                saved.expires = saved.time + 600000;
            }
            let p = if saved.project.is_empty() {
                Project::default()
            } else {
                db.find(&saved.project)?
            };
            check(
                saved.items.iter().all(|i| prefs.allows(i, &p)),
                "Transfer blocked",
            )?;
            saved.delivered = now();
            if m.op != "restore" {
                check(m.transfer == saved.transfer, "Transfer expired")?;
                let state = saved.states.get_mut(m.slot).ok_or("Invalid selection")?;
                if m.op == "begin" {
                    check(*state == "WaitingForCompanion", "Already requested")?;
                    *state = "LaunchRequested".into();
                } else {
                    check(
                        *state == "LaunchRequested"
                            && matches!(
                                m.status.as_str(),
                                "Confirmed"
                                    | "Skipped"
                                    | "Failed"
                                    | "PartiallyRestored"
                                    | "Cancelled"
                            ),
                        "Invalid acknowledgement",
                    )?;
                    *state = m.status;
                }
            }
            record(&db, &saved)?;
            if saved.states.iter().any(|s| pending(s)) {
                db.put(&k, &saved)?;
                if m.op == "restore" {
                    reply = saved;
                }
            } else {
                db.put(&k, &Message::default())?;
            }
        } else {
            check(m.op == "restore", "Transfer expired")?;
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
            let k = format!("out-{channel}");
            if let Some(mut m) = db.get::<Message>(&k)? {
                end(&mut m, "Cancelled");
                record(db, &m)?;
            }
            db.put(&k, &Message::default())?;
            db.put(&format!("seen-{channel}"), &0i64)?;
        }
    }
    channels.retain(|k| k != "tab" && !k.starts_with(which));
    db.put("channels", &channels)
}
pub fn remove(db: &Db, browser: &str) -> Res<()> {
    let file = manifest_path(browser)?;
    #[cfg(windows)]
    {
        let (_, key) = host(browser)?;
        let root = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(k) = root
            .open_subkey_with_flags(&key, winreg::enums::KEY_READ | winreg::enums::KEY_SET_VALUE)
        {
            check(
                k.get_value::<String, _>("")
                    .is_ok_and(|x| std::path::Path::new(&x) == file),
                "Registration belongs to another installation",
            )?;
            k.delete_value("")
                .map_err(|_| "Cannot remove registration")?;
        }
    }
    if file.exists() {
        let raw = std::fs::read(&file).map_err(|_| "Host unavailable")?;
        let manifest: serde_json::Value =
            serde_json::from_slice(&raw).map_err(|_| "Host unavailable")?;
        if manifest["allowed_origins"] == serde_json::json!([db.get::<String>(browser)?])
            && manifest["path"] == serde_json::json!(std::env::current_exe().ok())
        {
            std::fs::remove_file(file).map_err(|_| "Cannot remove registration")?;
        }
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
            let file = manifest_path(name)?;
            #[cfg(not(windows))]
            let linked = true;
            #[cfg(windows)]
            let (_, key) = host(name)?;
            #[cfg(windows)]
            let linked = RegKey::predef(HKEY_CURRENT_USER)
                .open_subkey(key)
                .and_then(|k| k.get_value::<String, _>(""))
                .is_ok_and(|x| std::path::Path::new(&x) == file);
            !origin.is_empty()
                && linked
                && std::fs::read(file)
                    .ok()
                    .and_then(|v| serde_json::from_slice::<serde_json::Value>(&v).ok())
                    .is_some_and(|m| {
                        m["path"] == serde_json::json!(std::env::current_exe().ok())
                            && m["allowed_origins"] == serde_json::json!([origin])
                    })
        };
        let mut seen = 0;
        let mut expires = 0;
        let mut delivered = 0;
        for c in db
            .get::<Vec<String>>("channels")?
            .unwrap_or_default()
            .iter()
            .filter(|x| x.starts_with(name))
        {
            if let Some(m) = db.get::<Message>(&format!("out-{c}"))? {
                if !m.items.is_empty() && m.expires > expires {
                    expires = m.expires;
                    delivered = m.delivered;
                }
            }
            seen = seen.max(db.get::<i64>(&format!("seen-{c}"))?.unwrap_or_default())
        }
        result.push(serde_json::json!({"name":name,"registered":registered,"seen":seen,"expires":expires,"delivered":delivered}));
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
            .is_some_and(|v| v > 0),
        "Reconnect browser",
    )?;
    Ok(key)
}
fn pending(s: &str) -> bool {
    matches!(s, "WaitingForCompanion" | "LaunchRequested")
}
fn end(m: &mut Message, status: &str) {
    for s in &mut m.states {
        if pending(s) {
            *s = if s == "LaunchRequested" {
                "PartiallyRestored"
            } else {
                status
            }
            .into()
        }
    }
}
fn record(db: &Db, m: &Message) -> Res<()> {
    if m.transfer.is_empty() {
        return Ok(());
    }
    db.put(
        &format!("transfer-{}", m.transfer),
        &(m.expires, &m.states, m.delivered),
    )
}
pub fn poll(db: &Db, transfer: &str, cancel: bool) -> Res<serde_json::Value> {
    check(uuid::Uuid::parse_str(transfer).is_ok(), "Invalid transfer")?;
    let tx = crate::db::sql(rusqlite::Transaction::new_unchecked(
        &db.0,
        rusqlite::TransactionBehavior::Immediate,
    ))?;
    let (expires, mut states, delivered) = db
        .get::<(i64, Vec<String>, i64)>(&format!("transfer-{transfer}"))?
        .ok_or("Transfer expired")?;
    if cancel || now() >= expires {
        for c in db.get::<Vec<String>>("channels")?.unwrap_or_default() {
            let k = format!("out-{c}");
            if let Some(mut m) = db.get::<Message>(&k)? {
                if m.transfer == transfer {
                    end(&mut m, if cancel { "Cancelled" } else { "Failed" });
                    record(db, &m)?;
                    states = m.states;
                    db.put(&k, &Message::default())?;
                }
            }
        }
    }
    crate::db::sql(tx.commit())?;
    for s in &mut states {
        if s == "LaunchRequested" {
            *s = "WaitingForCompanion".into()
        }
    }
    Ok(serde_json::json!({"expires":expires,"delivered":delivered,"states":states}))
}
pub fn queue(db: &Db, items: Vec<Item>, project: String, policy: String) -> Res<String> {
    let transfer = id();
    let mut batches = std::collections::HashMap::<String, Vec<Item>>::new();
    for i in items {
        batches.entry(channel(db, &i)?).or_default().push(i)
    }
    let tx = crate::db::sql(rusqlite::Transaction::new_unchecked(
        &db.0,
        rusqlite::TransactionBehavior::Immediate,
    ))?;
    check(batches.len() == 1, "Select one profile")?;
    for (channel, items) in batches {
        let k = format!("out-{channel}");
        check(
            !db.get::<Message>(&k)?
                .is_some_and(|m| !m.items.is_empty() && now() - m.time < 600000),
            "Pending transfer",
        )?;
        if let Some(mut old) = db.get::<Message>(&k)? {
            end(&mut old, "Failed");
            record(db, &old)?;
        }
        let message = Message {
            project: project.clone(),
            policy: policy.clone(),
            transfer: transfer.clone(),
            states: vec!["WaitingForCompanion".into(); items.len()],
            expires: now() + 600000,
            items,
            op: "restore".into(),
            time: now(),
            ..Default::default()
        };
        check(
            serde_json::to_vec(&message).is_ok_and(|v| v.len() < 990000),
            "Select fewer resources",
        )?;
        record(db, &message)?;
        db.put(&k, &message)?;
    }
    crate::db::sql(tx.commit())?;
    Ok(transfer)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn partial_ack_expiry_and_cancel() -> Res<()> {
        let db = Db::open(std::path::Path::new(":memory:"))?;
        db.put("channels", &vec!["code"])?;
        db.put("seen-code", &1i64)?;
        let items = vec![
            Item {
                kind: "code".into(),
                ..Default::default()
            };
            3
        ];
        let token = queue(&db, items.clone(), "p".into(), "allow".into())?;
        assert!(queue(&db, items, "p".into(), "allow".into()).is_err());
        let mut msg = db.get::<Message>("out-code")?.unwrap();
        msg.states[0] = "Confirmed".into();
        msg.states[1] = "LaunchRequested".into();
        record(&db, &msg)?;
        db.put("out-code", &msg)?;
        assert_eq!(
            poll(&db, &token, false)?["states"][1],
            "WaitingForCompanion"
        );
        let result = poll(&db, &token, true)?;
        assert_eq!(
            result["states"],
            serde_json::json!(["Confirmed", "PartiallyRestored", "Cancelled"])
        );
        msg.transfer = id();
        msg.expires = now() - 1;
        record(&db, &msg)?;
        db.put("out-code", &msg)?;
        assert_eq!(poll(&db, &msg.transfer, false)?["states"][2], "Failed");
        Ok(())
    }
}
