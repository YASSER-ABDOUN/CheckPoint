const el = (id) => document.getElementById(id);
let delivery;
let items = [],
  restoring = false;
chrome.storage.local
  .get("blocked")
  .then((r) => (el("exclude").value = r.blocked || ""));
function safe(value, mode = el("mode").value) {
  return reviewUrl(value, mode, el("exclude").value.split(","))[0];
}
function reviewUrl(value, mode, rules = []) {
  try {
    if (
      /[\\\p{Cc}]/u.test(value) ||
      encodeURI(value).replace(/%../g, "x").length > 4096
    )
      return [null, "malformed"];
    let u;
    try {
      u = new URL(value);
    } catch {
      return [null, "malformed"];
    }
    if (!["http:", "https:"].includes(u.protocol)) return [null, "protocol"];
    const host = u.hostname.replace(/\.+$/, "");
    if (
      rules.some((rule) => {
        const name = rule.trim().replace(/^\*?\.|\.+$/g, "");
        if (!name || /[@/?#]/.test(name)) return false;
        try {
          const d = new URL("https://" + name).hostname;
          return host === d || host.endsWith("." + d);
        } catch {
          return false;
        }
      })
    )
      return [null, "excluded"];
    if (u.username || u.password) return [null, "sensitive"];
    if (mode === "balanced") {
      const pairs = [...u.searchParams].filter(([key]) =>
        ["page", "q", "sort", "lang", "v", "t"].includes(key),
      );
      u.search = "";
      for (const [k, v] of pairs) u.searchParams.append(k, v);
    } else if (mode !== "full") u.search = "";
    if (mode !== "full") u.hash = "";
    const decoded = decodeURIComponent(u.pathname);
    let checked = decoded;
    if (
      host === "github.com" &&
      /^\/[^/]+\/[^/]+\/commit\/[a-f0-9]{40}\/?$/i.test(decoded)
    )
      checked = decoded.split("/").slice(0, 4).join("/");
    if (
      ["www.npmjs.com", "npmjs.com"].includes(host) &&
      /^\/package\/@[^/]+\/[^/]+\/?$/.test(decoded)
    )
      checked = decoded.replace("@", "");
    if (
      decoded.split("/").length !== u.pathname.split("/").length ||
      u.href.length > 4096 ||
      [...u.searchParams.keys()].some((k) => k.toLowerCase() === "code") ||
      [
        u.hostname,
        checked,
        decodeURIComponent(u.hash),
        ...[...u.searchParams].flat(),
      ].some((s) =>
        /[\\%@\p{Cc}\uFFFD]|(?:^|[^a-z0-9])(?:login|signin|auth|oauth2?|token|password|pass|reset|session|invite|callback|secret|verify|credential|bearer|jwt|key|signature|ticket|saml|apikey|accesskey|magiclink)(?![a-z0-9])|[a-z0-9]{25,}|sign-in|magic-link|code=|\/s\//iu.test(
          s,
        ),
      )
    )
      return [null, "sensitive"];
    return [u.href, null];
  } catch {
    return [null, "sensitive"];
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
    delivery = await message({ op: "restore" });
    items = delivery.items.filter(
      (i, n) =>
        ["WaitingForCompanion", "Failed"].includes(delivery.states[n]) &&
        safe(i.path, i.privacy) === i.path,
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
          group: group
            ? group.id +
              ":" +
              group.color +
              ":" +
              Number(group.collapsed) +
              "|" +
              (group.title || "").slice(0, 50)
            : "",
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
    const policy = delivery.policy || "allow",
      seen = new Set(
        ["profile", "global"].includes(policy)
          ? (await chrome.tabs.query({}))
              .filter((t) => !t.incognito)
              .map((t) => t.url)
          : [],
      );
    const failed = [];
    let partial = 0;
    for (const wid of new Set(selected.map((i) => i.window))) {
      let win;
      const groups = new Map(),
        local = new Set();
      for (const i of selected.filter((i) => i.window === wid)) {
        const fields = {
          transfer: delivery.transfer,
          slot: delivery.items.indexOf(i),
        };
        await message({
          op: delivery.states?.[fields.slot] === "Failed" ? "retry" : "begin",
          ...fields,
        });
        let status = "Failed";
        try {
          if (
            (policy === "window" && local.has(i.path)) ||
            (["profile", "global"].includes(policy) && seen.has(i.path))
          ) {
            status = "Skipped";
          } else {
            let id;
            if (!win) {
              win = await chrome.windows.create({
                url: i.path,
                focused: false,
                incognito: false,
              });
              id = win.tabs[0].id;
            } else {
              id = (
                await chrome.tabs.create({
                  windowId: win.id,
                  url: i.path,
                  active: false,
                })
              ).id;
            }
            status = "PartiallyRestored";
            seen.add(i.path);
            local.add(i.path);
            if (i.pinned || i.active)
              await chrome.tabs.update(id, {
                pinned: i.pinned,
                active: i.active,
              });
            if (i.group && !i.pinned) {
              let groupId = groups.get(i.group);
              if (groupId === undefined) {
                groupId = await chrome.tabs.group({
                  tabIds: [id],
                  createProperties: { windowId: win.id },
                });
                groups.set(i.group, groupId);
                const [, color, collapsed] = i.group.split("|")[0].split(":");
                await chrome.tabGroups.update(groupId, {
                  ...(color ? { color, collapsed: collapsed === "1" } : {}),
                  title: i.group.split("|").slice(1).join("|"),
                });
              } else await chrome.tabs.group({ groupId, tabIds: [id] });
            }
            status = "Confirmed";
          }
        } catch {
          if (status === "Failed") failed.push(i);
          else partial++;
        }
        await message({ op: "ack", ...fields, status });
        if (delivery.states) delivery.states[fields.slot] = status;
      }
    }
    if (failed.length || partial) {
      items = failed;
      display();
      el("confirm").disabled = !failed.length;
      el("confirm").textContent = "Retry failed tabs";
      for (const input of el("items").querySelectorAll("input"))
        input.checked = true;
      el("status").textContent =
        failed.length +
        " failed · " +
        partial +
        " opened with incomplete layout.";
      return;
    }
  } else {
    const { accepted, rejected, excluded } = await message({
      op: "capture",
      items: selected,
    });
    items = [];
    display();
    el("status").textContent =
      accepted +
      " sent · " +
      rejected +
      " rejected · " +
      excluded +
      " excluded. Refresh the capture preview.";
    return;
  }
  items = [];
  display();
  el("status").textContent = restoring
    ? "Open requests sent."
    : "Sent. Refresh the Checkpoint capture preview.";
});
