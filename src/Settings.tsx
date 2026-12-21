import { useState } from "react";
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
  "Help",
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
      <Toggle
        label="Allow window screenshots after preview"
        on={p.shots}
        change={(shots) => patch({ shots })}
      />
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
          <p>
            {t(
              "Metadata stays on this PC, protected by your Windows account. Anyone using your unlocked account can access it.",
            )}
          </p>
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
    page === "Settings" ? "General" : page,
  );
  const [p, change] = useState(lib!.prefs),
    [project, pick] = useState(current().id),
    [extension, ext] = useState(""),
    [browser, browse] = useState("chrome");
  const pr = lib!.projects.find((x) => x.id === project)!;
  const [interval, every] = useState(pr.auto);
  const patch = (v: Partial<Prefs>) => change({ ...p, ...v });
  const bool = (key: keyof Prefs, label: string) => (
    <Toggle label={label} on={!!p[key]} change={(v) => patch({ [key]: v })} />
  );
  const conflict = new Set(p.shortcuts).size < 6;
  async function apply() {
    if (section === "Auto save" && interval > 0 && !p.approved)
      throw t("Approve capture preferences first");
    await preference(p);
    if (section === "Auto save")
      await mutate("project", { project: { ...pr, auto: interval } });
    toast("Settings saved");
  }
  return (
    <div className="settings">
      <nav className="stack">
        {sections.map((k) => (
          <button
            key={k}
            className={section === k ? "active" : ""}
            onClick={() => choose(k)}
          >
            {t(k)}
          </button>
        ))}
      </nav>
      <section className="stack panel">
        <div className="row">
          <h2 className="grow">{t(section)}</h2>
          {section !== "Help" && (
            <button
              className="primary"
              disabled={conflict}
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
            {bool("startup", "Launch at sign-in")}
          </>
        )}
        {section === "Appearance" && (
          <>
            <Choice
              label="Theme"
              value={p.theme}
              items={["system", "dark", "light"]}
              change={(theme) => patch({ theme })}
            />
            <Field
              label="Accent"
              type="color"
              value={p.accent}
              change={(accent) => patch({ accent })}
            />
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
            {bool("position", "Restore window positions")}
            {bool("reuse", "Reuse open windows")}
            {bool("confirm", "Confirm before opening")}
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
              {[0, 5, 15, 30, 60].map((v) => (
                <button
                  className={interval === v ? "active" : "surface"}
                  key={v}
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
            <p>
              {t(
                "Metadata stays on this PC, protected by your Windows account. Anyone using your unlocked account can access it.",
              )}
            </p>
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
            <button
              className="danger"
              onClick={() =>
                run(async () => {
                  if (
                    (await ask(
                      t(
                        "Permanently remove all local saves, projects and settings?",
                      ),
                    )) &&
                    (await ask(t("This cannot be undone. Continue?")))
                  ) {
                    await mutate("clear");
                    go("Home");
                    modal("welcome");
                  }
                })
              }
            >
              {t("Clear local data")}
            </button>
          </>
        )}
        {section === "Integrations" && (
          <>
            <h3>Chrome · Edge</h3>
            <p>
              {t(
                "Load extensions/browser unpacked, enable tabs in Capture and register its ID here.",
              )}
            </p>
            <Choice
              label="Browser"
              value={browser}
              change={browse}
              items={["chrome", "edge"]}
            />
            <Field label="Extension ID" value={extension} change={ext} />
            <button
              className="surface"
              disabled={!extension}
              onClick={() =>
                run(async () => {
                  await api("register", { browser, extension });
                  toast("Done");
                })
              }
            >
              {t("Register")}
            </button>
            <h3>Visual Studio Code · Git</h3>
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
            {p.shortcuts.map((key, i) => (
              <label className="row" key={i}>
                <span className="grow">{t(names[i])}</span>
                <input
                  className="key"
                  readOnly
                  value={key}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.altKey) && e.key.length === 1) {
                      e.stopPropagation();
                      e.preventDefault();
                      patch({
                        shortcuts: p.shortcuts.map((k, n) =>
                          i === n ? keyName(e.nativeEvent) : k,
                        ),
                      });
                    }
                  }}
                />
              </label>
            ))}
            {conflict && <p className="warning">{t("Shortcut conflict")}</p>}
            <button onClick={() => patch({ shortcuts: defaults })}>
              {t("Reset")}
            </button>
          </>
        )}
        {section === "Storage" && (
          <>
            <h3>SQLite · {(lib!.bytes / 1048576).toFixed(2)} MB</h3>
            <small className="path">%LOCALAPPDATA%\\app.checkpoint.local</small>
            <p>
              {t(
                "Backups require the original Windows account. Export individual checkpoints to move between computers.",
              )}
            </p>
            <button
              className="surface"
              onClick={() =>
                run(async () => {
                  await api("backup");
                  toast("Done");
                })
              }
            >
              {t("Create backup")}
            </button>
            <button className="surface" onClick={() => modal("import")}>
              {t("Import")}
            </button>
          </>
        )}
        {section === "Help" && (
          <>
            <h3>Checkpoint 0.1.0</h3>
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
            <p>
              {t(
                "Metadata stays on this PC, protected by your Windows account. Anyone using your unlocked account can access it.",
              )}
            </p>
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
