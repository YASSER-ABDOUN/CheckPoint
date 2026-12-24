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
    const params = new URLSearchParams(location.search);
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
      theme: params.get("theme") || "dark",
      lang: params.get("lang") || "en",
      exclude: [],
      allow: [],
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
    if (params.has("lang")) {
      p.favorite = true;
      p.color = "#188075";
      lib.projects.push({
        ...p,
        id: "q",
        name: "Research",
        icon: "Briefcase",
        color: "#bc7444",
      });
      for (let n = 0; n < 10; n++)
        lib.saves.push({
          id: String(n),
          project: n % 3 ? "q" : "p",
          slot: n + 1,
          kind: n % 4 ? "manual" : "quick",
          created: Date.now() - 86400000,
          updated: Date.now() - 3600000 * (n + 1),
          details: {
            name: [
              "Release review",
              "Data collection",
              "Editor layout",
              "Shortlist",
              "Quarterly analysis",
            ][n % 5],
            notes: "Review measurements with the team.",
            task: "Initial measurements complete",
            next: "Check the latest build",
            tags: "",
            favorite: n === 2,
          },
          items: [
            { kind: "app", name: "Brave.exe", path: "C:\\Fixture\\Brave.exe" },
            { kind: "folder", name: "Research", path: "C:\\Fixture\\Research" },
            {
              kind: "code",
              name: "index.ts",
              path: "C:\\Fixture\\index.ts",
              line: 12,
            },
          ],
        });
    }
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      invoke: async (cmd, args) => {
        if (cmd !== "request") return 1;
        const r = args.request;
        if (r.op === "library") {
          const result = structuredClone(lib);
          result.total = result.saves.length;
          for (const save of result.saves)
            for (const item of save.items) item.path = "";
          return result;
        }
        if (r.op === "full")
          return structuredClone(lib.saves.find((s) => s.id === r.id));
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
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [1280, 720],
    [1024, 768],
  ])
    for (const theme of ["dark", "light"])
      for (const lang of ["en", "fr", "ar"]) {
        await page.setViewportSize({ width, height });
        await page.goto(
          "http://127.0.0.1:4175/?lang=" + lang + "&theme=" + theme,
        );
        await page.waitForSelector(".inspectBody h2");
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({
          path: ".tools/review-" + width + "-" + lang + "-" + theme + ".png",
        });
        const overflow = await page.evaluate(() =>
          [
            ...document.querySelectorAll(
              "aside,main,header,.collection,.inspectBody",
            ),
          ]
            .filter((e) => e.scrollWidth > e.clientWidth + 2)
            .map((e) => e.className),
        );
        assert.deepEqual(overflow, [], width + " " + lang + " " + overflow);
        if (lang === "en" && theme === "dark" && width === 1366) {
          await btn("Assistant");
          await page.locator(".helpdesk input").first().fill("Claude CP-203");
          await page.getByText(/CP-203 records/).waitFor();
          await page.screenshot({ path: ".tools/assistant.png" });
          await page.keyboard.press("Control+k");
          await page.locator("dialog input").first().fill("storg");
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("ArrowUp");
          await page.keyboard.press("Escape");
          await btn("All Checkpoints");
          await btn("Grid");
          await page.screenshot({ path: ".tools/grid.png" });
        }
      }
  assert.deepEqual(errors, []);
  console.log("Fixture UI smoke passed");
} finally {
  await browser.close();
  await server.close();
}
