//! The renderer can request a preview. Only the corresponding one-shot ticket
//! authorizes a fixed endpoint request. No tools, files, or external URLs.
use crate::{
    bridge::{db, home},
    model::*,
    security,
};
use serde_json::{json, Value};
use std::{
    ffi::c_void,
    ptr::{null, null_mut},
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
};
use tauri::{AppHandle, Emitter};
use windows_sys::Win32::{Networking::WinHttp::*, Security::Credentials::*};

struct Request {
    token: String,
    created: i64,
    provider: String,
    model: String,
    body: String,
}
static REVIEW: Mutex<Option<Request>> = Mutex::new(None);
static CANCEL: AtomicU64 = AtomicU64::new(0);
const CONNECTION: &str = "CP-401";
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
fn key_file() -> Res<std::path::PathBuf> {
    Ok(home()?.join("assistant.dpapi"))
}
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
fn plan(p: &Prefs, text: String) -> Res<Request> {
    check(
        !p.privacy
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
    let body=json!({"stream":true,"model":p.model,"messages":[{"role":"system","content":"You provide read-only Checkpoint help. Use only supplied help articles. Never claim actions or recommend running commands. Clearly distinguish evidence from guesses. Answer in the question's language."},{"role":"user","content":text}]}).to_string();
    Ok(Request {
        body,
        token: id(),
        model: p.model.clone(),
        provider: p.ai.clone(),
        created: now(),
    })
}
pub fn prepare(text: String) -> Res<Value> {
    let request = plan(&db()?.prefs()?, text)?;
    let preview = json!({"token":request.token,"body":request.body,"provider":request.provider});
    *REVIEW.lock().map_err(|_| "CP-405")? = Some(request);
    Ok(preview)
}
pub fn cancel() {
    CANCEL.fetch_add(1, Ordering::SeqCst);
    if let Ok(mut lock) = REVIEW.lock() {
        *lock = None
    }
}
fn authorize(r: &Request, p: &Prefs, token: &str) -> Res<()> {
    check(
        !p.privacy
            && r.provider == p.ai
            && r.model == p.model
            && r.token == token
            && (0..120000).contains(&(now() - r.created)),
        "CP-405",
    )
}
struct Handle(*mut c_void);
impl Handle {
    fn new(raw: *mut c_void) -> Res<Self> {
        check(!raw.is_null(), CONNECTION)?;
        Ok(Self(raw))
    }
}
impl Drop for Handle {
    fn drop(&mut self) {
        unsafe {
            WinHttpCloseHandle(self.0);
        }
    }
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
    let r = REVIEW
        .lock()
        .map_err(|_| "CP-405")?
        .take()
        .ok_or("CP-405")?;
    authorize(&r, &db()?.prefs()?, &token)?;
    let cloud = r.provider == "openai";
    let (server, port, path) = if cloud {
        ("api.openai.com", 443, "/v1/chat/completions")
    } else {
        ("127.0.0.1", 11434, "/api/chat")
    };
    let mut headers = String::from("Content-Type: application/json\r\n");
    if cloud {
        let key: String = security::read(&std::fs::read(key_file()?).map_err(|_| "CP-402")?)?;
        check(key.bytes().all(|b| b.is_ascii_graphic()), "CP-402")?;
        headers.push_str(&format!("Authorization: Bearer {key}\r\n"));
    }
    let start = std::time::Instant::now();
    unsafe {
        let session = Handle::new(WinHttpOpen(
            wide("Checkpoint").as_ptr(),
            WINHTTP_ACCESS_TYPE_NO_PROXY,
            null(),
            null(),
            0,
        ))?;
        check(
            WinHttpSetTimeouts(session.0, 5000, 5000, 10000, 30000) != 0,
            CONNECTION,
        )?;
        let conn = Handle::new(WinHttpConnect(session.0, wide(server).as_ptr(), port, 0))?;
        let req = Handle::new(WinHttpOpenRequest(
            conn.0,
            wide("POST").as_ptr(),
            wide(path).as_ptr(),
            null(),
            null(),
            null(),
            if cloud { WINHTTP_FLAG_SECURE } else { 0 },
        ))?;
        let policy = WINHTTP_OPTION_REDIRECT_POLICY_NEVER;
        check(
            WinHttpSetOption(
                req.0,
                WINHTTP_OPTION_REDIRECT_POLICY,
                (&policy as *const u32).cast(),
                4,
            ) != 0,
            CONNECTION,
        )?;
        let size = r.body.len() as u32;
        check(CANCEL.load(Ordering::SeqCst) == epoch, "Cancelled")?;
        check(
            WinHttpSendRequest(
                req.0,
                wide(&headers).as_ptr(),
                u32::MAX,
                r.body.as_ptr().cast(),
                size,
                size,
                0,
            ) != 0
                && WinHttpReceiveResponse(req.0, null_mut()) != 0,
            CONNECTION,
        )?;
        let mut code = 0u32;
        let mut length = 4;
        check(
            WinHttpQueryHeaders(
                req.0,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                null(),
                (&mut code as *mut u32).cast(),
                &mut length,
                null_mut(),
            ) != 0,
            CONNECTION,
        )?;
        status(code)?;
        let mut total = 0;
        let mut result = String::new();
        let mut pending = Vec::new();
        loop {
            let mut block = [0u8; 4096];
            let mut n = 0;
            check(
                WinHttpReadData(req.0, block.as_mut_ptr().cast(), 4096, &mut n) != 0,
                CONNECTION,
            )?;
            check(CANCEL.load(Ordering::SeqCst) == epoch, "Cancelled")?;
            total += n;
            check(
                total < 1_000_000 && start.elapsed().as_secs() < 120,
                "CP-406",
            )?;
            pending.extend_from_slice(&block[..n as usize]);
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
