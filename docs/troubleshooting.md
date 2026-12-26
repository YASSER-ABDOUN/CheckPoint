# Troubleshooting

- **Settings changed** means another operation updated the stored preferences. Choose Revert to reload them and apply your edit again.
- **Safety save failed** means restore stopped before launching the selection. Check the named project, capture approval and matching resources.
- **Transfer expired** requires a fresh request. First check whether a browser or editor already opened some items.
- **Partial layout** means at least one placement or resource was only partly verified. Review the original selection and individual attempts before retrying.
- **Backup failures** appear in Storage and Diagnostics. Check available space and permissions on the account data directory, then wait for the retry shown.


Start with Settings → Diagnostics → Run diagnostics. Copy the sanitized report only after reviewing it. Keep any screenshot of the restore dialog private. That dialog can contain local paths and notes.

| Symptom | Meaning and next step |
| --- | --- |
| Application updated or requires approval | The saved hash differs or the old record lacks approval. A Brave update can change the image. Choose Review changes, verify both publishers, paths and hashes independently. Choose an open window or Locate for moved installs. Approve only a trusted source. Use once avoids editing the checkpoint. |
| CP-101 or CP-102 | A record or database integrity check failed. Keep the affected library and review an intact backup in a clean library. |
| CP-203 | Windows rejected activation. Read the operation, numeric code and OS text beside the affected app. Try opening Claude yourself, check its installation and re-link its visible window. A specific Claude cause cannot be inferred from the old generic failure. |
| CP-204 | No matching visible window within the configured wait. Inspect the tray and existing desktop first. Increase timeout for slow programs. A retry could create duplicates. |
| CP-205 | A matching window was detected, but placement was unconfirmed. Try adapt, current monitor or no positioning. |
| Missing or disconnected | Reconnect the original drive and check the path. Locate the correct file or folder. Skip unresolved resources. Protected checkpoints allow temporary repairs. |
| Transfer expired or pending | Check Capture permissions. Re-register the matching extension after moving the app. Use Test connection and verify the correct profile. Complete or let the previous request expire. |
| CP-301 | No eligible automatic resources matched. Check roots, exact executable names, categories and exclusions. A fresh companion capture may be needed. |
| CP-302 or CP-303 | Check write permissions and free disk space. Review automation and backup intervals. Retry a guided save or local backup. |
| CP-401 to CP-406 | Check provider reachability, key, rate limit, model name, consent timeout or interrupted stream, respectively. Offline help remains available. |
| Blank window or no startup | Verify Evergreen WebView2, the x64 architecture and the adjacent WebView2Loader.dll. Keep the data folder intact. |

A Restore action records full completion only for a completely confirmed batch. Review applications, documents and companion requests separately. Cancellation stops remaining work. It leaves applications already opened running.

## 0.3.0 checks

- Empty capture or no automatic save. Link a project folder or app first. Review global and project exclusions, approvals, privacy and pause. Select the project in Auto save and inspect last attempt, success, last change, next run and the last failure. An unchanged capture need not create a new record. Failed runs use short retries before returning to the configured interval.
- Partial result. Inspect Attempts, activation method, timing and OS error. Retry failed resources, resume cancelled work or review unconfirmed items separately. Check whether the application already opened. For CP-205 try increasing the placement check in Appearance. Revit may enforce a minimum size or its own startup layout.
- Waiting for companion. Use the matching browser and profile or run the editor restore command. A recent handshake, a usable capture and a ten-minute transfer are distinct. Re-open the review page for unclaimed resources. Re-register after moving the desktop executable. A transfer interrupted during execution needs manual review.
- Missing keyring. Unlock the original Secret Service collection or Keychain before starting. Keep your existing database and key store intact. On a new OS use a portable archive.
- If the panels appear opaque, open Settings → Appearance, choose Glass Dark or Glass Light, enable Transparency, turn off Performance mode and lower opacity from 100%. Select Apply. System accessibility settings and webview support can also force solid panels.
- Graphics stutter. Enable Performance mode or a solid theme. Reduce blur, lower zoom or collapse the sidebar. For provider timeouts see [assistant settings](assistant.md).
