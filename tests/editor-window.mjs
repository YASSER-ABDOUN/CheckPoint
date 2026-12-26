import vm from "node:vm";
import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const src = readFileSync("extensions/vscode/extension.js", "utf8");
const commands = {},
  opened = [],
  messages = [],
  folders = [];
let memory;
const file = {
  kind: "code",
  group: "2",
  path: "/sample/one.txt",
  name: "one",
  line: 2,
  column: 1,
  scroll: 1,
};
const delivery = {
  transfer: "fixture",
  expires: Date.now() + 600000,
  items: [{ kind: "code", group: "folder", path: "/sample" }, file],
  states: ["WaitingForCompanion", "WaitingForCompanion"],
};
const v = {
  workspace: {
    isTrusted: true,
    workspaceFolders: [],
    fs: { stat: async () => ({ type: 2 }) },
    openTextDocument: async (path) => {
      opened.push(path);
      return { validatePosition: (p) => p };
    },
  },
  window: {
    showQuickPick: async (rows) => rows,
    showTextDocument: async () => ({ revealRange() {} }),
    showInformationMessage() {},
    showWarningMessage() {},
    showErrorMessage() {
      assert.fail("editor error");
    },
  },
  commands: {
    executeCommand: async (type, dir) => {
      assert.equal(type, "vscode.openFolder");
      folders.push(dir);
    },
    registerCommand: (name, fn) => (commands[name] = fn),
  },
  Uri: { file: (path) => path },
  FileType: { Directory: 2 },
  Position: class {},
  Selection: class {},
  Range: class {},
  TextEditorRevealType: { AtTop: 0 },
};
const context = {
  globalState: {
    get: () => memory,
    update: async (k, t) => {
      memory = t;
    },
  },
  subscriptions: [],
};
const exchange = async (msg) => {
  messages.push(msg);
  if (msg.op === "restore") return structuredClone(delivery);
  if (msg.op === "begin") {
    assert.equal(delivery.states[msg.slot], "WaitingForCompanion");
    delivery.states[msg.slot] = "LaunchRequested";
  }
  if (msg.op === "ack") {
    assert.equal(delivery.states[msg.slot], "LaunchRequested");
    delivery.states[msg.slot] = msg.status;
  }
};
const exposed = {};
const resume = vm.runInNewContext(
  src.slice(src.indexOf("function valid")) + ";restore",
  { path: path.posix, exports: exposed, v, exchange },
);
exposed.activate(context);
await commands["checkpoint.restore"]();
assert.deepEqual(folders, ["/sample"]);
assert.deepEqual(opened, []);
assert.deepEqual(delivery.states, ["LaunchRequested", "WaitingForCompanion"]);
assert.ok(!JSON.stringify(memory).includes("/sample"));
v.workspace.workspaceFolders = [
  { uri: { scheme: "file", fsPath: "/sample-other" } },
];
await resume(context, true);
assert.deepEqual(opened, []);
v.workspace.workspaceFolders = [{ uri: { scheme: "file", fsPath: "/sample" } }];
await resume(context, true);
assert.deepEqual(opened, [file.path]);
assert.deepEqual(delivery.states, ["Confirmed", "Confirmed"]);
await resume(context, true);
assert.equal(opened.length, 1);
v.workspace.isTrusted = false;
const before = messages.length;
await commands["checkpoint.restore"]();
assert.equal(before, messages.length);
console.log(
  "Trusted editor handoff, directory boundaries, replay and untrusted window passed",
);
