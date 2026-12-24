const v = require("vscode");
const { spawn } = require("node:child_process");
const path = require("node:path");
function exchange(data) {
  const exe = v.workspace
    .getConfiguration("checkpoint")
    .inspect("executable")?.globalValue;
  if (
    !exe ||
    !/^[a-z]:\\/i.test(exe) ||
    path.basename(exe).toLowerCase() !== "checkpoint.exe"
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
    /^[a-z]:\\/i.test(file) &&
    !/[":]/.test(file.slice(2)) &&
    !/(^|[\\/])(\.env[^\\/]*|id_rsa|credentials|secrets?)([\\/.]|$)|\.(pem|pfx|key|exe|dll|lnk|cmd|bat|ps1|vbs|jscript|msi|url|scr|code-workspace)$/i.test(
      file,
    )
  );
}
async function gitInfo() {
  const ext = v.extensions.getExtension("vscode.git");
  if (!ext?.isActive) return "";
  const lines = [];
  for (const repo of ext.exports.getAPI(1).repositories) {
    const state = repo.state;
    lines.push(
      [
        path.basename(repo.rootUri.fsPath),
        state.HEAD?.name,
        state.HEAD?.commit?.slice(0, 12),
      ].join(" · "),
    );
    for (const c of [...state.indexChanges, ...state.workingTreeChanges])
      if (valid(c.uri.fsPath)) lines.push("M " + path.basename(c.uri.fsPath));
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
      !items.some((i) => i.path === cwd.fsPath)
    )
      items.push({
        kind: "code",
        group: "folder",
        name: "Terminal · " + path.basename(cwd.fsPath),
        path: cwd.fsPath,
      });
  }
  for (const g of v.window.tabGroups.all)
    for (const tab of g.tabs) {
      const uri = tab.input?.uri;
      if (uri?.scheme !== "file" || !valid(uri.fsPath)) continue;
      const editor = v.window.visibleTextEditors.find(
        (e) =>
          e.document.uri.toString() === uri.toString() &&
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
  const selected = await pick(
    items,
    "Save edits first. Checkpoint sends file references only.",
  );
  if (!selected?.length) return;
  const git = await gitInfo();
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
async function restore() {
  const data = await exchange({ op: "restore" });
  const list = await pick(
    data.items.filter((i) => valid(i.path)),
    "Choose trusted local files and folders to reopen",
  );
  if (!list?.length) return;
  let failed = 0;
  for (const i of list.sort((a, b) => Number(a.active) - Number(b.active))) {
    try {
      const uri = v.Uri.file(i.path);
      if (i.group === "folder") {
        if (!v.workspace.workspaceFolders?.some((f) => f.uri.fsPath === i.path))
          await v.commands.executeCommand("vscode.openFolder", uri, {
            forceNewWindow: true,
          });
        continue;
      }
      const doc = await v.workspace.openTextDocument(uri);
      const editor = await v.window.showTextDocument(doc, {
        preview: false,
        viewColumn: Math.min(9, Math.max(1, Number(i.group) || 1)),
      });
      const cursor = doc.validatePosition(new v.Position(i.line, i.column));
      editor.selection = new v.Selection(cursor, cursor);
      const pos = doc.validatePosition(new v.Position(i.scroll, 0));
      editor.revealRange(new v.Range(pos, pos), v.TextEditorRevealType.AtTop);
    } catch {
      failed++;
    }
  }
  if (failed)
    v.window.showWarningMessage(failed + " references were unavailable.");
}
exports.activate = (context) => {
  for (const [name, fn] of Object.entries({ capture, restore }))
    context.subscriptions.push(
      v.commands.registerCommand("checkpoint." + name, async () => {
        try {
          if (v.workspace.isTrusted) await fn();
        } catch {
          v.window.showErrorMessage(
            "Check the Checkpoint executable path, editor capture permission and message size.",
          );
        }
      }),
    );
};
