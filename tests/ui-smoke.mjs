import { chromium } from "playwright-core";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4175, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const p = {
      id: "p",
      name: "Workspace",
      slots: 10,
      skip: [],
      auto: 0,
      color: "#867aff",
      icon: "Layers",
    };
    const prefs = {
      theme: "dark",
      lang: "en",
      accent: "#8476fa",
      onboarded: true,
      skip: [],
      shortcuts: [
        "Ctrl+Shift+S",
        "Ctrl+Alt+S",
        "Ctrl+Shift+R",
        "Ctrl+K",
        "Ctrl+F",
        "Ctrl+N",
      ],
    };
    const lib = { prefs, projects: [p], saves: [], events: [], bytes: 0 };
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      invoke: async (cmd, args) => {
        if (cmd !== "request") return 1;
        const r = args.request;
        if (r.op === "library") return structuredClone(lib);
        if (r.op === "scan")
          return {
            items: [{ kind: "folder", name: "Fixture", path: "C:/fixture" }],
            git: "",
          };
        if (r.op === "create") {
          const id = String(lib.saves.length + 1);
          lib.saves.unshift({
            ...r.save,
            id,
            slot: +id,
            created: Date.now(),
            updated: Date.now(),
          });
          return id;
        }
        if (r.op === "preferences") {
          lib.prefs = r.prefs;
          return;
        }
        if (r.op === "preview") return [{ ok: true, msg: "Ready" }];
        throw Error(r.op);
      },
    };
  });
  await page.goto("http://127.0.0.1:4175");
  page.setDefaultTimeout(10000);
  const btn = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.getByText("Continue working").waitFor();
  await page.keyboard.press("Control+Shift+s");
  await page.getByText("Fixture", { exact: true }).waitFor();
  await btn("Next · 1");
  await page
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Project outline");
  await btn("Save");
  await page.getByText("Checkpoint saved successfully").waitFor();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.screenshot({ path: ".tools/home.png" });
  await btn("Restore");
  await page.getByText("Restore preview").waitFor();
  await page.keyboard.press("Escape");
  await btn("Workspace");
  assert.equal(await page.getByText("Save workspace here").count(), 9);
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await btn("Settings");
  await page.getByLabel("Language").selectOption("ar");
  await btn("Apply");
  await page.waitForFunction(() => document.documentElement.dir === "rtl");
  await page.setViewportSize({ width: 900, height: 600 });
  await page.screenshot({ path: ".tools/rtl.png" });
  assert.deepEqual(errors, []);
  console.log("Fixture UI smoke passed");
} finally {
  await browser.close();
  await server.close();
}
