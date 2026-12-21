# Optional companions

Install the desktop application in its final location before registration. Using a development executable for daily integration is discouraged. The host runs as the current user. There is no web server.

## Chrome and Edge

1. Open chrome://extensions or edge://extensions and enable developer mode. Load unpacked and select the repository's `extensions/browser` directory. Keep private-window access off.
2. Copy the 32-letter extension ID. In Checkpoint → Integrations select the browser, enter the ID and click Register. Enable browser tabs and Apply. Repeat for the second browser if desired.
3. Open the extension popup. Review the exclusions and grant tab access on request. Select only trusted tabs. Check titles and paths, then send the selection. Open or refresh the desktop capture preview within 15 minutes. The latest selection replaces the previous inbox for both browsers.
4. Ordinary restore asks Windows to open URLs. For group, pin and window information enable the browser companion option during restore. Within ten minutes click Review restore in the popup, review, select and open the tabs. Closing the popup can interrupt this step. Requests are consumed on review. Repeat the desktop step if necessary.

The native messaging host manifest is under the local data directory. Registration sets the current user's NativeMessagingHosts entry under Software/Google/Chrome or Software/Microsoft/Edge for app.checkpoint.local. Re-register after moving the application. Disable the category, remove the unpacked extension and remove that specific host registration to disconnect.

## Visual Studio Code

Copy the entire `extensions/vscode` directory into `%USERPROFILE%\.vscode\extensions\checkpoint-local.checkpoint-local-0.1.0`. Reload the editor. Set **Checkpoint: Executable** in User Settings to the absolute path of your trusted checkpoint.exe. Workspace-controlled executable paths are ignored.

Enable VS Code in Checkpoint and Apply. In a trusted VS Code window save any unsaved edits. Run **Checkpoint: Review and send workspace** from the command palette. Select folders and open files. If offered, separately approve the Git branch, abbreviated commit and modified names from the active built-in Git integration. Review the desktop preview within 15 minutes. For restore, select editor items in the desktop preview, then run **Checkpoint: Review and restore editors** within ten minutes. Review the files again before proceeding. Folders open in a new window when needed. Editors open in the window running the command. Cursor and scroll data are best effort for visible editors. Remove the copied folder and reload to uninstall.

The two integrations use length-prefixed JSON on standard input and output. Each message is limited to 950,000 input bytes and 1,000 items. Large tab sets should be split. No extension reads page contents, cookies, terminal history or source text for capture.
