# Companion setup for 0.2.0

Use the extension files shipped with the desktop build. The 0.1 browser messages lack a profile identity. After upgrading, reload and register the updated extension. Registration is per Windows user. Run Checkpoint normally.

## Chromium browsers

| Browser | Extensions page | Host name | HKCU branch beneath Software |
| --- | --- | --- | --- |
| Brave | brave://extensions | app.checkpoint.brave | Google\\Chrome |
| Chrome | chrome://extensions | app.checkpoint.local | Google\\Chrome |
| Edge | edge://extensions | app.checkpoint.edge | Microsoft\\Edge |

1. Extract the entire portable archive. Keep the extensions directory at a stable path. In the desired browser profile enable developer mode, load **extensions/browser** unpacked and copy its 32-letter ID.
2. In Checkpoint → Integrations enable tabs and Apply. Select the matching browser, enter its extension ID and click Register. After moving Checkpoint, repeat registration from the new location.
3. Open the companion, click Test connection and refresh Integrations. Check the browser and the eight-character profile suffix. A recent handshake identifies a previously active extension. It cannot prove the extension is still online.
4. Choose Strict, Balanced or Full approved URLs. Strict drops queries and fragments. Balanced allows q, page, lang, sort, t and v. Full retains approved fields subject to filtering. Review paths, titles and groups, then select safe tabs. Searches can be sensitive. Private windows are excluded. Optional tab and group permissions are requested when reviewing.
5. Send and refresh the desktop capture within 15 minutes. Check the intended tabs before saving. Opening Restore stages one batch per browser and profile for 10 minutes. Click Review restore in that same profile and select tabs. Keep the popup open. Existing URL matches are skipped. Requests are paced, and grouping and active selection are best effort.
6. To disconnect, unregister in Integrations and remove the companion. Clear pending transfers from Privacy. Old 0.1 Edge registrations used app.checkpoint.local. Remove that obsolete value only after confirming it points to this installation. One extension ID is supported per browser, with separate random IDs for profiles sharing that extension. Recapture legacy tabs lacking a browser identity.

The extension uses the [Chromium native messaging protocol](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging). The registration value is the path to the local manifest under NativeMessagingHosts and the host name shown above. The manifest permits the exact chrome-extension origin. The desktop checks it again. A fresh Windows 10 Brave profile reached a synthetic stdio host through the Chrome branch. The BraveSoftware branch alone failed. A second [isolated test](testing.md) used the actual native host and extension logic to send and reopen a synthetic tab. It pregranted optional permissions and staged the outbox. Normal interactive registration, profile selection and permission prompts still need release testing.

## Visual Studio Code

Copy the entire `extensions/vscode` directory into `%USERPROFILE%\.vscode\extensions\checkpoint-local.checkpoint-local-0.2.0`. Reload the editor. Set **Checkpoint: Executable** in User Settings to the absolute path of your trusted checkpoint.exe. Workspace-controlled executable paths are ignored.

Enable VS Code in Checkpoint and Apply. Enable Developer mode to include reviewed Git context. Associate each folder with your project first. Checkpoint limits Git context to matching editor transfers with no path exclusion rules. Send a new transfer before previewing a restore to compare Git context. With shell integration, terminal working directories can be selected as folder references. No command is resumed. In a trusted VS Code window save any unsaved edits. Run **Checkpoint: Review and send workspace** from the command palette. Select folders and open files. If offered, separately approve the Git branch, abbreviated commit and modified names from the active built-in Git integration. Review the desktop preview within 15 minutes. For restore, select editor items in the desktop preview, then run **Checkpoint: Review and restore editors** within ten minutes. Review the files again before proceeding. Folders open in a new window when needed. Editors open in the window running the command. Cursor and scroll data are best effort for visible editors. Remove the copied folder and reload to uninstall.

The two integrations use length-prefixed JSON on standard input and output. Each message is limited to 950,000 input bytes and 1,000 items. Large tab sets should be split. No extension reads page contents, cookies, terminal history or source text for capture.
