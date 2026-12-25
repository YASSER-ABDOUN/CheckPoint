import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  House,
  Layers,
  FolderKanban,
  Star,
  History,
  Trash2,
  Plug,
  Settings as Cog,
  CircleHelp,
  ShieldCheck,
  Plus,
  Search,
  PanelLeft,
  Command,
  X,
  ChevronRight,
  ArrowUpRight,
  Archive,
  BookOpen,
  Activity,
  HardDrive,
  ArrowLeft,
  ArrowRight,
  Pin,
} from "lucide-react";
import { Assistant, Diagnostics } from "./Support";
import { articles } from "./knowledge";
import {
  action,
  operations,
  useApp,
  refresh,
  get,
  set,
  go,
  modal,
  newSave,
  preference,
  run,
  pages,
  travel,
  findRows,
  loadRows,
  toast,
  mutate,
  api,
  visible,
  type Page,
} from "./store";
import { keyName, direction, fuzzy } from "./model";
import { SymbolIcon, Box, Confirmation, Loading } from "./common";
import { Capture, Transfer, Saved, ProjectDialog } from "./Capture";
import { DetailsDialog, Compare, RestoreDialog } from "./Restore";
import { Settings, Welcome } from "./Settings";
import { LibraryPage } from "./Library";
import { t } from "./locale";
import logo from "./assets/logo.svg";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./style.css";
import "./material.css";
const links = [
  House,
  Layers,
  FolderKanban,
  Star,
  History,
  Trash2,
  Plug,
  Cog,
  CircleHelp,
  ShieldCheck,
  Archive,
  BookOpen,
  Activity,
  HardDrive,
];
function Sidebar() {
  const { lib, page, project } = useApp(),
    p = lib!.prefs;
  const [menu, setMenu] = useState("");
  const target = lib!.projects.find((p) => p.id === menu);
  function link(name: Page) {
    const Icon = links[pages.indexOf(name)];
    return (
      <button
        key={name}
        className={name === page && !project ? "active" : ""}
        title={t(name)}
        onClick={() => go(name)}
      >
        <Icon />
        <span>{t(name)}</span>
      </button>
    );
  }
  return (
    <aside className={p.collapsed ? "collapsed" : ""}>
      <div className="brand row">
        <img width="28" src={logo} alt="" />
        <strong>Checkpoint</strong>
      </div>
      <nav>
        <button
          className="sidebarSearch"
          onClick={() => modal("palette")}
          title={t("Command palette")}
        >
          <Search />
          <span className="grow">{t("Search")}</span>
          {!p.collapsed && <kbd>{p.shortcuts[3]}</kbd>}
        </button>
        {[
          pages[0],
          pages[1],
          pages[3],
          pages[4],
          pages[2],
          pages[10],
          pages[5],
        ].map(link)}
      </nav>
      <div className="row label">
        <span className="grow">{t("Projects")}</span>
        <button title={t("Create project")} onClick={() => modal("project")}>
          <Plus />
        </button>
      </div>
      <nav className="grow scroll">
        {lib!.projects
          .filter((p) => !p.archived)
          .sort((a, b) => Number(b.favorite) - Number(a.favorite))
          .map((p) => (
            <button
              key={p.id}
              title={p.name}
              onContextMenu={(e) => {
                e.preventDefault();
                e.currentTarget.focus();
                setMenu(p.id);
              }}
              className={project === p.id ? "active" : ""}
              onClick={() => go("All Checkpoints", p.id)}
            >
              <SymbolIcon p={p} />
              <span>{p.name}</span>
              {p.favorite && <Pin />}
            </button>
          ))}
      </nav>
      <nav className="bottom">
        {target && (
          <div
            className="stack projectMenu"
            onKeyDown={(e) => {
              if (e.key === "Escape") setMenu("");
            }}
          >
            <button
              onClick={() => {
                modal("project", undefined, target);
                setMenu("");
              }}
            >
              {t("Edit project")}
            </button>
            <button
              onClick={() => {
                void run(() =>
                  mutate("project", {
                    project: { ...target, favorite: !target.favorite },
                  }),
                );
                setMenu("");
              }}
            >
              {t(target.favorite ? "Unpin" : "Pin")}
            </button>
            <button onClick={() => setMenu("")}>{t("Close")}</button>
          </div>
        )}
        {[pages[6], pages[7], pages[8]].map(link)}
        <button
          className="privacy"
          title={t("Privacy")}
          onClick={() => go("Privacy")}
        >
          <ShieldCheck />
          <span>
            {t(
              p.ai && p.ai !== "offline" && !p.privacy
                ? "Privacy"
                : "Local only",
            )}
          </span>
        </button>
      </nav>
    </aside>
  );
}
function Palette() {
  const [q, search] = useState("");
  const lib = useApp((s) => s.lib)!;
  const [idx, index] = useState(0);
  const [hits, update] = useState(lib.saves);
  useEffect(() => {
    if (!lib.capabilities || !q) {
      update(visible(lib));
      return;
    }
    let alive = true;
    const timer = setTimeout(
      () =>
        run(async () => {
          const keys = await findRows({ query: q });
          const rows = await loadRows(keys.slice(0, 40));
          if (alive) update(rows);
        }),
      200,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [lib, q]);
  const rows = [
    ...lib.projects.map((p) => ({
      name: p.name,
      fn: () => go("All Checkpoints", p.id),
    })),
    ...articles.map((a) => ({
      name: t(a.title),
      fn: () => {
        go("Assistant");
        set({ topic: a.title });
      },
    })),
    ...[
      "Appearance",
      "Capture",
      "Auto save",
      "Shortcuts",
      "AI Assistant",
      "Restore",
    ].map((section) => ({
      name: t("Settings") + " / " + t(section),
      fn: () => {
        go("Settings");
        set({ section });
      },
    })),
    {
      name: t("Create backup"),
      fn: () => {
        modal();
        void run(async () => {
          await api("backup");
          toast("Done");
        });
      },
    },
    {
      name: t("Run health check"),
      fn: () => {
        const latest = visible(lib)[0];
        if (latest) modal("restore", latest);
        else go("Home");
      },
    },
    ...["New Checkpoint", "Quick save", "Restore", "Create project"].map(
      (name, i) => ({
        name: t(name),
        fn: () => {
          modal();
          action(operations[[0, 1, 2, 5][i]]);
        },
      }),
    ),
    ...pages.map((name) => ({ name: t(name), fn: () => go(name) })),
    ...hits.map((s) => ({
      name:
        s.details.name +
        " · " +
        s.items
          .slice(0, 4)
          .map((i) => i.name)
          .join(", "),
      fn: () => modal("details", s),
    })),
  ]
    .filter((r) => fuzzy(r.name, q))
    .slice(0, 60);
  return (
    <Box title="Command palette">
      <input
        autoFocus
        placeholder={t("Search")}
        value={q}
        onChange={(e) => {
          index(0);
          search(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") rows[idx]?.fn();
          if (rows.length && ["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const n =
              (idx + (e.key === "ArrowDown" ? 1 : -1) + rows.length) %
              rows.length;
            index(n);
            document
              .getElementById("option" + n)
              ?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
      {rows.map((r, i) => (
        <button
          id={"option" + i}
          className={idx === i ? "start active" : "start"}
          key={i}
          onClick={r.fn}
        >
          <ArrowUpRight />
          {r.name}
        </button>
      ))}
    </Box>
  );
}
function Dialogs() {
  const { dialog, save: s } = useApp();
  switch (dialog) {
    case "welcome":
      return <Welcome />;
    case "project":
      return <ProjectDialog />;
    case "capture":
    case "edit":
      return <Capture initial={s!} edit={dialog === "edit"} />;
    case "saved":
      return <Saved s={s!} />;
    case "details":
      return <DetailsDialog s={s!} />;
    case "selective":
    case "restore":
      return <RestoreDialog s={s!} />;
    case "compare":
    case "versions":
      return <Compare s={s!} versions={dialog === "versions"} />;
    case "export":
    case "import":
      return <Transfer s={s} />;
    case "palette":
      return <Palette />;
  }
}
function boot() {
  return run(async () => {
    const l = await refresh();
    if (!l.prefs.onboarded) modal("welcome");
  });
}
function App() {
  const { lib, page, project, query, note, error, dialog, busy } = useApp();
  const p = lib?.prefs;
  useEffect(() => {
    void boot();
    const unsubscribe = listen<string>("action", (e) => action(e.payload));
    const keys = (e: KeyboardEvent) => {
      const { lib, dialog } = get();
      if (!lib || dialog || e.repeat) return;
      if (keyName(e) === (lib.prefs.assistantKey ?? "Ctrl+Shift+A")) {
        e.preventDefault();
        set({ assistant: !get().assistant });
        return;
      }
      if (e.key === "Escape") {
        if (get().assistant) set({ assistant: false });
        else set({ query: "" });
        return;
      }
      const n = lib.prefs.shortcuts.indexOf(keyName(e));
      if (n >= 0) {
        e.preventDefault();
        if (!lib.prefs.global) action(operations[n]);
      }
    };
    window.addEventListener("keydown", keys);
    return () => {
      void unsubscribe.then((f) => f());
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    const stop = listen<string>("scheduled", ({ payload }) => {
      if (payload) toast(payload);
      void run(refresh);
    });
    return () => {
      void stop.then((f) => f());
    };
  }, []);
  useEffect(() => {
    if (!p) return;
    const root = document.documentElement;
    root.dir = direction(p.lang);
    root.lang = p.lang;
    root.dataset.theme =
      p.theme === "Solid Dark"
        ? "dark"
        : p.theme === "Solid Light"
          ? "light"
          : p.theme;
    root.dataset.material =
      p.theme.startsWith("Solid") || p.material === false || p.performance
        ? "solid"
        : "glass";
    root.style.setProperty("--opacity", (p.opacity ?? 84) + "%");
    const blur = p.blur ?? 20;
    const radius =
      navigator.hardwareConcurrency <= 2 ? Math.min(blur, 8) : blur;
    root.style.setProperty("--blur", radius + "px");
    // Prevent underlying text from showing through floating controls at low blur.
    root.style.setProperty("--overlay-min", radius < 6 ? "97%" : "75%");
    root.style.fontSize = (14 * (p.zoom ?? 100)) / 100 + "px";
    root.className = [
      p.compact ? "compact" : "",
      p.reduced || p.performance ? "reduced" : "",
    ].join(" ");
    root.style.setProperty(
      "--choice",
      p.accent === "#8476fa" ? "#108575" : p.accent,
    );
  }, [p]);
  if (!lib || !p)
    return (
      <div className="welcome">
        {error ? <button onClick={boot}>{error} · Retry</button> : <Loading />}
      </div>
    );
  const projectName = lib.projects.find((x) => x.id === project)?.name;
  return (
    <>
      <Sidebar />
      <main>
        <header className="row">
          <button
            title={t("Collapse sidebar")}
            onClick={() => run(() => preference({ collapsed: !p.collapsed }))}
          >
            <PanelLeft />
          </button>
          <button
            className="direction"
            title={t("Back")}
            onClick={() => travel(true)}
          >
            <ArrowLeft />
          </button>
          <button
            className="direction"
            title={t("Forward")}
            onClick={() => travel(false)}
          >
            <ArrowRight />
          </button>
          <div className="row grow crumb">
            {t(page)}
            {projectName && (
              <>
                <ChevronRight />
                <span>{projectName}</span>
              </>
            )}
          </div>
          <label className="search row">
            <Search />
            <input
              id="search"
              placeholder={t("Search")}
              value={query}
              onChange={(e) => {
                set({
                  page: "All Checkpoints",
                  project: "",
                  query: e.target.value,
                });
              }}
            />
            {query ? (
              <button onClick={() => set({ query: "" })}>
                <X />
              </button>
            ) : (
              <kbd>{p.shortcuts[4]}</kbd>
            )}
          </label>
          <button
            title={t("Command palette") + " · " + p.shortcuts[3]}
            onClick={() => modal("palette")}
          >
            <Command />
          </button>

          <button className="primary" onClick={() => newSave()}>
            <Plus />
            {t("New Checkpoint")}
          </button>
        </header>
        <div className="scroll grow" key={page + project}>
          <div className="content stack">
            {page === "Diagnostics" ? (
              <Diagnostics />
            ) : pages.indexOf(page) >= 6 && page !== "Archived" ? (
              <Settings key={page + (get().section ?? "")} />
            ) : (
              <LibraryPage />
            )}
          </div>
        </div>
      </main>
      <Assistant />
      <Dialogs />
      <Confirmation />
      {error && !dialog && (
        <button
          role="alert"
          className="toast error"
          onClick={() => set({ error: "" })}
        >
          {t(error)}
          <X />
        </button>
      )}
      {(busy || note) && !dialog && (
        <div role="status" className="toast">
          {busy ? <Loading /> : t(note)}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
