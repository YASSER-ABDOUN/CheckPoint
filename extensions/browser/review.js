const el = (id) => document.getElementById(id);
let items = [],
  restoring = false;
chrome.storage.local
  .get("blocked")
  .then((r) => (el("exclude").value = r.blocked || ""));
function safe(value) {
  try {
    const u = new URL(value);
    if (!["http:", "https:"].includes(u.protocol) || u.username || u.password)
      return null;
    u.search = "";
    u.hash = "";
    const blocked = el("exclude")
      .value.split(",")
      .map((v) => v.toLowerCase().trim())
      .filter(Boolean);
    if (
      blocked.some((v) => u.hostname.includes(v)) ||
      /login|sign-?in|auth|token|password|reset|session|invite|callback|secret|verify|magic-link|%|\/s\//i.test(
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
function message(data) {
  return chrome.runtime.sendNativeMessage("app.checkpoint.local", data);
}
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
      (i) => safe(i.path) === i.path,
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
      el("items").children[n].firstChild.checked && safe(i.path) === i.path,
  );
  if (!selected.length) return;
  if (restoring) {
    // Keep this popup alive by creating the other windows in the background.
    for (const windowId of new Set(selected.map((i) => i.window))) {
      const list = selected.filter((i) => i.window === windowId);
      const w = await chrome.windows.create({
        url: list.map((i) => i.path),
        focused: false,
        incognito: false,
      });
      const groups = new Map();
      for (const [n, i] of list.entries()) {
        const id = w.tabs[n].id;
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
