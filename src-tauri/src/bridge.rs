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
pub fn register(db: &Db, browser: &str, ext: &str) -> Res<()> {
    let branch = match browser {
        "chrome" => r"Software\Google\Chrome",
        "edge" => r"Software\Microsoft\Edge",
        _ => return Err("Unsupported browser".into()),
    };
    check(
        ext.len() == 32 && ext.bytes().all(|b| (b'a'..=b'p').contains(&b)),
        "Enter the unpacked extension ID",
    )?;
    let origin = format!("chrome-extension://{ext}/");
    let manifest = serde_json::json!({"name":"app.checkpoint.local","description":"Checkpoint","path":std::env::current_exe().map_err(|_|"Host unavailable")?,"type":"stdio","allowed_origins":[origin]});
    let file = home()?.join(format!("{browser}.json"));
    std::fs::write(&file, manifest.to_string())
        .map_err(|_| "Cannot write native host configuration")?;
    RegKey::predef(HKEY_CURRENT_USER)
        .create_subkey(format!(
            r"{branch}\NativeMessagingHosts\app.checkpoint.local"
        ))
        .and_then(|(k, _)| k.set_value("", &file.to_string_lossy().as_ref()))
        .map_err(|_| "Cannot register extension")?;
    db.put(browser, &origin)
}
#[derive(Serialize, Deserialize, Default)]
#[serde(default, deny_unknown_fields)]
pub struct Message {
    pub op: String,
    pub items: Vec<Item>,
    pub git: String,
    pub time: i64,
}
pub fn exchange(origin: &str) -> Res<()> {
    let db = db()?;
    let code = origin == "--checkpoint-vscode";
    if !code {
        check(
            ["chrome", "edge"]
                .iter()
                .any(|k| db.get::<String>(k).ok().flatten().as_deref() == Some(origin)),
            "Unregistered origin",
        )?;
    }
    let kind = if code { "code" } else { "tab" };
    let prefs = db.prefs()?;
    check(
        !prefs.skip.iter().any(|s| s == kind),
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
            item.validate()?;
            item.layout = None;
            item.key.clear();
            item.icon.clear();
        }
        m.items.retain(|i| prefs.allows(i, &Project::default()));
        if !code || !prefs.exclude.is_empty() {
            m.git.clear()
        }
        m.time = now();
        db.put(kind, &m)?;
    } else if m.op == "restore" {
        let k = format!("out-{kind}");
        if let Some(mut saved) = db.get::<Message>(&k)? {
            if now() - saved.time < 600000 {
                saved.items.retain(|i| prefs.allows(i, &Project::default()));
                reply = saved;
            }
            db.put(&k, &Message::default())?;
        }
    } else {
        return Err("Unknown message".into());
    }
    let bytes = serde_json::to_vec(&reply).map_err(|_| "Cannot reply")?;
    check(bytes.len() < 1000000, "Reply too large")?;
    let mut out = std::io::stdout();
    out.write_all(&(bytes.len() as u32).to_le_bytes())
        .and_then(|_| out.write_all(&bytes))
        .map_err(|_| "Cannot send reply".into())
}
