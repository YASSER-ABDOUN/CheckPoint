// Integration fixture only. Never opens the interactive profile's database or browser.
import { DatabaseSync } from "node:sqlite";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
mkdirSync(".tools", { recursive: true });
export const temp = mkdtempSync(resolve(".tools/host-"));
export const exe = resolve("src-tauri/target/release/checkpoint.exe");
export const origin = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/";
export function exchange(source, data) {
  if (source === origin)
    data = {
      browser: "chrome",
      profile: "12345678-0000-4000-8000-000000000000",
      ...data,
    };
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
export const db = new DatabaseSync(
  join(temp, "app.checkpoint.local/checkpoint.sqlite"),
);
export function stage(key, value) {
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
