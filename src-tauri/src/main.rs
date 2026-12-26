#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod assistant;
mod backup;
mod bridge;
mod capabilities;
mod catalog;
mod commands;
mod db;
mod model;
#[cfg(windows)]
mod platform;
#[cfg(not(windows))]
#[path = "platform/unix.rs"]
mod platform;
mod restore;
mod scheduler;
mod security;
#[cfg(test)]
mod tests;
use model::*;
use tauri::{menu::MenuBuilder, tray::TrayIconBuilder, AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
static PENDING: std::sync::Mutex<Option<(i64, Save)>> = std::sync::Mutex::new(None);
#[tauri::command]
async fn request(app: AppHandle, request: commands::Request) -> Res<serde_json::Value> {
    #[cfg(not(windows))]
    if matches!(&request, commands::Request::Credential { remove: false }) {
        let (send, receive) = tokio::sync::oneshot::channel();
        app.run_on_main_thread(move || {
            let _ = send.send(assistant::credential(false));
        })
        .map_err(|_| "Unavailable")?;
        receive.await.map_err(|_| "Cancelled")??;
        return Ok(serde_json::Value::Null);
    }
    tauri::async_runtime::spawn_blocking(move || commands::dispatch(app, request))
        .await
        .map_err(|_| "Operation interrupted".to_string())?
}
fn show(app: &AppHandle, action: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        let _ = w.emit("action", action);
    }
}
fn check_shortcuts(p: &Prefs) -> Res<()> {
    let mut seen = std::collections::HashSet::new();
    check(
        p.shortcuts.len() == 6
            && p.globals.iter().all(|n| matches!(n, 0..=2 | 6))
            && p.globals.len() <= 4,
        "Invalid shortcut",
    )?;
    for key in p.shortcuts.iter().chain([&p.assistant_key]) {
        let parsed = key.parse::<Shortcut>().map_err(|_| "Invalid shortcut")?;
        check(
            key.contains('+') && seen.insert(parsed.id()),
            "Shortcut conflict",
        )?;
    }
    Ok(())
}
fn hotkeys(app: &AppHandle, p: &Prefs) -> Res<()> {
    if p.global {
        check_shortcuts(p)?;
    }
    let keys = app.global_shortcut();
    keys.unregister_all()
        .map_err(|_| "Shortcut registration failed")?;
    if p.global {
        for (i, key) in p.shortcuts.iter().chain([&p.assistant_key]).enumerate() {
            if !p.globals.contains(&i) || (i == 6 && p.hide_assistant) {
                continue;
            }
            let shortcut = key.parse::<Shortcut>().map_err(|_| "Invalid shortcut")?;
            keys.on_shortcut(shortcut, move |app, _, event| {
                if event.state() == ShortcutState::Pressed {
                    show(
                        app,
                        [
                            "new",
                            "quick",
                            "last",
                            "palette",
                            "search",
                            "project",
                            "assistant",
                        ][i],
                    )
                }
            })
            .map_err(|_| "Shortcut already in use")?;
        }
    }
    Ok(())
}
fn main() {
    if let Some(arg) = std::env::args().nth(1) {
        if arg.starts_with("chrome-extension://") || arg == "--checkpoint-vscode" {
            let _ = bridge::exchange(&arg);
            return;
        }
    }
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show(app, "open")
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![request])
        .setup(|app| {
            if let Ok(db) = bridge::db() {
                let _ = backup::cleanup(&db);
                scheduler::start(app.handle().clone());
            }
            let lang = bridge::db()
                .and_then(|d| d.prefs())
                .unwrap_or_default()
                .lang;
            let tr = |en, fr, ar| match lang.as_str() {
                "fr" => fr,
                "ar" => ar,
                _ => en,
            };
            let menu = MenuBuilder::new(app)
                .text(
                    "open",
                    tr("Open Checkpoint", "Ouvrir Checkpoint", "فتح Checkpoint"),
                )
                .text("quick", tr("Quick Save", "Sauvegarde rapide", "حفظ سريع"))
                .text(
                    "last",
                    tr(
                        "Restore Last Checkpoint",
                        "Restaurer le dernier point",
                        "استعادة آخر نقطة",
                    ),
                )
                .text(
                    "all",
                    tr("Recent Checkpoints", "Points récents", "النقاط الأخيرة"),
                )
                .separator()
                .text(
                    "pause",
                    tr(
                        "Pause / Resume Auto Save",
                        "Suspendre / reprendre",
                        "إيقاف أو استئناف الحفظ",
                    ),
                )
                .text("settings", tr("Settings", "Paramètres", "الإعدادات"))
                .text("quit", tr("Quit", "Quitter", "خروج"))
                .build()?;
            let mut tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Checkpoint")
                .on_menu_event(|app, event| {
                    if event.id().as_ref() == "quit" {
                        app.exit(0)
                    } else {
                        show(app, event.id().as_ref())
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;
            if let Ok(p) = bridge::db().and_then(|db| db.prefs()) {
                if hotkeys(app.handle(), &p).is_err() {
                    let _ =
                        bridge::db().and_then(|db| db.put("prefs", &Prefs { global: false, ..p }));
                    let _ = app.global_shortcut().unregister_all();
                }
            }
            Ok(())
        })
        .on_window_event(|w, e| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = e {
                if bridge::db().and_then(|db| db.prefs()).is_ok_and(|p| p.tray) {
                    api.prevent_close();
                    let _ = w.hide();
                } else {
                    w.app_handle().exit(0)
                }
            }
        });
    if app.run(tauri::generate_context!()).is_err() {
        rfd::MessageDialog::new()
            .set_title("Checkpoint")
            .set_description("Startup failed. Check WebView2 and local permissions.")
            .show();
    }
}
