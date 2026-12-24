# Checkpoint Assistant

Open Assistant from the sidebar, Help, Diagnostics, a failed restore, or Ctrl+K. Search in English, French or Arabic. Offline documentation search ranks versioned articles in src/knowledge.ts by title, terms and error codes. It works without a model, network, account or subscription. Expand an article and use its settings shortcut. Verify results in the app.

## Optional models

1. Open Settings → AI Assistant. Choose offline, Ollama or OpenAI. Privacy mode disables both online and loopback requests.
2. For [Ollama chat](https://docs.ollama.com/api/chat), start a trusted local service yourself and select the exact installed model name. The only endpoint is 127.0.0.1 on port 11434 at /api/chat. Checkpoint installs nothing. Review the local service’s own cloud and logging configuration.
3. For [OpenAI Chat Completions](https://platform.openai.com/docs/api-reference/chat/create), specify a compatible model and choose Set API key. Enter the API key in the native credential dialog’s password field. Never enter your Windows password. The desktop stores a user-protected DPAPI blob outside SQLite. Remove key deletes that blob. Requests can incur provider charges.
4. Apply or choose Test connection. This prepares an ordinary test question. Review the request and approve sending. A received response verifies that request only. No live provider was needed for development.
5. Review request shows the exact JSON body including instructions, question and up to two articles. The optional report includes the application version and up to 20 sanitized restore outcomes. The key travels only as a native authorization header to api.openai.com over HTTPS. Redirects are disabled. Cancel stops consuming the stream at the next I/O boundary. It cannot retract data already submitted.

Replies are plain text. The model has no tools. Session history retains at most ten recent exchanges in memory if enabled. Clear history removes the displayed history. It is never appended automatically to requests. Avoid typing private data in questions. A failed request leaves the local guide available. See [error codes](troubleshooting.md).
