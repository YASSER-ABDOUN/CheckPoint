#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod bridge;
mod commands;
mod db;
mod model;
mod platform;
mod security;
#[cfg(test)]
mod tests;
use model::*;
use tauri::{menu::MenuBuilder, tray::TrayIconBuilder, AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
static PENDING: std::sync::Mutex<Option<Save>> = std::sync::Mutex::new(None);
#[tauri::command]
async fn request(app: AppHandle, request: commands::Request) -> Res<serde_json::Value> {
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
fn hotkeys(app: &AppHandle, p: &Prefs) -> Res<()> {
    let keys = app.global_shortcut();
    keys.unregister_all()
        .map_err(|_| "Shortcut registration failed")?;
    if p.global {
        for (i, key) in p.shortcuts.iter().enumerate() {
            let shortcut = key.parse::<Shortcut>().map_err(|_| "Invalid shortcut")?;
            keys.on_shortcut(shortcut, move |app, _, event| {
                if event.state() == ShortcutState::Pressed {
                    show(
                        app,
                        ["new", "quick", "last", "palette", "search", "project"][i],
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
            let menu = MenuBuilder::new(app)
                .text("open", "Open Checkpoint")
                .text("quick", "Quick Save")
                .text("last", "Restore Last Checkpoint")
                .text("all", "Recent Checkpoints")
                .separator()
                .text("pause", "Pause / Resume Auto Save")
                .text("settings", "Settings")
                .text("quit", "Quit")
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
