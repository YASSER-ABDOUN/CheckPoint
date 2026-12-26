# Checkpoint Assistant

Use Show assistant to hide the button and panel, then Apply. Restore it from Settings → AI Assistant. Shortcut recording is under Shortcuts. For optional providers, Apply first. Test connection asks permission to fetch the provider's model catalog without sending a question or workspace data. Offline mode stays local. A catalog response cannot establish that a later answer will succeed. Provider errors, empty replies and interrupted streams are surfaced. Privacy mode cancels outstanding requests.


Click the small cube near the bottom corner or press Ctrl+Shift+A. The panel stays available across views. Escape minimizes it. Use the square to stop, X to close, the plus to start a conversation and History to clear it. Enter starts a search or prepares a request. Shift+Enter inserts a line. The shortcut setting uses key names like Ctrl+Shift+A. Avoid collisions with other shortcuts.

Offline mode searches bundled articles using keywords, synonyms, normalized Arabic, French accents, fuzzy matches and error codes. It works without internet, credentials or a model. Search for CP-205, Claude or browser integration. Article links take you to settings. The assistant cannot launch applications, run commands or edit your files.

## Optional models

In Settings → AI Assistant, select [Ollama](ollama.md) or OpenAI, supply a model name and Apply. OpenAI requires an API key through a native prompt. Keys stay outside the frontend. Remove the stored credential through the same panel. Model availability and provider billing are external to this preview.

Type a question. When desired enable Share context and choose 1–6 previous turns, limited to 3,000 characters. Optional reports contain version, platform capabilities, resource types, simple app names, outcome codes and timing. Read the exact outgoing body, including the help excerpts and approved context. Remove sensitive material before approving. Editing invalidates the preview. Cloud requests use the fixed OpenAI chat endpoint. There is no background provider fallback.

Conversations are held in memory. Session history optionally retains eight previous conversations, each with up to twenty turns. Restart or clear to forget history. Closing cancels active requests. Minimizing allows them to continue. Connection timeout is eight seconds, first response is adjustable from 30 to 300 seconds with a 90-second cloud cap. After the first text, idle limits are 30 seconds for cloud and 90 for local. The total limit is three times the initial allowance. A cancelled request cannot retract data already sent.
