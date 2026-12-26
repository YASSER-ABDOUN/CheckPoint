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
    if (params.has("lowPower"))
      Object.defineProperty(navigator, "hardwareConcurrency", { value: 2 });
    const p = {
      id: "p",
      name: "Workspace",
      updated: Date.now(),
      slots: 10,
      skip: [],
      auto: 0,
      color: "#867aff",
      icon: "Layers",
    };
    const prefs = {
      theme: params.get("theme") || "dark",
      lang: params.get("lang") || "en",
      reduced: params.has("stress"),
      material: !params.has("stress"),
      collapsed: params.has("stress"),
      ai: params.has("ai") ? "ollama" : "offline",
      model: "test",
      exclude: [],
      allow: [],
      accent: "#8476fa",
      onboarded: !params.has("welcome"),
      performance: params.has("performance"),
      blur: params.has("noBlur") ? 0 : 20,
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
      if (params.has("stress")) p.name = "A long project name ".repeat(10);
      for (let n = 0; n < (params.has("stress") ? 1000 : 10); n++)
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
          if (params.has("stress")) {
            result.saves = result.saves.slice(0, 40);
            result.capabilities = { os: "windows", session: "Win32" };
          }
          for (const save of result.saves)
            for (const item of save.items) item.path = "";
          return result;
        }
        if (r.op === "query")
          return lib.saves
            .slice(0, r.criteria.page === "Home" ? 12 : 1000)
            .map((s) => [s.id, s.updated]);
        if (r.op === "selected")
          return lib.saves.filter((s) => r.ids.includes(s.id));
        if (r.op === "prepare") {
          await new Promise((resolve) => setTimeout(resolve, 160));
          return { token: "single", body: r.text, provider: "ollama" };
        }
        if (r.op === "sendQuestion") {
          await new Promise((resolve) => setTimeout(resolve, 500));
          return "obsolete result";
        }
        if (r.op === "stopAnswer") return;
        if (r.op === "full")
          return structuredClone(lib.saves.find((s) => s.id === r.id));
        if (r.op === "backups") return [];
        if (r.op === "storage")
          return {
            database: 1024,
            migrations: 2048,
            scheduled: 4096,
            rows: [["manual", 2, 512]],
            history: [1, 256],
            timer: { attempt: 0, success: 0, next: 0, retry: 0, failures: 0 },
          };
        if (r.op === "scan")
          return {
            owned: [0],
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
  const cdp = await page.context().newCDPSession(page);
  const media = (transparency = "no-preference", forced = "none") =>
    cdp.send("Emulation.setEmulatedMedia", {
      features: [
        { name: "prefers-reduced-transparency", value: transparency },
        { name: "forced-colors", value: forced },
      ],
    });
  await media();
  async function checkMaterial(selectors, glass = true) {
    const problems = await page.evaluate(
      ({ selectors, glass }) => {
        const failures = [];
        const wallpaper = getComputedStyle(
          document.getElementById("root"),
        ).backgroundImage;
        if ((wallpaper !== "none") !== glass) failures.push("wallpaper");
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { willReadFrequently: true });
        for (const selector of selectors) {
          const element = document.querySelector(selector);
          if (!element) {
            failures.push(selector + " missing");
            continue;
          }
          const style = getComputedStyle(element);
          context.clearRect(0, 0, 1, 1);
          context.fillStyle = style.backgroundColor;
          context.fillRect(0, 0, 1, 1);
          const alpha = context.getImageData(0, 0, 1, 1).data[3];
          if (
            glass
              ? !style.backdropFilter.includes("blur(") ||
                alpha === 0 ||
                alpha === 255
              : style.backdropFilter !== "none" || alpha !== 255
          ) {
            failures.push([
              selector,
              style.backgroundColor,
              style.backdropFilter,
            ]);
          }
        }
        return failures;
      },
      { selectors, glass },
    );
    assert.deepEqual(
      problems,
      [],
      "Unexpected material on " + selectors.join(", "),
    );
  }
  const shell = ["aside", "main > header", ".collection", ".assistantToggle"];
  await page.goto("http://127.0.0.1:4175/?welcome");
  await page.locator("dialog[open]").waitFor();
  await page.waitForFunction(() => document.documentElement.dataset.material);
  await checkMaterial(["dialog", ".head", ".foot"]);
  page.setDefaultTimeout(10000);
  const btn = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto("http://127.0.0.1:4175/?lang=en");
  await btn("Settings");
  await btn("Storage");
  await page.getByText(/Measured files.*7.0 KiB/).waitFor();
  const phrase = page.getByLabel("Passphrase", { exact: true });
  const confirmPhrase = page.getByLabel("Confirm passphrase", { exact: true });
  const backupButton = page.getByRole("button", {
    name: "Export portable backup",
  });
  await phrase.fill("م".repeat(6));
  assert.equal(await backupButton.isDisabled(), true);
  assert.equal(
    await page
      .getByRole("button", { name: "Review portable backup" })
      .isEnabled(),
    true,
  );
  await confirmPhrase.fill("é".repeat(6));
  assert.equal(await backupButton.isDisabled(), true);
  await confirmPhrase.fill("م".repeat(6));
  assert.equal(await backupButton.isEnabled(), true);
  await btn("AI Assistant");
  const floating = page.getByRole("checkbox", { name: "Show assistant" });
  await floating.uncheck();
  await btn("Revert");
  assert.equal(await floating.isChecked(), true);
  await floating.uncheck();
  await btn("Apply");
  await page.locator(".assistantToggle").waitFor({ state: "detached" });
  await page.keyboard.press("Control+Shift+a");
  assert.equal(await page.locator(".helpdesk").count(), 0);
  await page.goto("http://127.0.0.1:4175/?lang=en&theme=system");
  await page.waitForSelector(".inspectBody h2");
  await checkMaterial(shell);
  await media("reduce");
  await checkMaterial(shell, false);
  await media("no-preference", "active");
  await checkMaterial(shell, false);
  await media();
  await checkMaterial(shell);
  for (const route of ["Projects", "Timeline", "Archived"]) {
    await btn(route);
    await checkMaterial([".content"]);
  }
  await page.goto("http://127.0.0.1:4175/?lang=en&performance");
  await page.waitForSelector(".inspectBody h2");
  await checkMaterial(shell, false);
  await page.goto("http://127.0.0.1:4175/?lang=en&lowPower");
  await page.waitForSelector(".inspectBody h2");
  await checkMaterial(shell);
  assert.match(
    await page
      .locator("aside")
      .evaluate((el) => getComputedStyle(el).backdropFilter),
    /blur\(8px\)/,
  );
  await page.goto("http://127.0.0.1:4175/?lang=en&noBlur");
  await btn("Assistant");
  await page.waitForSelector(".helpdesk");
  assert.match(
    await page
      .locator(".helpdesk")
      .evaluate((el) => getComputedStyle(el).backdropFilter),
    /blur\(0px\)/,
  );
  await page.goto("http://127.0.0.1:4175");
  await page.getByText("Continue working").waitFor();
  await page.keyboard.press("Control+Shift+s");
  await page.getByText("Fixture", { exact: true }).waitFor();
  await checkMaterial(["dialog", ".head", ".foot"]);
  await page.screenshot({
    path: ".tools/glass-capture.png",
    animations: "disabled",
  });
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
  await checkMaterial(["dialog"]);
  await page.screenshot({
    path: ".tools/glass-restore.png",
    animations: "disabled",
  });
  await page.keyboard.press("Escape");
  await btn("Workspace");
  assert.equal(await page.getByText("Save workspace here").count(), 9);
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await btn("Settings");
  await btn("Appearance");
  await checkMaterial([".settings nav", ".settings section"]);
  await page.screenshot({ path: ".tools/glass-settings.png" });
  await page.setViewportSize({ width: 840, height: 560 });
  const controlsClear = await page.evaluate(() => {
    const assistant = document
      .querySelector(".assistantToggle")
      .getBoundingClientRect();
    return [...document.querySelectorAll(".settings output")].every(
      (output) => output.getBoundingClientRect().right <= assistant.left,
    );
  });
  assert.ok(controlsClear, "Assistant overlaps the appearance values");
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole("radio", { name: "Solid Light" }).check();
  await btn("Apply");
  await page.waitForFunction(
    () => document.documentElement.dataset.material === "solid",
  );
  await checkMaterial([".settings nav", ".settings section"], false);
  await page.getByRole("radio", { name: "Glass Dark" }).check();
  await btn("Apply");
  await page.waitForFunction(
    () => document.documentElement.dataset.material === "glass",
  );
  await checkMaterial([".settings nav", ".settings section", ".toast"]);
  await btn("General");
  await page.getByLabel("Language").selectOption("ar");
  await btn("Apply");
  await page.waitForFunction(() => document.documentElement.dir === "rtl");
  await page.setViewportSize({ width: 900, height: 600 });
  await page.screenshot({ path: ".tools/rtl.png" });
  for (const [width, height] of [
    [1366, 768],
    [1920, 1080],
    [1440, 900],
    [2560, 1440],
    [1280, 720],
    [1024, 768],
    [900, 600],
    [840, 560],
  ])
    for (const theme of ["dark", "light", "Solid Dark", "Solid Light"])
      for (const lang of ["en", "fr", "ar"]) {
        await page.setViewportSize({ width, height });
        await page.goto(
          "http://127.0.0.1:4175/?lang=" + lang + "&theme=" + theme,
        );
        await page.waitForSelector(".inspectBody h2");
        await page.evaluate(() => document.fonts.ready);
        assert.ok(
          await page
            .locator(".home .collection h2")
            .first()
            .evaluate(
              (e) =>
                e.scrollWidth <= e.clientWidth + 2 &&
                e.clientHeight < parseFloat(getComputedStyle(e).fontSize) * 1.9,
            ),
          "Wrapped or clipped home heading " + width + " " + lang,
        );
        await checkMaterial(
          [...shell, ".inspector"],
          !theme.startsWith("Solid"),
        );
        await page.screenshot({
          path: ".tools/review-" + width + "-" + lang + "-" + theme + ".png",
        });
        if (
          width === 1366 &&
          lang === "en" &&
          ["dark", "Solid Dark"].includes(theme)
        ) {
          const elapsed = await page.evaluate(async () => {
            const panel = document.querySelector(".collection");
            const max = panel.scrollHeight - panel.clientHeight;
            const times = [];
            for (let n = 0; n < 31; n++) {
              panel.scrollTop = (max * n) / 30;
              times.push(await new Promise(requestAnimationFrame));
            }
            panel.scrollTop = 0;
            return {
              frames: 30,
              elapsed: times.at(-1) - times[0],
              scroll: max,
              material: document.documentElement.dataset.material,
            };
          });
          console.log("Synthetic scroll", theme, JSON.stringify(elapsed));
        }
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
        if (theme === "light" && width === 1024) {
          await page.locator("aside nav button").nth(2).click();
          await page
            .locator(".collection > .row:first-child > button")
            .first()
            .click();
          const firstMenu = page.locator(".tiles .menu > button").first();
          await firstMenu.click();
          await checkMaterial([".popover"]);
          assert.ok(
            await page.locator(".popover").evaluate((menu) => {
              const bounds = menu
                .closest(".collection")
                .getBoundingClientRect();
              const rect = menu.getBoundingClientRect();
              return (
                rect.left >= bounds.left &&
                rect.right <= bounds.right &&
                rect.bottom <= bounds.bottom &&
                rect.top >= bounds.top
              );
            }),
            "Clipped grid menu in " + lang,
          );
          await page.keyboard.press("Escape");
        }
        if (lang === "en" && theme === "dark" && width === 1366) {
          await btn("Assistant");
          await page
            .locator(".helpdesk textarea")
            .first()
            .fill("Claude CP-203");
          await page.getByText(/CP-203 records/).waitFor();
          await page.waitForTimeout(250);
          await checkMaterial([".helpdesk"]);
          await page.screenshot({ path: ".tools/assistant.png" });
          await page.keyboard.press("Enter");
          await page.locator(".question").waitFor();
          await page.keyboard.press("Escape");
          await page.locator(".assistantToggle:focus").waitFor();
          await page.keyboard.press("Control+k");
          await page.locator("dialog input").first().fill("storg");
          await checkMaterial(["dialog"]);
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("ArrowUp");
          await page.keyboard.press("Escape");
          await btn("All Checkpoints");
          await btn("Grid");
          await page.screenshot({ path: ".tools/grid.png" });
        }
      }
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("http://127.0.0.1:4175/?lang=en&stress");
  await page.waitForSelector(".inspectBody h2");
  await page.locator("aside button[title='All Checkpoints']").click();
  await page.locator(".entry").nth(39).waitFor();
  await btn("Load more");
  await page.locator(".entry").nth(79).waitFor();
  await page.keyboard.press("Control+Shift+a");
  await page.locator(".helpdesk button[title='Expand']").click();
  await page.waitForSelector(".helpdesk.expanded");
  await page.screenshot({ path: ".tools/stress.png" });
  await page.goto("http://127.0.0.1:4175/?ai");
  await btn("Assistant");
  const prompt = page.locator(".helpdesk textarea");
  await prompt.fill("outdated");
  await prompt.press("Enter");
  await prompt.fill("edited");
  await page.waitForTimeout(320);
  assert.equal(await page.locator(".helpdesk pre").count(), 0);
  await prompt.press("Enter");
  await page.locator(".helpdesk pre").waitFor();
  assert.ok(
    (await page.locator(".helpdesk pre").textContent()).includes("edited"),
  );
  await btn("Send approved request");
  await btn("Cancel");
  await page.waitForTimeout(660);
  assert.equal(await page.getByText("obsolete result").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Fixture UI smoke passed");
} finally {
  await browser.close();
  await server.close();
}
