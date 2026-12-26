const v = require("vscode");
const { spawn } = require("node:child_process");
const path = require("node:path");
function exchange(data) {
  const exe = v.workspace
    .getConfiguration("checkpoint")
    .inspect("executable")?.globalValue;
  if (
    !exe ||
    !path.isAbsolute(exe) ||
    exe.startsWith("\\\\") ||
    path.basename(exe).toLowerCase() !==
      (process.platform === "win32" ? "checkpoint.exe" : "checkpoint")
  )
    throw Error();
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ["--checkpoint-vscode"], {
      shell: false,
      windowsHide: true,
      timeout: 20000,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const bytes = Buffer.from(JSON.stringify(data)),
      len = Buffer.alloc(4);
    len.writeUInt32LE(bytes.length);
    let response = Buffer.alloc(0);
    child.on("error", reject);
    child.stdin.on("error", reject);
    child.stdout.on("data", (chunk) => {
      if (response.length < 1000000)
        response = Buffer.concat([response, chunk]);
    });
    child.on("close", () => {
      try {
        if (response.readUInt32LE() !== response.length - 4) throw Error();
        resolve(JSON.parse(response.subarray(4)));
      } catch {
        reject(Error());
      }
    });
    child.stdin.end(Buffer.concat([len, bytes]));
  });
}
function valid(file) {
  return (
    path.isAbsolute(file) &&
    !file.startsWith("\\\\") &&
    !/[":]/.test(file.slice(2)) &&
    !/(^|[\\/])(\.env[^\\/]*|id_rsa|credentials|secrets?)([\\/.]|$)|\.(pem|pfx|key|exe|dll|lnk|cmd|bat|ps1|vbs|jscript|msi|url|scr|code-workspace)$/i.test(
      file,
    )
  );
}
function belongs(root, file) {
  const rel = path.relative(root, file);
  return (
    !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep)
  );
}
function samePath(a, b) {
  return path.relative(a, b) === "";
}
function folderFor(items, item) {
  return items
    .filter((f) => f.group === "folder" && belongs(f.path, item.path))
    .sort((a, b) => b.path.length - a.path.length)[0];
}
function here(folder) {
  return v.workspace.workspaceFolders?.some(
    (f) => f.uri.scheme === "file" && samePath(f.uri.fsPath, folder.path),
  );
}
async function gitInfo(selected) {
  const ext = v.extensions.getExtension("vscode.git");
  if (!ext?.isActive) return "";
  const lines = [];
  const repos = [...ext.exports.getAPI(1).repositories].sort(
    (a, b) => b.rootUri.fsPath.length - a.rootUri.fsPath.length,
  );
  const owner = (file) => repos.find((r) => belongs(r.rootUri.fsPath, file));
  for (const repo of repos) {
    const chosen = selected.filter((i) => owner(i.path) === repo);
    if (!chosen.length) continue;
    const state = repo.state;
    lines.push(
      [
        path.basename(repo.rootUri.fsPath),
        state.HEAD?.name,
        state.HEAD?.commit?.slice(0, 12),
      ].join(" · "),
    );
    for (const c of [...state.indexChanges, ...state.workingTreeChanges])
      if (
        valid(c.uri.fsPath) &&
        owner(c.uri.fsPath) === repo &&
        chosen.some((i) =>
          i.group === "folder"
            ? belongs(i.path, c.uri.fsPath)
            : samePath(i.path, c.uri.fsPath),
        )
      )
        lines.push("M " + path.basename(c.uri.fsPath));
  }
  return lines.join("\n").slice(0, 5000);
}
async function pick(items, title) {
  const rows = items.map((i) => ({
    label: i.name,
    description: i.path,
    item: i,
  }));
  return (
    await v.window.showQuickPick(rows, {
      title,
      canPickMany: true,
      ignoreFocusOut: true,
    })
  )?.map((x) => x.item);
}
async function capture() {
  const items = [];
  for (const f of v.workspace.workspaceFolders || [])
    if (f.uri.scheme === "file" && valid(f.uri.fsPath))
      items.push({
        kind: "code",
        group: "folder",
        name: f.name,
        path: f.uri.fsPath,
      });
  // VS Code supplies the current directory through shell integration.
  // Never read shell history or issue terminal commands.
  for (const terminal of v.window.terminals) {
    const cwd = terminal.shellIntegration?.cwd;
    if (
      cwd?.scheme === "file" &&
      valid(cwd.fsPath) &&
      !items.some((i) => samePath(i.path, cwd.fsPath))
    )
      items.push({
        kind: "code",
        group: "folder",
        name: "Terminal · " + path.basename(cwd.fsPath),
        path: cwd.fsPath,
      });
  }
  let unsupported = 0;
  for (const g of v.window.tabGroups.all)
    for (const tab of g.tabs) {
      const uri = tab.input?.uri;
      if (
        !(tab.input instanceof v.TabInputText) ||
        uri?.scheme !== "file" ||
        !valid(uri.fsPath)
      ) {
        unsupported++;
        continue;
      }
      const editor = v.window.visibleTextEditors.find(
        (e) =>
          e.document.uri.scheme === "file" &&
          samePath(e.document.uri.fsPath, uri.fsPath) &&
          e.viewColumn === g.viewColumn,
      );
      items.push({
        kind: "code",
        name: path.basename(uri.fsPath),
        path: uri.fsPath,
        group: String(g.viewColumn),
        active: !!editor && editor === v.window.activeTextEditor,
        line: editor?.selection.active.line || 0,
        column: editor?.selection.active.character || 0,
        scroll: editor?.visibleRanges[0]?.start.line || 0,
      });
    }
  if (unsupported)
    v.window.showWarningMessage(
      unsupported +
        " tabs omitted. Untitled, notebook, diff, virtual and restricted files cannot be captured.",
    );
  const selected = await pick(
    items,
    "Save edits first. Checkpoint sends file references only.",
  );
  if (!selected?.length) return;
  const git = await gitInfo(selected);
  const include =
    git &&
    (await v.window.showInformationMessage(
      "Include Git branches, commit IDs and modified file names?",
      { modal: true, detail: git },
      "Include",
      "Skip",
    ));
  if (git && !include) return;
  await exchange({
    op: "capture",
    items: selected,
    git: include === "Include" ? git : "",
  });
  v.window.showInformationMessage(
    "Sent to Checkpoint. Refresh the capture preview.",
  );
}
// Only opaque transfer and slot identifiers cross the window boundary.
const ticketKey = "checkpoint.handoff";
async function restore(context, resume = false) {
  let ticket = context.globalState.get(ticketKey);
  if (resume && (!ticket || ticket.expires < Date.now())) return;
  const data = await exchange({ op: "restore" });
  if (!v.workspace.isTrusted) return;
  if (ticket?.transfer !== data.transfer || ticket?.expires < Date.now())
    ticket = undefined;
  const allowed = data.items.filter(
    (i, n) =>
      valid(i.path) &&
      (data.states[n] === "WaitingForCompanion" ||
        (data.states[n] === "LaunchRequested" &&
          i.group === "folder" &&
          here(i))),
  );
  const list = resume
    ? allowed.filter((i) => {
        const root = folderFor(data.items, i);
        return (
          root && here(root) && ticket?.slots.includes(data.items.indexOf(i))
        );
      })
    : await pick(allowed, "Choose trusted local files and folders to reopen");
  if (!list?.length) return;
  const remote = list.filter((i) => i.group === "folder" && !here(i));
  if (remote.length)
    await context.globalState.update(ticketKey, {
      expires: data.expires,
      transfer: data.transfer,
      slots: [
        ...new Set([
          ...(ticket?.slots || []),
          ...list
            .filter((i) => remote.includes(folderFor(data.items, i)))
            .map((i) => data.items.indexOf(i)),
        ]),
      ],
    });
  let failed = 0,
    waiting = 0;
  for (const item of list.sort(
    (a, b) => Number(!!a.active) - Number(!!b.active),
  )) {
    if (!v.workspace.isTrusted) return;
    const slot = data.items.indexOf(item),
      fields = { slot, transfer: data.transfer };
    const root = folderFor(data.items, item);
    if (item.group !== "folder" && root && !here(root)) {
      waiting++;
      continue;
    }
    const uri = v.Uri.file(item.path);
    if (data.states[slot] !== "LaunchRequested")
      await exchange({ op: "begin", ...fields });
    let status = "Failed";
    try {
      if (item.group === "folder") {
        if (!here(item)) {
          if ((await v.workspace.fs.stat(uri)).type !== v.FileType.Directory)
            throw Error();
          await v.commands.executeCommand("vscode.openFolder", uri, {
            forceNewWindow: true,
          });
          waiting++;
          continue;
        }
      } else {
        const doc = await v.workspace.openTextDocument(uri);
        if (!v.workspace.isTrusted || (root && !here(root))) throw Error();
        const editor = await v.window.showTextDocument(doc, {
          preview: false,
          viewColumn: Math.min(9, Math.max(1, Number(item.group) || 1)),
        });
        status = "PartiallyRestored";
        const cursor = doc.validatePosition(
          new v.Position(item.line, item.column),
        );
        editor.selection = new v.Selection(cursor, cursor);
        const pos = doc.validatePosition(new v.Position(item.scroll, 0));
        editor.revealRange(new v.Range(pos, pos), v.TextEditorRevealType.AtTop);
      }
      status = "Confirmed";
    } catch {
      failed++;
    }
    await exchange({ op: "ack", ...fields, status });
  }
  if (waiting)
    v.window.showInformationMessage(
      "Waiting for the target workspace. If needed, run Checkpoint: Review and restore editors in that window.",
    );
  if (failed) v.window.showWarningMessage(failed + " references need review.");
}
exports.activate = (context) => {
  if (v.workspace.isTrusted && v.workspace.workspaceFolders?.length)
    void restore(context, true).catch(() => undefined);
  for (const [name, fn] of Object.entries({ capture, restore }))
    context.subscriptions.push(
      v.commands.registerCommand("checkpoint." + name, async () => {
        try {
          if (v.workspace.isTrusted) await fn(context);
        } catch {
          v.window.showErrorMessage(
            "Check the Checkpoint executable path, editor capture permission and message size.",
          );
        }
      }),
    );
};
