const el = (id) => document.getElementById(id);
let items = [],
  restoring = false;
chrome.storage.local
  .get("blocked")
  .then((r) => (el("exclude").value = r.blocked || ""));
function safe(value, mode = el("mode").value) {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      return null;
    if (mode === "balanced") {
      const pairs = [...u.searchParams].filter(([key]) =>
        ["page", "q", "sort", "lang", "v", "t"].includes(key),
      );
      u.search = "";
      for (const [k, v] of pairs) u.searchParams.append(k, v);
    } else if (mode !== "full") u.search = "";
    if (mode !== "full") u.hash = "";
    if (
      [...u.searchParams]
        .flat()
        .concat(decodeURIComponent(u.hash))
        .some((s) =>
          /pass|oauth|token|secret|credential|session|bearer|code|jwt|key|signature|ticket|saml|auth|%|@|[a-z0-9]{25,}/i.test(
            s,
          ),
        )
    )
      return null;
    if (u.pathname.includes("%")) return null;
    const blocked = el("exclude")
      .value.split(",")
      .map((v) => v.toLowerCase().trim())
      .filter(Boolean);
    if (
      blocked.some((v) => u.hostname.includes(v)) ||
      /login|sign-?in|auth|token|password|reset|session|invite|callback|secret|verify|magic-link|%25|\/s\//i.test(
        u.href,
      ) ||
      u.pathname.split("/").some((s) => s.length > 36)
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}
async function message(data) {
  const browser = (await navigator.brave?.isBrave())
    ? "brave"
    : navigator.userAgent.includes("Edg/")
      ? "edge"
      : "chrome";
  const host = {
    chrome: "app.checkpoint.local",
    edge: "app.checkpoint.edge",
    brave: "app.checkpoint.brave",
  }[browser];
  let { profile } = await chrome.storage.local.get("profile");
  if (!profile) {
    profile = crypto.randomUUID();
    await chrome.storage.local.set({ profile });
  }
  el("identity").textContent = browser + " · " + profile.slice(0, 6);
  return chrome.runtime.sendNativeMessage(host, { browser, profile, ...data });
}
el("connect").onclick = () =>
  handle(async () => {
    await message({ op: "ping" });
    el("status").textContent = "Connected";
  })();
el("mode").onchange = () => {
  items = [];
  display();
};
function display() {
  el("items").replaceChildren();
  for (const i of items) {
    const row = document.createElement("label"),
      check = document.createElement("input"),
      url = document.createElement("small");
    check.type = "checkbox";
    url.textContent = i.path;
    row.append(check, " " + i.name, url);
    el("items").append(row);
  }
  el("confirm").textContent = restoring
    ? "Open selected tabs"
    : "Send selection";
  el("status").textContent = items.length + " tabs available";
  el("confirm").disabled = !items.length;
}
function handle(fn) {
  return async () => {
    try {
      await fn();
    } catch {
      el("confirm").disabled = !items.length;
      el("status").textContent =
        "Could not finish. Check permissions, host registration and Capture settings.";
    }
  };
}
async function review(restore) {
  items = [];
  restoring = restore;
  display();
  if (
    !(await chrome.permissions.request({ permissions: ["tabs", "tabGroups"] }))
  )
    return;
  await chrome.storage.local.set({ blocked: el("exclude").value });
  if (restore) {
    items = (await message({ op: "restore" })).items.filter(
      (i) => safe(i.path, i.privacy) === i.path,
    );
  } else {
    for (const w of await chrome.windows.getAll({
      populate: true,
      windowTypes: ["normal"],
    })) {
      if (w.incognito) continue;
      for (const tab of w.tabs) {
        if (tab.incognito) continue;
        const path = safe(tab.url);
        if (!path) continue;
        const group =
          tab.groupId >= 0 ? await chrome.tabGroups.get(tab.groupId) : null;
        const name = (tab.title || new URL(path).hostname)
          .replace(/https?:\/\/\S+|[\w-]{32,}/gi, "…")
          .slice(0, 200);
        items.push({
          kind: "tab",
          privacy: el("mode").value,
          name,
          path,
          window: w.id,
          pinned: tab.pinned,
          active: tab.active,
          group: group ? group.id + "|" + (group.title || "").slice(0, 50) : "",
        });
      }
    }
  }
  display();
}
el("preview").onclick = handle(() => review(false));
el("restore").onclick = handle(() => review(true));
el("toggle").onclick = () => {
  const boxes = [...el("items").querySelectorAll("input")];
  const on = boxes.some((b) => !b.checked);
  boxes.forEach((b) => (b.checked = on));
  el("toggle").textContent = on ? "Deselect all" : "Select all";
};
el("confirm").onclick = handle(async () => {
  const selected = items.filter(
    (i, n) =>
      el("items").children[n].firstChild.checked &&
      safe(i.path, i.privacy) === i.path,
  );
  if (!selected.length) return;
  if (
    !restoring &&
    selected.some((i) => i.privacy !== "strict") &&
    !confirm(
      "Send these reviewed URLs, including selected query data or fragments?",
    )
  )
    return;
  el("confirm").disabled = true;
  if (restoring) {
    const seen = new Set(
      (await chrome.tabs.query({}))
        .filter((t) => !t.incognito)
        .map((t) => t.url),
    );
    // Keep this popup alive by creating the other windows in the background.
    for (const windowId of new Set(selected.map((i) => i.window))) {
      const list = selected.filter((i) => {
        if (i.window !== windowId || seen.has(i.path)) return false;
        seen.add(i.path);
        return true;
      });
      if (!list.length) continue;
      const w = await chrome.windows.create({
        url: list[0].path,
        focused: false,
        incognito: false,
      });
      const groups = new Map();
      for (const [n, i] of list.entries()) {
        if (n) await new Promise((resolve) => setTimeout(resolve, 250));
        const id = n
          ? (
              await chrome.tabs.create({
                windowId: w.id,
                url: i.path,
                active: false,
              })
            ).id
          : w.tabs[0].id;
        if (i.pinned || i.active)
          await chrome.tabs.update(id, { pinned: i.pinned, active: i.active });
        if (i.group && !i.pinned)
          groups.set(i.group, [...(groups.get(i.group) || []), id]);
      }
      for (const [key, tabIds] of groups) {
        const gid = await chrome.tabs.group({
          tabIds,
          createProperties: { windowId: w.id },
        });
        await chrome.tabGroups.update(gid, {
          title: key.split("|").slice(1).join("|"),
        });
      }
    }
  } else await message({ op: "capture", items: selected });
  items = [];
  display();
  el("status").textContent = restoring
    ? "Open requests sent."
    : "Sent. Refresh the Checkpoint capture preview.";
});
