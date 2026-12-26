//! The renderer can request a preview. Only the corresponding one-shot ticket
//! authorizes a fixed endpoint request. No tools, files, or external URLs.
use crate::{
    bridge::{db, home},
    model::*,
    security,
};
use serde_json::{json, Value};
#[cfg(windows)]
use std::ptr::null;
use std::sync::{
    atomic::{AtomicU64, Ordering},
    Mutex,
};
use tauri::{AppHandle, Emitter};
#[cfg(windows)]
use windows_sys::Win32::Security::Credentials::*;

struct Request {
    port: u16,
    token: String,
    created: i64,
    provider: String,
    model: String,
    body: String,
}
static REVIEW: Mutex<Vec<Request>> = Mutex::new(Vec::new());
static CANCEL: AtomicU64 = AtomicU64::new(0);
const CONNECTION: &str = "CP-401";
#[cfg(windows)]
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
fn key_file() -> Res<std::path::PathBuf> {
    Ok(home()?.join("assistant.dpapi"))
}
#[cfg(windows)]
pub fn credential(remove: bool) -> Res<()> {
    let path = key_file()?;
    if remove {
        if path.exists() {
            std::fs::remove_file(path).map_err(|_| "CP-402")?
        }
        return Ok(());
    }
    let target = wide("Checkpoint · OpenAI API key");
    let mut user = wide("OpenAI");
    user.resize(513, 0);
    let mut password = [0u16; 256];
    let mut save = 0;
    let code = unsafe {
        CredUIPromptForCredentialsW(
            null(),
            target.as_ptr(),
            null(),
            0,
            user.as_mut_ptr(),
            513,
            password.as_mut_ptr(),
            256,
            &mut save,
            CREDUI_FLAGS_DO_NOT_PERSIST
                | CREDUI_FLAGS_GENERIC_CREDENTIALS
                | CREDUI_FLAGS_KEEP_USERNAME,
        )
    };
    check(code == 0, "Cancelled")?;
    let key =
        String::from_utf16_lossy(&password[..password.iter().position(|x| *x == 0).unwrap_or(256)]);
    password.fill(0);
    check(
        key.len() >= 12 && key.bytes().all(|b| b.is_ascii_graphic()),
        "CP-402",
    )?;
    std::fs::write(path, security::seal(&key)?).map_err(|_| "CP-402".into())
}
#[cfg(not(windows))]
pub fn credential(remove: bool) -> Res<()> {
    let path = key_file()?;
    if remove {
        if path.exists() {
            std::fs::remove_file(path).map_err(|_| "CP-402")?
        }
        return Ok(());
    }
    let key = crate::platform::credential()?;
    check(
        key.len() >= 12 && key.bytes().all(|b| b.is_ascii_graphic()),
        "CP-402",
    )?;
    std::fs::write(path, security::seal(&key)?).map_err(|_| "CP-402".into())
}
fn plan(p: &Prefs, text: String) -> Res<Request> {
    check(
        !p.privacy
            && !p.hide_assistant
            && matches!(p.ai.as_str(), "ollama" | "openai")
            && !text.trim().is_empty()
            && valid(&text, 12000),
        "CP-405",
    )?;
    check(
        valid(&p.model, 100)
            && !p.model.trim().is_empty()
            && p.model
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"/:._-".contains(&c)),
        "CP-404",
    )?;
    let body=json!({"stream":true,"model":p.model,"messages":[{"role":"system","content":"You provide read-only Checkpoint help. Use only the supplied help articles and explicitly attached user context. Never claim actions or recommend running commands. Clearly distinguish evidence from guesses. Answer in the question's language."},{"role":"user","content":text}]}).to_string();
    Ok(Request {
        body,
        port: p.ollama_port,
        token: id(),
        model: p.model.clone(),
        provider: p.ai.clone(),
        created: now(),
    })
}
pub fn prepare(text: String) -> Res<Value> {
    let request = plan(&db()?.prefs()?, text)?;
    let preview = json!({"token":request.token,"body":request.body,"provider":request.provider});
    let mut list = REVIEW.lock().map_err(|_| "CP-405")?;
    list.retain(|v| now() - v.created < 120000);
    if list.len() >= 4 {
        list.remove(0);
    }
    list.push(request);
    Ok(preview)
}
pub fn cancel() {
    CANCEL.fetch_add(1, Ordering::SeqCst);
    if let Ok(mut active) = ACTIVE.lock() {
        if let Some(job) = active.take() {
            job.abort()
        }
    }
    if let Ok(mut lock) = REVIEW.lock() {
        lock.clear()
    }
}
fn authorize(r: &Request, p: &Prefs, token: &str) -> Res<()> {
    check(
        !p.privacy
            && !p.hide_assistant
            && r.provider == p.ai
            && r.model == p.model
            && r.port == p.ollama_port
            && r.token == token
            && (0..120000).contains(&(now() - r.created)),
        "CP-405",
    )
}
fn status(code: u32) -> Res<()> {
    match code {
        200 => Ok(()),
        401 | 403 => Err("CP-402".into()),
        429 => Err("CP-403".into()),
        400 | 404 => Err("CP-404".into()),
        _ => Err(CONNECTION.into()),
    }
}
pub fn send(app: &AppHandle, token: String) -> Res<String> {
    let epoch = CANCEL.load(Ordering::SeqCst);
    let r = {
        let mut list = REVIEW.lock().map_err(|_| "CP-405")?;
        let n = list.iter().position(|v| v.token == token).ok_or("CP-405")?;
        list.remove(n)
    };
    authorize(&r, &db()?.prefs()?, &token)?;
    let prefs = db()?.prefs()?;
    authorize(&r, &prefs, &token)?;
    tauri::async_runtime::block_on(async {
        let job = {
            let mut lock = ACTIVE.lock().map_err(|_| "Cancelled")?;
            check(CANCEL.load(Ordering::SeqCst) == epoch, "Cancelled")?;
            let handle = app.clone();
            let job = tokio::spawn(async move { stream(handle, r, epoch, prefs.ai_wait).await });
            if let Some(old) = lock.replace(job.abort_handle()) {
                old.abort()
            }
            job
        };
        job.await.map_err(|_| "Cancelled")?
    })
}
static ACTIVE: Mutex<Option<tokio::task::AbortHandle>> = Mutex::new(None);
use std::time::Duration;
fn client(total: u64) -> Res<reqwest::Client> {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy()
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(total))
        .build()
        .map_err(|_| CONNECTION.into())
}
pub fn test_provider() -> Res<&'static str> {
    let p = db()?.prefs()?;
    if p.ai == "offline" {
        return Ok("offline");
    }
    check(!p.privacy && !p.hide_assistant, "CP-405")?;
    if p.ai == "ollama" {
        let installed = models()?;
        check(
            p.model.is_empty()
                || installed
                    .iter()
                    .any(|name| name == &p.model || name.strip_suffix(":latest") == Some(&p.model)),
            "CP-404",
        )?;
    } else {
        check(p.ai == "openai", "CP-405")?;
        let key: String = security::read(&std::fs::read(key_file()?).map_err(|_| "CP-402")?)?;
        tauri::async_runtime::block_on(async {
            let mut response = client(10)?
                .get("https://api.openai.com/v1/models")
                .bearer_auth(key)
                .send()
                .await
                .map_err(|_| CONNECTION)?;
            status(response.status().as_u16().into())?;
            let mut buf = vec![];
            while let Some(chunk) = response.chunk().await.map_err(|_| CONNECTION)? {
                check(buf.len() + chunk.len() < 1000000, "CP-406")?;
                buf.extend_from_slice(&chunk);
            }
            let obj: Value = serde_json::from_slice(&buf).map_err(|_| "CP-406")?;
            let entries = obj["data"].as_array().ok_or("CP-406")?;
            check(
                p.model.is_empty() || entries.iter().any(|v| v["id"] == p.model),
                "CP-404",
            )
        })?;
    }
    Ok("Connected")
}
pub fn models() -> Res<Vec<String>> {
    let p = db()?.prefs()?;
    check(
        !p.privacy && !p.hide_assistant && p.ai == "ollama" && p.ollama_port >= 1024,
        "CP-405",
    )?;
    tauri::async_runtime::block_on(async {
        let mut reply = client(10)?
            .get(format!("http://127.0.0.1:{}/api/tags", p.ollama_port))
            .send()
            .await
            .map_err(|_| CONNECTION)?;
        status(reply.status().as_u16().into())?;
        let mut buf = vec![];
        while let Some(part) = reply.chunk().await.map_err(|_| CONNECTION)? {
            check(buf.len() + part.len() < 1_000_000, "CP-406")?;
            buf.extend_from_slice(&part)
        }
        let obj: Value = serde_json::from_slice(&buf).map_err(|_| "CP-406")?;
        Ok(obj["models"]
            .as_array()
            .ok_or("CP-404")?
            .iter()
            .filter_map(|v| v["name"].as_str().map(str::to_owned))
            .take(200)
            .collect())
    })
}
async fn stream(app: AppHandle, r: Request, epoch: u64, wait: u64) -> Res<String> {
    let cloud = r.provider == "openai";
    let token = r.token;
    let first = wait.clamp(30, 300).min(if cloud { 90 } else { 300 });
    let total = first * 3;
    let local = format!("http://127.0.0.1:{}/api/chat", r.port);
    let url = if cloud {
        "https://api.openai.com/v1/chat/completions"
    } else {
        &local
    };
    let mut req = client(total)?
        .post(url)
        .header("Content-Type", "application/json")
        .body(r.body);
    if cloud {
        let key: String = security::read(&std::fs::read(key_file()?).map_err(|_| "CP-402")?)?;
        check(key.bytes().all(|b| b.is_ascii_graphic()), "CP-402")?;
        req = req.bearer_auth(key);
    }
    let start = tokio::time::Instant::now();
    let deadline = start + Duration::from_secs(first);
    let mut reply = tokio::time::timeout_at(deadline, req.send())
        .await
        .map_err(|_| "First response timeout")?
        .map_err(|_| CONNECTION)?;
    status(reply.status().as_u16().into())?;
    let mut total = 0;
    let mut result = String::new();
    let mut pending = Vec::new();
    loop {
        let limit = if result.is_empty() {
            deadline
        } else {
            tokio::time::Instant::now() + Duration::from_secs(if cloud { 30 } else { 90 })
        };
        let block = tokio::time::timeout_at(limit, reply.chunk())
            .await
            .map_err(|_| {
                if result.is_empty() {
                    "First response timeout"
                } else {
                    "Stream timeout"
                }
            })?
            .map_err(|_| "CP-406")?
            .unwrap_or_default();
        check(CANCEL.load(Ordering::SeqCst) == epoch, "Cancelled")?;
        let n = block.len();
        total += n;
        check(total < 1_000_000, "CP-406")?;
        pending.extend_from_slice(&block);
        if n == 0 {
            pending.push(b'\n')
        }
        while let Some(pos) = pending.iter().position(|b| *b == b'\n') {
            let bytes: Vec<_> = pending.drain(..=pos).collect();
            let line = std::str::from_utf8(&bytes).map_err(|_| "CP-406")?.trim();
            let line = if cloud {
                line.strip_prefix("data:").unwrap_or("").trim()
            } else {
                line
            };
            if line.is_empty() {
                continue;
            }
            let obj = if line == "[DONE]" {
                json!({"done":true})
            } else {
                serde_json::from_str::<Value>(line).map_err(|_| "CP-406")?
            };
            check(obj.get("error").is_none(), "CP-406")?;
            let part = if cloud {
                &obj["choices"][0]["delta"]["content"]
            } else {
                &obj["message"]["content"]
            };
            if let Some(delta) = part.as_str() {
                result.push_str(delta);
                let _ = app.emit("answer", json!({"token":token,"delta":delta}));
            }
            if obj["done"] == true {
                check(!result.trim().is_empty(), "CP-406")?;
                return Ok(result);
            }
        }
        check(n != 0, "CP-406")?;
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn consent() {
        let mut p = Prefs::default();
        assert!(plan(&p, "question".into()).is_err());
        p.ai = "openai".into();
        p.model = "test".into();
        let r = plan(&p, "question".into()).unwrap();
        assert!(authorize(&r, &p, "other").is_err());
        assert!(authorize(&r, &p, &r.token).is_ok());
        p.privacy = true;
        assert!(authorize(&r, &p, &r.token).is_err());
        assert!(plan(&p, "question".into()).is_err());
        assert_eq!(status(429).unwrap_err(), "CP-403");
    }
}
