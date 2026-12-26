import vm from "node:vm";
import path from "node:path";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const src = readFileSync("extensions/vscode/extension.js", "utf8");
const repo = (p, name) => ({
  rootUri: { fsPath: p },
  state: {
    HEAD: { name },
    indexChanges: ["mine.rs", "other.rs"].map((f) => ({
      uri: { fsPath: p + "/" + f },
    })),
    workingTreeChanges: [],
  },
});
const repositories = [
  repo("/dev", "parent"),
  repo("/dev/app", "selected"),
  repo("/dev/app-two", "excluded"),
];
const v = {
  extensions: {
    getExtension: () => ({
      isActive: true,
      exports: { getAPI: () => ({ repositories }) },
    }),
  },
};
const git = vm.runInNewContext(
  src.slice(src.indexOf("function valid"), src.indexOf("async function pick")) +
    ";gitInfo",
  { v, path: path.posix },
);
const text = await git([{ path: "/dev/app/mine.rs" }]);
assert.match(text, /selected/);
assert.match(text, /mine.rs/);
assert.doesNotMatch(text, /excluded|other.rs|parent/);
assert.equal(await git([{ path: "/tmp/notes" }]), "");
assert.match(await git([{ path: "/dev/app", group: "folder" }]), /other.rs/);
for (const [adapter, root, sub, other] of [
  [path.win32, "C:/Dev", "c:/dev/app.rs", "D:/Dev/app.rs"],
  [path.posix, "/Dev", "/Dev/app.rs", "/dev/app.rs"],
]) {
  const { samePath, belongs, folderFor } = vm.runInNewContext(
    src.slice(
      src.indexOf("function belongs"),
      src.indexOf("async function gitInfo"),
    ) + ";({samePath,belongs,folderFor})",
    { path: adapter },
  );
  assert.ok(samePath(root, root + "/."));
  assert.ok(belongs(root, sub));
  assert.ok(!belongs(root, other));
  assert.ok(!belongs(root, root + "-copy/file"));
  const f = { group: "folder", path: root };
  assert.equal(folderFor([f], { path: sub }), f);
}
