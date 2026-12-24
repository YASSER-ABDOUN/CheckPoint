// Opt-in isolated native messaging test. No normal browser profile or production host registration.
import { chromium } from "playwright-core";
import { temp, db, stage, exe } from "./host-fixture.mjs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const name = "app.checkpoint.probe_" + randomUUID().replaceAll("-", "");
const ext = join(temp, "extension");
mkdirSync(ext);
const source = (file) => readFileSync(join("extensions/browser", file), "utf8");
const manifest = JSON.parse(source("manifest.json"));
// Pregrant optional permissions in the disposable copy to avoid an interactive permission prompt.
manifest.permissions.push(...manifest.optional_permissions);
delete manifest.optional_permissions;
manifest.background = { service_worker: "fixture.js" };
writeFileSync(join(ext, "manifest.json"), JSON.stringify(manifest));
writeFileSync(
  join(ext, "fixture.js"),
  "chrome.runtime.onInstalled.addListener(()=>{})",
);
writeFileSync(join(ext, "review.html"), source("review.html"));
writeFileSync(
  join(ext, "review.js"),
  source("review.js").replace("app.checkpoint.brave", name),
);
const ctx = await chromium.launchPersistentContext(join(temp, "profile"), {
  executablePath: join(
    process.env.ProgramFiles,
    "BraveSoftware",
    "Brave-Browser",
    "Application",
    "brave.exe",
  ),
  headless: true,
  env: { ...process.env, LOCALAPPDATA: temp },
  ignoreDefaultArgs: ["--disable-extensions"],
  args: [
    "--load-extension=" + ext,
    "--disable-extensions-except=" + ext,
    "--no-first-run",
    "--disable-background-networking",
    "--disable-sync",
  ],
});
try {
  const worker =
    ctx.serviceWorkers()[0] ||
    (await ctx.waitForEvent("serviceworker", { timeout: 15000 }));
  const origin = worker.url().replace("fixture.js", "");
  assert(await worker.evaluate(() => navigator.brave.isBrave()));
  stage("brave", origin);
  const file = join(temp, name + ".json");
  const key = "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\" + name;
  const reg = (...args) =>
    execFileSync("reg.exe", args, {
      stdio: "pipe",
      windowsHide: true,
    }).toString();
  const host = (path) =>
    writeFileSync(
      file,
      JSON.stringify({
        name,
        description: "Isolated Checkpoint test",
        path,
        type: "stdio",
        allowed_origins: [origin],
      }),
    );
  const guard = join(temp, "guard.exe");
  // Verify inheritance in a fixed-response probe before starting the real host.
  writeFileSync(
    join(temp, "guard.rs"),
    'fn main(){use std::io::{Read,Write};let mut len=[0;4];std::io::stdin().read_exact(&mut len).unwrap();let mut buf=vec![0;u32::from_le_bytes(len).min(256) as usize];std::io::stdin().read_exact(&mut buf).unwrap();if std::env::current_exe().unwrap().parent().unwrap()==std::path::Path::new(&std::env::var_os("LOCALAPPDATA").unwrap()){std::io::stdout().write_all(b"\\x04\\0\\0\\0true").unwrap()}}',
  );
  execFileSync("rustc", [join(temp, "guard.rs"), "-o", guard]);
  host(guard);
  let absent = false;
  try {
    reg("query", key);
  } catch (e) {
    absent = e.status === 1;
  }
  assert(absent);
  reg("add", key, "/ve", "/t", "REG_SZ", "/d", file);
  try {
    assert.equal(
      await worker.evaluate(
        (n) => chrome.runtime.sendNativeMessage(n, { op: "guard" }),
        name,
      ),
      true,
    );
    host(exe);
    await ctx.route("https://checkpoint-fixture.test/**", (route) =>
      route.fulfill({
        body: "<title>Fixture</title>",
        contentType: "text/html",
      }),
    );
    const tab = await ctx.newPage();
    await tab.goto("https://checkpoint-fixture.test/work?page=2");
    const page = await ctx.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(origin + "review.html");
    await page.click("#connect");
    await page.getByText("Connected", { exact: true }).waitFor();
    await page.click("#preview");
    const selected = page
      .locator("#items label")
      .filter({ hasText: "checkpoint-fixture.test" });
    await selected.locator("input").check();
    await page.click("#confirm");
    await page.getByText("Sent.", { exact: false }).waitFor();
    const channel = db
      .prepare("SELECT id FROM vault WHERE id LIKE 'brave-%'")
      .get().id;
    assert.equal(
      db
        .prepare("INSERT INTO vault SELECT ?,data FROM vault WHERE id=?")
        .run("out-" + channel, channel).changes,
      1,
    );
    await tab.close();
    await page.click("#restore");
    await selected.locator("input").check();
    const opened = ctx.waitForEvent("page", { timeout: 12000 });
    await page.click("#confirm");
    const restored = await opened;
    await restored.waitForURL("https://checkpoint-fixture.test/work", {
      timeout: 12000,
    });
    console.log(
      "Brave extension → isolated Checkpoint capture → synthetic mailbox → Brave window passed",
    );
  } finally {
    if (reg("query", key, "/ve").includes(file)) reg("delete", key, "/f");
  }
} finally {
  await ctx.close();
  db.close();
}
