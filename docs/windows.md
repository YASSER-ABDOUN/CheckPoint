# Windows x64

Use the per-user setup executable from the local `release/0.3.0-glass` folder. Verify the SHA-256 digest and the source. The preview is unsigned. Install Microsoft Edge WebView2 Evergreen Runtime separately. Follow the installer and run Checkpoint from Start with normal user privileges.

For portable use, extract the complete ZIP into a writable folder. Keep `checkpoint.exe` beside `WebView2Loader.dll`. Move the whole folder and create a shortcut to the executable if desired. Keep the extension folders at stable paths. Register the native host again and change the VS Code executable setting after any move.

Open Settings → Storage to make a backup. Profile data stays at `%LOCALAPPDATA%\app.checkpoint.local`. The installed and portable copies share this data. To uninstall, disable login startup, remove companion registrations, quit the tray process and use Windows Installed apps or remove the portable program folder. Use Privacy → Clear local data separately if you want to remove account data.

The Win32 adapter reads [window placement](https://learn.microsoft.com/en-us/windows/win32/api/winuser/ns-winuser-windowplacement) in workspace coordinates. Test elevated applications, taskbar positions, high DPI and multi-monitor changes on the actual desktop. A launch receipt cannot confirm the document has finished loading.
