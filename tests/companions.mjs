// Integration fixture only. Never opens the interactive profile's database or browser.
import { DatabaseSync } from "node:sqlite";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
mkdirSync(".tools", { recursive: true });
const temp = mkdtempSync(resolve(".tools/host-"));
const exe = resolve("src-tauri/target/release/checkpoint.exe");
const origin = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/";
function exchange(source, data) {
  const input = Buffer.from(JSON.stringify(data));
  const len = Buffer.alloc(4);
  len.writeUInt32LE(input.length);
  const r = spawnSync(exe, [source], {
    env: { ...process.env, LOCALAPPDATA: temp },
    input: Buffer.concat([len, input]),
    timeout: 10000,
    windowsHide: true,
  });
  assert.equal(r.status, 0);
  if (!r.stdout.length) return null;
  assert.equal(r.stdout.readUInt32LE(), r.stdout.length - 4);
  return JSON.parse(r.stdout.subarray(4));
}
assert.equal(exchange(origin, { op: "restore" }), null);
const db = new DatabaseSync(
  join(temp, "app.checkpoint.local/checkpoint.sqlite"),
);
function stage(key, value) {
  const script =
    "Add-Type -AssemblyName System.Security; $plain=[Convert]::FromBase64String([Console]::In.ReadToEnd()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::Protect($plain,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))";
  const p = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      windowsHide: true,
      encoding: "utf8",
      input: Buffer.from(JSON.stringify(value)).toString("base64"),
    },
  );
  assert.equal(p.status, 0);
  db.prepare("INSERT OR REPLACE INTO vault VALUES (?,?)").run(
    key,
    Buffer.from(p.stdout.trim(), "base64"),
  );
}
stage("prefs", { skip: [], exclude: ["excluded.test"] });
stage("chrome", origin);
for (const [source, item] of [
  [
    origin,
    {
      kind: "tab",
      path: "https://example.test/",
      name: "Fixture",
      pinned: true,
      group: "5|unit",
      window: 3,
    },
  ],
  [
    "--checkpoint-vscode",
    {
      kind: "code",
      path: "C:\\fixture\\example.rs",
      name: "example.rs",
      line: 12,
      column: 3,
      group: "1",
    },
  ],
]) {
  const items = [item];
  assert.equal(exchange(source, { op: "capture", items }).op, "ok");
  const blob = db
    .prepare("SELECT data FROM vault WHERE id=?")
    .get(item.kind).data;
  assert(!Buffer.from(blob).includes(item.name));
  stage("out-" + item.kind, { op: "restore", items, time: Date.now() });
  const result = exchange(source, { op: "restore" }).items[0];
  for (const [k, v] of Object.entries(item)) assert.equal(result[k], v);
  assert.deepEqual(exchange(source, { op: "restore" }).items, []);
}
assert.equal(
  exchange(origin, {
    op: "capture",
    items: [{ kind: "tab", path: "https://example.test/?token=x" }],
  }),
  null,
);
assert.equal(
  exchange(origin, {
    op: "capture",
    items: [{ kind: "app", path: "C:\\test.exe" }],
  }),
  null,
);
db.close();
console.log("Native browser and VS Code protocols passed");
