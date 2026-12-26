import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Save,
  ChevronRight,
  ArrowLeft,
  Check,
} from "lucide-react";
import {
  useApp,
  mutate,
  api,
  go,
  get,
  run,
  preference,
  ask,
  modal,
  set,
  current,
  newSave,
  toast,
} from "./store";
import { Choice, Toggle, Field, ProjectSelect, Box } from "./common";
import {
  categories,
  toggle,
  defaults,
  keyName,
  modes,
  type Prefs,
  blankProject,
} from "./model";
import { t } from "./locale";
import { StorageManager, Connections } from "./Support";
import { Wallpaper } from "./Wallpaper";
import logo from "./assets/logo.svg";
const sections = [
  "General",
  "Appearance",
  "Capture",
  "Restore",
  "Auto save",
  "Privacy",
  "Integrations",
  "Shortcuts",
  "Storage",
  "Projects",
  "AI Assistant",
  "Diagnostics",
  "Help",
  "About",
];
const names = [
  "New Checkpoint",
  "Quick save",
  "Restore",
  "Command palette",
  "Search",
  "Create project",
];
function Types({ p, patch }: { p: Prefs; patch: (v: Partial<Prefs>) => void }) {
  return (
    <>
      <div className="pair">
        {categories.map((k) => (
          <Toggle
            key={k}
            label={k}
            on={!p.skip.includes(k)}
            change={() => patch({ skip: toggle(p.skip, k), approved: false })}
          />
        ))}
      </div>
      <p>
        {t(
          "Send tabs or editors from a companion within 15 minutes, then refresh.",
        )}
      </p>
      {get().lib?.capabilities?.shots !== false && (
        <Toggle
          label="Allow window screenshots after preview"
          on={p.shots}
          change={(shots) => patch({ shots })}
        />
      )}
      <Toggle
        label="Approve these categories for quick and automatic saves"
        on={p.approved}
        change={(approved) => patch({ approved })}
      />
    </>
  );
}
export function Welcome() {
  const [step, next] = useState(0),
    [name, rename] = useState(""),
    [prefs, change] = useState(get().lib!.prefs);
  const patch = (v: Partial<Prefs>) => change({ ...prefs, ...v });
  const titles = [
    "Welcome to Checkpoint",
    "Choose what to save",
    "Privacy",
    "Create project",
    "New Checkpoint",
  ];
  async function finish(start: boolean) {
    await preference({ ...prefs, onboarded: true });
    modal();
    if (start) newSave();
  }
  async function proceed() {
    if (step === 3 && name.trim()) {
      const id = await mutate("project", {
        project: { ...blankProject, name },
      });
      patch({ project: id });
    }
    if (step === 4) await finish(true);
    else next(step + 1);
  }
  return (
    <Box title={titles[step]} close={() => run(() => finish(false))}>
      <div className="steps">
        {titles.map((v, i) => (
          <span key={v} className={i <= step ? "filled" : ""} />
        ))}
      </div>
      {step === 0 && (
        <div className="welcome stack">
          <img width="64" src={logo} alt="" />
          <h1>Checkpoint</h1>
          <h2>{t("Save your work. Resume your world.")}</h2>
          <p>
            {t(
              "Checkpoint reopens supported references and layouts. It cannot recover unsaved edits or memory.",
            )}
          </p>
        </div>
      )}
      {step === 1 && <Types p={prefs} patch={patch} />}
      {step === 2 && (
        <>
          <ShieldCheck className="success" />
          <p>{t("Local account privacy")}</p>
          <Field
            label="Exclusions"
            multi
            value={prefs.exclude.join("\n")}
            change={(s) => patch({ exclude: s.split("\n") })}
          />
          <p>
            {t(
              "One app, website or path fragment per line. Matching ignores case.",
            )}
          </p>
        </>
      )}
      {step === 3 && (
        <>
          <Field
            label="Name"
            value={name}
            change={rename}
            placeholder="Personal Workspace"
          />
          <p>{t("Leave blank to use your personal workspace.")}</p>
        </>
      )}
      {step === 4 && (
        <p>
          {t("Keep your apps, folders and next task together in a checkpoint.")}
        </p>
      )}
      <div className="foot">
        <button onClick={() => run(() => finish(false))}>{t("Skip")}</button>
        <button className="primary" onClick={() => run(proceed)}>
          {t(step === 4 ? "New Checkpoint" : "Next")}
          <ChevronRight />
        </button>
      </div>
    </Box>
  );
}
export function Settings() {
  const { lib, page } = useApp();
  const [section, choose] = useState<string>(
    page === "Settings" ? get().section || "General" : page,
  );
  const [preview, showPreview] = useState<string>();
  const [initial, snapshot] = useState(lib!.prefs);
  const [p, change] = useState(lib!.prefs),
    [project, pick] = useState(current().id),
    [epoch, renew] = useState(0),
    [extension, ext] = useState(""),
    [browser, browse] = useState("chrome");
  const pr = lib!.projects.find((x) => x.id === project) ?? current();
  const [baseProject, base] = useState(pr);
  const [models, detected] = useState<string[]>([]);
  const [interval, every] = useState(pr.auto);
  const [schedule, showSchedule] = useState<{
    reason: string;
    usable: boolean;
    timer: {
      attempt: number;
      success: number;
      changed: number;
      next: number;
      error: string;
    };
  }>();
  useEffect(() => {
    if (section !== "Auto save") return;
    let alive = true;
    const read = () =>
      api<NonNullable<typeof schedule>>("schedule", { project })
        .then((v) => {
          if (alive) showSchedule(v);
        })
        .catch(() => {});
    void read();
    const timer = setInterval(read, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [project, section, lib]);

  const patch = (v: Partial<Prefs>) => change({ ...p, ...v });
  const bool = (key: keyof Prefs, label: string) => (
    <Toggle label={label} on={!!p[key]} change={(v) => patch({ [key]: v })} />
  );
  const accent = p.accent;
  const glass =
    !p.theme.startsWith("Solid") && p.material !== false && !p.performance;
  const globalActions = p.globals ?? [0, 1, 2];
  const shortcuts = [...p.shortcuts, p.assistantKey ?? "Ctrl+Shift+A"];
  const conflict = new Set(shortcuts.map((k) => k.toLowerCase())).size !== 7;
  const dirty =
    JSON.stringify(p) !== JSON.stringify(initial) ||
    interval !== baseProject.auto;
  useEffect(() => {
    set({ dirtySettings: dirty });
    return () => set({ dirtySettings: false });
  }, [dirty]);
  const invalid =
    (p.ollamaPort ?? 11434) < 1024 ||
    (p.ollamaPort ?? 11434) > 65535 ||
    !Number.isInteger(interval) ||
    interval < 0 ||
    interval > 10080;
  function reset() {
    const live = get().lib!;
    const updated = live.projects.find((x) => x.id === project) ?? current();
    showPreview(undefined);
    snapshot(live.prefs);
    change(live.prefs);
    base(updated);
    every(updated.auto);
    pick(updated.id);
  }
  async function apply() {
    if (interval !== baseProject.auto && interval > 0 && !p.approved)
      throw t("Approve capture preferences first");
    if (interval !== baseProject.auto && interval > 0 && !baseProject.scope)
      throw t("Configure scope");
    await mutate("preferences", {
      expected: initial,
      prefs: p,
      schedule:
        interval === baseProject.auto
          ? null
          : [project, baseProject.updated, interval],
    });
    reset();
    if (p.hideAssistant) set({ assistant: false, topic: undefined });
    toast("Settings saved");
  }
  return (
    <div className="settings">
      <nav className="stack">
        {sections.map((k) => (
          <button
            key={k}
            className={section === k ? "active" : ""}
            onClick={() =>
              k === "Diagnostics"
                ? go("Diagnostics")
                : k === "Projects"
                  ? go("Projects")
                  : choose(k)
            }
          >
            {t(k)}
          </button>
        ))}
      </nav>
      <section className="stack panel">
        <div className="row">
          <h2 className="grow">{t(section)}</h2>
          {dirty && <small role="status">{t("Unsaved changes")}</small>}
          {(dirty ||
            JSON.stringify(initial) !== JSON.stringify(lib!.prefs)) && (
            <button onClick={reset}>{t("Revert")}</button>
          )}
          {section !== "Help" && (
            <button
              className="primary"
              disabled={conflict || invalid}
              onClick={() => run(apply)}
            >
              <Save />
              {t("Apply")}
            </button>
          )}
        </div>
        {section === "General" && (
          <>
            <Choice
              label="Language"
              value={p.lang}
              items={[
                ["en", "English"],
                ["fr", "Français"],
                ["ar", "العربية"],
              ]}
              change={(lang) => patch({ lang })}
            />
            <ProjectSelect
              value={p.project || current().id}
              change={(project) => patch({ project })}
            />
            {bool("clock24", "24-hour clock")}
            {bool("tray", "Close to tray")}
            {lib!.capabilities?.startup !== false &&
              bool("startup", "Launch at sign-in")}
          </>
        )}
        {section === "Appearance" && (
          <>
            <fieldset className="themePicker">
              <legend>{t("Theme")}</legend>
              {[
                ["system", "system"],
                ["dark", "Glass Dark"],
                ["light", "Glass Light"],
                ["Solid Dark", "Solid Dark"],
                ["Solid Light", "Solid Light"],
              ].map(([value, label]) => (
                <label key={value}>
                  <span
                    className="swatch"
                    data-sample={value}
                    aria-hidden="true"
                  />
                  <span className="row">
                    <input
                      type="radio"
                      name="theme"
                      checked={value === p.theme}
                      onChange={() => patch({ theme: value })}
                    />
                    {t(label)}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="row wrap">
              <button
                className="surface"
                disabled={!glass}
                onClick={() =>
                  run(async () => {
                    const [wallpaper, jpeg] =
                      await api<[string, string]>("pickBackground");
                    showPreview(jpeg);
                    patch({ wallpaper });
                  })
                }
              >
                {t("Local background")}
              </button>
              <button
                onClick={() => {
                  showPreview(undefined);
                  patch({
                    wallpaper: "",
                    brightness: 100,
                    soften: 0,
                    fit: "cover",
                    wallpaperOpacity: 75,
                  });
                }}
              >
                {t("Reset")}
              </button>
            </div>
            {glass && p.wallpaper && (
              <>
                <div className="wallPreview">
                  <Wallpaper p={p} preview={preview} />
                </div>
                <Choice
                  label="Image placement"
                  items={["cover", "contain", "center"]}
                  value={p.fit ?? "cover"}
                  change={(fit) => patch({ fit })}
                />
                {(
                  [
                    ["brightness", 40, 120, 100],
                    ["wallpaperOpacity", 0, 100, 75],
                    ["soften", 0, 8, 0],
                  ] as const
                ).map(([key, min, max, d]) => (
                  <label className="row materialSlider" key={key}>
                    <span className="grow">{t(key)}</span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={p[key] ?? d}
                      onChange={(e) => patch({ [key]: +e.target.value })}
                    />
                    <output>
                      {p[key] ?? d}
                      {key === "soften" ? "px" : "%"}
                    </output>
                  </label>
                ))}
              </>
            )}
            <Toggle
              label="Transparency"
              on={p.material !== false}
              change={(material) => patch({ material })}
            />
            {(
              [
                ["blur", 0, 36, 20],
                ["opacity", 68, 100, 84],
                ["zoom", 90, 125, 100],
                ["verifyMs", 600, 8000, 2400],
              ] as const
            ).map(([k, min, max, fallback]) => (
              <label key={k} className="row materialSlider">
                <span className="grow">{t(k)}</span>
                <input
                  aria-label={t(k)}
                  type="range"
                  disabled={!glass && (k === "blur" || k === "opacity")}
                  min={min}
                  max={max}
                  value={p[k] ?? fallback}
                  onChange={(e) => patch({ [k]: +e.target.value })}
                />
                <output>{p[k] ?? fallback}</output>
              </label>
            ))}
            <label className="row accentPicker">
              <span className="grow">{t("Accent")}</span>
              <input
                type="color"
                value={accent}
                onChange={(e) => patch({ accent: e.target.value })}
              />
              <output dir="ltr">{accent}</output>
            </label>
            {bool("performance", "Performance mode")}
            {bool("reduced", "Reduced motion")}
            {bool("compact", "Compact mode")}
            {bool("collapsed", "Collapse sidebar")}
          </>
        )}
        {section === "Capture" && <Types p={p} patch={patch} />}
        {section === "Restore" && (
          <>
            <Choice
              label="Mode"
              value={String(p.mode)}
              items={modes.map((m, i) => [String(i), t(m)])}
              change={(v) => patch({ mode: Number(v) })}
            />
            <Choice
              label="Activation"
              value={p.strategy ?? "adaptive"}
              items={["adaptive", "direct"]}
              change={(strategy) => patch({ strategy })}
            />
            <Choice
              label="Layout"
              value={p.layout ?? "adapt"}
              items={["adapt", "original", "none", "current"]}
              change={(layout) => patch({ layout })}
            />
            <Field
              label="Timeout (3–90 s)"
              type="number"
              value={String(p.timeout ?? 18)}
              change={(v) => patch({ timeout: +v })}
            />
            {lib!.capabilities?.position === false ? (
              <p>
                {lib!.capabilities.session} · {t("Layout unavailable")}
              </p>
            ) : (
              bool("position", "Restore window positions")
            )}
            {bool("reuse", "Reuse open windows")}
            {bool("confirm", "Confirm before opening")}
            {bool("safety", "Offer a quick save before restore")}
            <Field
              type="number"
              label="Delay (ms)"
              value={String(p.delay)}
              change={(v) => patch({ delay: +v })}
            />
          </>
        )}
        {section === "Auto save" && (
          <>
            <ProjectSelect
              value={project}
              change={(id) => {
                pick(id);
                base(lib!.projects.find((v) => v.id === id)!);
                every(lib!.projects.find((v) => v.id === id)!.auto);
              }}
            />
            <p>
              {categories
                .filter((k) => !p.skip.includes(k) && !pr.skip.includes(k))
                .map(t)
                .join(" · ")}
            </p>
            <p>
              {t(
                "Runs while Checkpoint is open. Unchanged captures are skipped.",
              )}
            </p>
            <div className="row wrap">
              {schedule && (
                <div className="stack">
                  <b>{t(schedule.reason || "Active")}</b>
                  {!schedule.usable && <small>{t("Configure scope")}</small>}
                  {(["attempt", "success", "changed", "next"] as const).map(
                    (k) => (
                      <small key={k}>
                        {t(k === "next" ? "scheduleNext" : k)} ·{" "}
                        {schedule.timer[k] && !(schedule.reason && k === "next")
                          ? new Date(schedule.timer[k]).toLocaleString()
                          : "—"}
                      </small>
                    ),
                  )}
                  {schedule.timer.error}
                </div>
              )}
              {[0, 5, 15, 30, 60].map((v) => (
                <button
                  className={interval === v ? "active" : "surface"}
                  key={v}
                  disabled={!!v && !schedule?.usable}
                  onClick={() => every(v)}
                >
                  {v || t("Off")}
                </button>
              ))}
            </div>
            <Field
              label="Interval in minutes"
              type="number"
              value={String(interval)}
              change={(v) => every(+v)}
            />
            {bool("paused", "Pause all automatic saves")}
            {bool(
              "approved",
              "Approve these categories for quick and automatic saves",
            )}
            <Field
              label="Versions and rolling saves per history"
              type="number"
              value={String(p.retention)}
              change={(v) => patch({ retention: +v })}
            />
            <Field
              label="Rolling history limit (MB)"
              type="number"
              value={String(p.budget)}
              change={(v) => patch({ budget: +v })}
            />
          </>
        )}
        {section === "Privacy" && (
          <>
            {bool("privacy", "Privacy mode")}
            <p>{t("Privacy summary")}</p>
            <Field
              label="Allowed applications"
              multi
              value={(p.allow ?? []).join("\n")}
              change={(v) => patch({ allow: v ? v.split("\n") : [] })}
            />
            <p>{t("Local account privacy")}</p>
            <Types p={p} patch={patch} />
            <Field
              label="Exclusions"
              multi
              value={p.exclude.join("\n")}
              change={(s) => patch({ exclude: s.split("\n") })}
            />
            <p>
              {t(
                "One app, website or path fragment per line. Matching ignores case.",
              )}
            </p>
            <button
              className="surface"
              onClick={() => run(() => mutate("forget", {}, "Done"))}
            >
              {t("Clear companion inbox")}
            </button>
            <Removal />
          </>
        )}
        {section === "Integrations" && (
          <>
            <h3>Chrome · Edge · Brave</h3>
            <Connections browser={browser} epoch={epoch} />
            <p>
              {t(
                "Load extensions/browser unpacked, enable tabs in Capture and register its ID here.",
              )}
            </p>
            <Choice
              label="Browser"
              value={browser}
              change={browse}
              items={["chrome", "edge", "brave"]}
            />
            <Field label="Extension ID" value={extension} change={ext} />
            <button
              className="surface"
              disabled={!extension}
              onClick={() =>
                run(async () => {
                  await api("register", { browser, extension });
                  renew(epoch + 1);
                  toast("Done");
                })
              }
            >
              {t("Register")}
            </button>
            <h3>Visual Studio Code · Git</h3>
            {bool("developer", "Developer mode")}
            <p>
              {t(
                "Install extensions/vscode, set checkpoint.executable and enable editors in Capture. Use Checkpoint commands in VS Code.",
              )}
            </p>
            <Types p={p} patch={patch} />
          </>
        )}
        {section === "Shortcuts" && (
          <>
            {bool("global", "Global shortcuts")}
            {shortcuts.map((key, i) => (
              <div className="row" key={i}>
                <span className="grow">{t(names[i] ?? "Assistant")}</span>
                {(i < 3 || i === 6) && (
                  <input
                    type="checkbox"
                    aria-label={
                      t("Global shortcuts") + " · " + t(names[i] ?? "Assistant")
                    }
                    disabled={!p.global || (i === 6 && p.hideAssistant)}
                    checked={globalActions.includes(i)}
                    onChange={() =>
                      patch({ globals: toggle(globalActions, i) })
                    }
                  />
                )}
                <input
                  className="key"
                  aria-label={t(names[i] ?? "Assistant")}
                  readOnly
                  value={key}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.altKey) && e.key.length === 1) {
                      e.stopPropagation();
                      e.preventDefault();
                      if (!keyName(e.nativeEvent)) return;
                      if (i === 6) {
                        patch({ assistantKey: keyName(e.nativeEvent) });
                        return;
                      }
                      patch({
                        shortcuts: p.shortcuts.map((k, n) =>
                          i === n ? keyName(e.nativeEvent) : k,
                        ),
                      });
                    }
                  }}
                />
              </div>
            ))}
            {conflict && <p className="warning">{t("Shortcut conflict")}</p>}
            <button
              onClick={() =>
                patch({
                  shortcuts: defaults,
                  globals: [0, 1, 2],
                  assistantKey: "Ctrl+Shift+A",
                })
              }
            >
              {t("Reset")}
            </button>
          </>
        )}
        {section === "Storage" && (
          <>
            <StorageManager />
            <div className="pair">
              <Field
                type="number"
                label="Backup hours"
                value={String(p.backupHours ?? 0)}
                change={(v) => patch({ backupHours: +v })}
              />
              <Field
                type="number"
                label="Keep backups"
                value={String(p.backupKeep ?? 5)}
                change={(v) => patch({ backupKeep: +v })}
              />
            </div>

            <button className="surface" onClick={() => modal("import")}>
              {t("Import")}
            </button>
          </>
        )}
        {section === "AI Assistant" && (
          <>
            <Toggle
              label="Show assistant"
              on={!p.hideAssistant}
              change={(v) => patch({ hideAssistant: !v })}
            />
            <Choice
              label="Provider"
              value={p.ai ?? "offline"}
              items={[
                "offline",
                ["ollama", "Ollama · 127.0.0.1"],
                ["openai", "OpenAI · api.openai.com"],
              ]}
              change={(ai) => patch({ ai, model: "" })}
            />
            {p.ai && p.ai !== "offline" && (
              <Field
                label="Model"
                value={p.model ?? ""}
                change={(model) => patch({ model })}
              />
            )}
            {p.ai === "ollama" && (
              <Field
                type="number"
                label="Ollama port"
                value={String(p.ollamaPort ?? 11434)}
                change={(value) => patch({ ollamaPort: Number(value) })}
              />
            )}
            {p.ai !== "offline" && (
              <Field
                label="First response seconds"
                type="number"
                value={String(p.aiWait ?? 150)}
                change={(v) => patch({ aiWait: +v })}
              />
            )}
            {p.ai === "ollama" && (
              <>
                <button
                  className="surface"
                  disabled={
                    lib!.prefs.ai !== "ollama" ||
                    p.privacy ||
                    dirty ||
                    p.hideAssistant
                  }
                  onClick={() =>
                    run(async () => detected(await api<string[]>("models")))
                  }
                >
                  {t("Discover local models")}
                </button>
                {models.map((model) => (
                  <button key={model} onClick={() => patch({ model })}>
                    {model}
                  </button>
                ))}
              </>
            )}
            {p.ai === "openai" && (
              <>
                <p>{t("Key help")}</p>
                <div className="row">
                  {[false, true].map((remove) => (
                    <button
                      key={String(remove)}
                      className="surface"
                      onClick={() =>
                        run(async () => {
                          if (remove && !(await ask(t("Remove key") + "?")))
                            return;
                          await api("credential", { remove });
                          toast("Done");
                        })
                      }
                    >
                      {t(remove ? "Remove key" : "Set API key")}
                    </button>
                  ))}
                </div>
              </>
            )}
            {bool("history", "Session history")}
            <button
              onClick={() => window.dispatchEvent(new Event("clear-chat"))}
            >
              {t("Remove history")}
            </button>
            <button
              className="surface"
              disabled={dirty || p.privacy || p.hideAssistant}
              onClick={() =>
                run(async () => {
                  if (
                    p.ai !== "offline" &&
                    !(await ask(t("Test provider permission") + " · " + p.ai))
                  )
                    return;
                  toast(await api<string>("testProvider"));
                })
              }
            >
              {t("Test connection")}
            </button>
            <p>{t("Review help")}</p>
          </>
        )}
        {(section === "Help" || section === "About") && (
          <>
            <h3>Checkpoint 0.3.1</h3>
            <button className="surface" onClick={() => go("Assistant")}>
              {t("Assistant")}
            </button>
            <p>{t("Save your work. Resume your world.")}</p>
            <p>
              {t(
                "Checkpoint reopens supported references and layouts. It cannot recover unsaved edits or memory.",
              )}
            </p>
            <p>
              {t(
                "Save unsaved changes in your editor first. Only references and layouts are saved.",
              )}
            </p>
            <p>
              {t(
                "Send tabs or editors from a companion within 15 minutes, then refresh.",
              )}
            </p>
            <p>{t("Local account privacy")}</p>
            <p>README.md · SECURITY.md · docs/limitations.md</p>
            <button onClick={() => modal("welcome")}>
              <ArrowLeft />
              {t("Welcome to Checkpoint")}
            </button>
            <button onClick={() => go("Home")}>
              <Check />
              {t("Done")}
            </button>
          </>
        )}
      </section>
    </div>
  );
}

function Removal() {
  const [parts, choose] = useState<string[]>([]);
  const all = parts.includes("all");
  const opts = [
    "checkpoints",
    "projects",
    "settings",
    "history",
    "credentials",
    "backups",
    "companion",
    "diagnostics",
    "registrations",
    "all",
  ];
  return (
    <details>
      <summary>{t("Clear local data")}</summary>
      {opts.map((k) => (
        <Toggle
          key={k}
          label={"Remove " + k}
          on={
            all ||
            parts.includes(k) ||
            (k === "checkpoints" && parts.includes("projects"))
          }
          change={() =>
            choose(
              k === "all"
                ? all
                  ? []
                  : ["all"]
                : toggle(
                    parts.filter((v) => v !== "all"),
                    k,
                  ),
            )
          }
        />
      ))}
      <button
        className="danger"
        disabled={!parts.length}
        onClick={() =>
          run(async () => {
            const d = await api<{
              backups: { bytes: number; count: number };
              projects: number;
              saves: number;
            }>("removal");
            const selected = (
              all
                ? opts.slice(0, -1)
                : parts.includes("projects") && !parts.includes("checkpoints")
                  ? [...parts, "checkpoints"]
                  : parts
            ).map(
              (k) =>
                t("Remove " + k) +
                (k === "backups"
                  ? " · " + d.backups.count + " / " + d.backups.bytes + " B"
                  : k === "projects"
                    ? " · " + d.projects
                    : k === "checkpoints"
                      ? " · " + d.saves
                      : ""),
            );
            if (
              !(await ask(
                selected.join(" · ") +
                  "\n" +
                  t("This cannot be undone. Continue?"),
              ))
            )
              return;
            if (
              all &&
              !(await ask(
                t("Permanently remove all local saves, projects and settings?"),
              ))
            )
              return;
            await mutate("clear", { parts });
            set({ dirtySettings: false });
            if (all || parts.includes("settings"))
              localStorage.removeItem("inspection");
            if (all || parts.includes("history"))
              window.dispatchEvent(new Event("clear-chat"));
            go("Home");
            if (all || parts.includes("settings")) modal("welcome");
          })
        }
      >
        {t("Clear local data")}
      </button>
    </details>
  );
}
