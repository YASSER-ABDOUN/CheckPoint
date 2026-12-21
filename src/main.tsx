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
} from "lucide-react";
import { motion, MotionConfig } from "motion/react";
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
  rolling,
  visible,
  type Page,
} from "./store";
import { keyName, direction } from "./model";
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
];
function Sidebar() {
  const { lib, page, project } = useApp(),
    p = lib!.prefs;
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
      <nav>{pages.slice(0, 6).map(link)}</nav>
      <div className="row label">
        <span className="grow">{t("Projects")}</span>
        <button title={t("Create project")} onClick={() => modal("project")}>
          <Plus />
        </button>
      </div>
      <nav className="grow scroll">
        {lib!.projects
          .filter((p) => !p.archived)
          .map((p) => (
            <button
              key={p.id}
              title={p.name}
              className={project === p.id ? "active" : ""}
              onClick={() => go("All Checkpoints", p.id)}
            >
              <SymbolIcon p={p} />
              <span>{p.name}</span>
            </button>
          ))}
      </nav>
      <nav className="bottom">
        {pages.slice(6, 9).map(link)}
        <button
          className="privacy"
          title={t("Privacy")}
          onClick={() => go("Privacy")}
        >
          <ShieldCheck />
          <span>{t("Local only")}</span>
        </button>
      </nav>
    </aside>
  );
}
function Palette() {
  const [q, search] = useState("");
  const lib = useApp((s) => s.lib)!;
  const rows = [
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
    ...visible(lib).map((s) => ({
      name: s.details.name,
      fn: () => modal("details", s),
    })),
  ].filter((r) => r.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <Box title="Command palette">
      <input
        autoFocus
        placeholder={t("Search")}
        value={q}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") rows[0]?.fn();
        }}
      />
      {rows.map((r, i) => (
        <button className="start" key={i} onClick={r.fn}>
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
      if (e.key === "Escape") {
        set({ query: "" });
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
  const schedule = JSON.stringify(
    lib?.projects
      .filter((x) => x.auto && !x.archived)
      .map((x) => [x.id, x.auto]) || [],
  );
  useEffect(() => {
    if (!p?.approved || p.paused) return;
    const timers = (JSON.parse(schedule) as [string, number][]).map(
      ([id, minutes]) =>
        window.setInterval(
          () => void run(() => rolling("auto", id)),
          minutes * 60000,
        ),
    );
    return () => timers.forEach(clearInterval);
  }, [schedule, p?.paused, p?.approved]);
  useEffect(() => {
    if (!p) return;
    const root = document.documentElement;
    root.dir = direction(p.lang);
    root.lang = p.lang;
    root.dataset.theme = p.theme;
    root.className = [
      p.compact ? "compact" : "",
      p.reduced ? "reduced" : "",
    ].join(" ");
    root.style.setProperty("--choice", p.accent);
  }, [p]);
  if (!lib || !p)
    return (
      <div className="welcome">
        {error ? <button onClick={boot}>{error} · Retry</button> : <Loading />}
      </div>
    );
  const projectName = lib.projects.find((x) => x.id === project)?.name;
  return (
    <MotionConfig reducedMotion={p.reduced ? "always" : "user"}>
      <Sidebar />
      <main>
        <header className="row">
          <button
            title={t("Collapse sidebar")}
            onClick={() => run(() => preference({ collapsed: !p.collapsed }))}
          >
            <PanelLeft />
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
          <button title={t("Settings")} onClick={() => go("Settings")}>
            <Cog />
          </button>
          <button className="primary" onClick={() => newSave()}>
            <Plus />
            {t("New Checkpoint")}
          </button>
        </header>
        <div className="scroll grow" key={page + project}>
          <motion.div
            className="content stack"
            initial={{ y: 4, opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.16 }}
          >
            {pages.indexOf(page) >= 6 ? (
              <Settings key={page} />
            ) : (
              <LibraryPage />
            )}
          </motion.div>
        </div>
      </main>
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
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
