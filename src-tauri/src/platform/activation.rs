use super::*;
use std::{
    collections::HashSet,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};
use windows::{
    core::PCWSTR,
    Win32::{
        System::Com::*,
        UI::Shell::{ApplicationActivationManager, IApplicationActivationManager, AO_NONE},
    },
};
pub static CANCEL: AtomicU64 = AtomicU64::new(0);
static USED: Mutex<(String, Vec<usize>)> = Mutex::new((String::new(), Vec::new()));
pub fn cancel() {
    CANCEL.fetch_add(1, Ordering::SeqCst);
}
fn error(method: &str, code: i32) -> String {
    let e = std::io::Error::from_raw_os_error(code);
    format!(
        "CP-203 · {method} · Windows {code} (0x{:08X}) · {e}",
        code as u32
    )
}
fn activate(package: &str) -> Result<(), String> {
    let name = wide(package);
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED)
            .ok()
            .map_err(|e| error("COM", e.code().0))?;
        let result = CoCreateInstance::<_, IApplicationActivationManager>(
            &ApplicationActivationManager,
            None,
            CLSCTX_LOCAL_SERVER,
        )
        .and_then(|manager| {
            manager.ActivateApplication(PCWSTR(name.as_ptr()), PCWSTR::null(), AO_NONE)
        });
        CoUninitialize();
        result
            .map(|_| ())
            .map_err(|e| error("ActivateApplication", e.code().0))
    }
}
fn launch(app: &AppRecord, prefs: &Prefs) -> Res<&'static str> {
    if !app.package.is_empty() && prefs.strategy != "direct" {
        // AUMID is read from a packaged process, never from a checkpoint payload.
        activate(&app.package)?;
        return Ok("ActivateApplication");
    }
    let path = Path::new(&app.path);
    match Command::new(path)
        .env_remove("ELECTRON_RUN_AS_NODE")
        .current_dir(path.parent().ok_or("Application missing")?)
        .spawn()
    {
        Ok(_child) => Ok("CreateProcessW"),
        Err(e) => {
            let code = e.raw_os_error().unwrap_or_default();
            let first = error("CreateProcessW", code);
            Err(first)
        }
    }
}
fn eligible(w: &Window, app: &AppRecord) -> bool {
    w.path.eq_ignore_ascii_case(&app.path) && (app.package.is_empty() || w.package == app.package)
}
fn matches_new(before: &HashSet<usize>, current: usize) -> bool {
    !before.contains(&current)
}
pub fn open(db: &Db, item: &Item, run: &str, ordinal: usize) -> Res<String> {
    let epoch = CANCEL.load(Ordering::SeqCst);
    let prefs = db.prefs()?;
    let mut used = USED.lock().map_err(|_| "CP-204")?;
    let app = verified(db, item)?;
    if run.is_empty() || used.0 != run {
        used.0 = run.to_owned();
        used.1.clear()
    }
    let visible: Vec<_> = windows()
        .into_iter()
        .filter(|w| eligible(w, &app))
        .collect();
    let mut target = if prefs.reuse {
        visible
            .iter()
            .filter(|w| !used.1.contains(&(w.h as usize)))
            .nth(if run.is_empty() { ordinal } else { 0 })
            .map(|w| w.h)
    } else {
        None
    };
    let mut method = "Reused window";
    if target.is_none() {
        let before = visible.iter().map(|w| w.h as usize).collect::<HashSet<_>>();
        if epoch != CANCEL.load(Ordering::SeqCst) {
            return Err("Cancelled".into());
        }
        method = launch(&app, &prefs)?;
        let start = Instant::now();
        let mut delay = 70;
        while start.elapsed() < Duration::from_secs(prefs.timeout.clamp(3, 90) as u64) {
            if epoch != CANCEL.load(Ordering::SeqCst) {
                return Err("Cancelled".into());
            }
            std::thread::sleep(Duration::from_millis(delay));
            delay = (delay + 70).min(550);
            if let Some(w) = windows()
                .into_iter()
                .find(|w| eligible(w, &app) && matches_new(&before, w.h as usize))
            {
                target = Some(w.h);
                break;
            }
        }
    }
    if epoch != CANCEL.load(Ordering::SeqCst) {
        return Err("Cancelled".into());
    }
    let Some(h) = target else {
        return Ok(format!("CP-204 · {method}"));
    };
    if !windows().iter().any(|w| w.h == h && eligible(w, &app)) {
        return Err("CP-204".into());
    }
    used.1.push(h as usize);
    if prefs.position && prefs.layout != "none" {
        if let Some(l) = &item.layout {
            if !position_on(h, l, &prefs.layout) {
                return Ok(format!("CP-205 · {method}"));
            }
            return Ok(format!("Window positioned · {method}"));
        }
    }
    if method == "Reused window" {
        Ok(method.into())
    } else {
        Ok(format!("Window detected · {method}"))
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn child_and_duplicate() {
        let old = HashSet::from([5, 7]);
        assert!(!matches_new(&old, 7));
        assert!(matches_new(&old, 13));
        assert!(error("CreateProcessW", 5).contains("Windows 5"));
    }
}
