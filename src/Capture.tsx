import { useState, useEffect, useRef } from "react";
import {
  Camera,
  RotateCw,
  CheckCircle2,
  Plus,
  ShieldOff,
  X,
  FolderOpen,
} from "lucide-react";
import {
  api,
  ask,
  get,
  go,
  modal,
  mutate,
  preference,
  run,
  useApp,
  newSave,
  current,
  fail,
  refresh,
} from "./store";
import {
  Box,
  Field,
  Toggle,
  Choice,
  Glyph,
  icons,
  ProjectSelect,
  Loading,
} from "./common";
import {
  blankProject,
  selection,
  scopes,
  categories,
  toggle,
  type Item,
  type Save,
  type Details,
  type Kind,
} from "./model";
import { t } from "./locale";
export function ProjectDialog() {
  const { editProject } = useApp();
  const [p, update] = useState(editProject || blankProject);
  const patch = (v: Partial<typeof p>) => update({ ...p, ...v });
  return (
    <Box title={editProject ? "Edit project" : "Create project"}>
      <Field label="Name" value={p.name} change={(name) => patch({ name })} />
      <div className="pair">
        <Choice
          label="Icon"
          value={p.icon}
          items={Object.keys(icons)}
          change={(icon) => patch({ icon })}
        />
        <Field
          label="Accent"
          type="color"
          value={p.color}
          change={(color) => patch({ color })}
        />
      </div>
      <Field
        label="Description"
        value={p.description}
        change={(description) => patch({ description })}
      />
      <button
        className="surface"
        onClick={() =>
          run(async () =>
            patch({ path: (await api<Item>("pick", { kind: "folder" })).path }),
          )
        }
      >
        <FolderOpen />
        {p.path || t("Choose folder")}
      </button>
      {p.path && (
        <button onClick={() => patch({ path: "" })}>{t("Remove")}</button>
      )}
      <div className="pair">
        <Field
          label="Notes"
          multi
          value={p.notes}
          change={(notes) => patch({ notes })}
        />
        <Field label="Tags" value={p.tags} change={(tags) => patch({ tags })} />
      </div>
      <Toggle
        label="Favorites"
        on={p.favorite}
        change={(favorite) => patch({ favorite })}
      />
      <Choice
        label="Capture scope"
        value={p.scope || "project"}
        items={scopes}
        change={(scope) => patch({ scope })}
      />
      {(["roots", "apps", "domains", "refs", "exclude"] as const).map((key) => (
        <Field
          key={key}
          label={key}
          value={(p[key] ?? []).join("\n")}
          multi
          change={(v) => patch({ [key]: v.split("\n") })}
        />
      ))}
      <p>{t("Scope help")}</p>
      <details>
        <summary>{t("Capture preferences")}</summary>
        <p>{t("Project exclusions")}</p>
        <div className="row wrap">
          {categories.map((k) => (
            <Toggle
              key={k}
              label={k}
              on={p.skip.includes(k)}
              change={() => patch({ skip: toggle(p.skip, k) })}
            />
          ))}
        </div>
      </details>
      <div className="foot">
        <button
          disabled={!p.name.trim()}
          className="primary"
          onClick={() =>
            run(async () => {
              const id = await mutate("project", { project: p });
              go("All Checkpoints", id);
            })
          }
        >
          {t("Save")}
        </button>
      </div>
    </Box>
  );
}
export function Line({ i }: { i: Item }) {
  return (
    <div className="row grow">
      <Glyph i={i} />
      <div className="grow">
        <b>{i.name || i.path}</b>
        <small className="path">
          {i.browser && i.browser + " · " + i.profile?.slice(0, 6) + " · "}
          {i.path}
          {i.kind === "code" ? " · " + (i.line + 1) : ""}
          {i.group ? " · " + i.group : ""}
        </small>
      </div>
    </div>
  );
}
export function Capture({ initial, edit }: { initial: Save; edit: boolean }) {
  const { lib } = useApp(),
    prefs = lib!.prefs;
  const [step, next] = useState(edit ? 1 : 0),
    [s, save] = useState(initial),
    [selected, setSelected] = useState<number[]>([]),
    [loading, load] = useState(false),
    [all, expand] = useState(true);
  const [owned, mark] = useState<number[]>([]),
    [scope, scopeTo] = useState("custom");
  const [custom, setCustom] = useState<number[]>([]);
  const ticket = useRef(0);
  function select(ids: number[]) {
    ticket.current++;
    setSelected(ids);
    save((prev) => ({ ...prev, details: { ...prev.details, shot: "" } }));
  }
  useEffect(() => {
    if (prefs.privacy || !prefs.shots) {
      ticket.current++;
      save((prev) => ({ ...prev, details: { ...prev.details, shot: "" } }));
    }
  }, [prefs.privacy, prefs.shots]);
  const d = s.details;
  const patch = (v: Partial<Details>) =>
    save({ ...s, details: { ...d, ...v } });
  const project = lib!.projects.find((p) => p.id === s.project)!;
  async function scan(id: string) {
    select([]);
    load(true);
    try {
      const data = await api<{
        items: Item[];
        owned: number[];
        custom?: number[];
        git: string;
      }>("scan", {
        project: id,
      });
      save({
        ...s,
        project: id,
        items: data.items,
        slot: id === s.project ? s.slot : 0,
        details: { ...d, git: data.git, shot: "", imported: false },
      });
      const mode =
        get().lib!.projects.find((p) => p.id === id)?.scope || "project";
      scopeTo(mode);
      mark(data.owned ?? []);
      setCustom(data.custom ?? []);
      select(selection(data.items, data.owned ?? [], mode, data.custom));
    } catch (e) {
      fail(e);
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    if (!edit) void scan(initial.project);
  }, []);
  const pick = (kind: Kind) =>
    run(async () => {
      const item = await api<Item>("pick", { kind });
      save({ ...s, items: [...s.items, item] });
      select([...selected, s.items.length]);
    });
  async function submit() {
    if (
      s.id &&
      !edit &&
      !(await ask(t("Overwrite") + " · " + initial.details.name + "?"))
    )
      return;
    load(true);
    try {
      const payload = {
        ...s,
        items: s.items.filter((_, i) => selected.includes(i)),
        details: {
          ...d,
          git:
            !edit &&
            (!s.items.some((i) => i.kind === "code") ||
              s.items.some(
                (i, n) => i.kind === "code" && !selected.includes(n),
              ))
              ? ""
              : d.git,
        },
      };
      const id = edit
        ? await mutate("edit", { id: s.id, updated: s.updated, details: d })
        : await mutate(s.id ? "overwrite" : "create", { save: payload });
      modal(
        edit ? "details" : "saved",
        get().lib!.saves.find((v) => v.id === (id || s.id)),
      );
    } finally {
      load(false);
    }
  }
  async function exclude(i: Item) {
    const rule =
      i.kind === "app"
        ? i.name
        : i.kind === "tab"
          ? new URL(i.path).hostname
          : i.path;
    if (!rule || !(await ask(t("Exclude permanently") + " · " + rule + "?")))
      return;
    await preference({ exclude: [...prefs.exclude, rule] });
    await scan(s.project);
  }
  function updateItem(index: number, patch: Partial<Item>) {
    save({
      ...s,
      items: s.items.map((v, j) => (j === index ? { ...v, ...patch } : v)),
    });
  }
  const slots = Array.from({ length: project.slots }, (_, i) => i + 1).filter(
    (n) =>
      lib!.occupied
        ? !lib!.occupied.some(([key, slot]) => key === s.project && slot === n)
        : !lib!.saves.some(
            (x) => x.project === project.id && x.slot === n && !x.deleted,
          ),
  );
  return (
    <Box
      title={
        edit
          ? "Rename / edit notes"
          : step
            ? "Checkpoint details"
            : "Capture preview"
      }
      locked={loading}
    >
      {!edit && (
        <div className="row muted">
          <span className="badge">{step ? "02" : "01"} / 02</span>
          {t(
            "Save unsaved changes in your editor first. Only references and layouts are saved.",
          )}
        </div>
      )}
      {loading ? (
        <Loading />
      ) : step === 0 ? (
        <>
          {!s.id && (
            <ProjectSelect value={project.id} change={(id) => void scan(id)} />
          )}
          <Choice
            label="Capture scope"
            value={scope}
            items={scopes}
            change={(mode) => {
              scopeTo(mode);
              select(selection(s.items, owned, mode, custom));
            }}
          />
          <div className="row wrap">
            {!selected.length && (
              <small role="status">{t("Select at least one resource")}</small>
            )}
            <button onClick={() => select(s.items.map((_, i) => i))}>
              {t("Select all")}
            </button>
            {selected.length > 0 && (
              <button
                onClick={() =>
                  run(async () => {
                    const refs = [
                      ...new Set(
                        selected
                          .map((n) =>
                            s.items[n].kind === "app"
                              ? s.items[n].key
                              : s.items[n].kind === "tab"
                                ? [
                                    "tab",
                                    s.items[n].browser,
                                    s.items[n].profile,
                                    s.items[n].path,
                                  ].join(":")
                                : s.items[n].path,
                          )
                          .filter(Boolean),
                      ),
                    ];
                    if (
                      !refs.length ||
                      !(await ask(
                        t("Remember references") +
                          " · " +
                          refs.length +
                          "? " +
                          t("Scope help"),
                      ))
                    )
                      return;
                    await mutate("project", {
                      project: { ...project, scope: "custom", refs },
                    });
                    scopeTo("custom");
                    await scan(s.project);
                  })
                }
              >
                {t("Remember references")}
              </button>
            )}
            <button onClick={() => select([])}>{t("Deselect all")}</button>
            <button onClick={() => expand(!all)}>
              {t(all ? "Collapse" : "Expand")}
            </button>
            <span className="grow" />
            <button className="surface" onClick={() => scan(s.project)}>
              <RotateCw />
              {t("Refresh")}
            </button>
          </div>
          {categories.map(
            (k) =>
              s.items.some((i) => i.kind === k) && (
                <details className="panel" key={k} open={all}>
                  <summary>
                    {t(k)} · {s.items.filter((i) => i.kind === k).length}
                  </summary>
                  {s.items.map(
                    (i, n) =>
                      i.kind === k && (
                        <div key={n} className="item row wrap">
                          <label className="grow row">
                            <input
                              type="checkbox"
                              checked={selected.includes(n)}
                              onChange={() => {
                                scopeTo("custom");
                                select(toggle(selected, n));
                                if (d.shot) patch({ shot: "" });
                              }}
                            />
                            <Line i={i} />
                          </label>
                          {k === "app" &&
                            prefs.shots &&
                            !prefs.privacy &&
                            selected.includes(n) && (
                              <button
                                title={t("Preview screenshot")}
                                onClick={() =>
                                  run(async () => {
                                    if (
                                      await ask(
                                        t(
                                          "Capture only this window? Check for sensitive content.",
                                        ),
                                      )
                                    ) {
                                      const seq = ++ticket.current;
                                      const shot = await api<string>(
                                        "thumbnail",
                                        { item: i, project: s.project },
                                      );
                                      if (ticket.current === seq)
                                        save((prev) => ({
                                          ...prev,
                                          details: { ...prev.details, shot },
                                        }));
                                    }
                                  })
                                }
                              >
                                <Camera />
                              </button>
                            )}
                          <button
                            title={t("Exclude permanently")}
                            onClick={() => run(() => exclude(i))}
                          >
                            <ShieldOff />
                          </button>
                          {k === "terminal" && (
                            <div className="pair full">
                              <Field
                                label="Label"
                                value={i.name}
                                change={(name) => updateItem(n, { name })}
                              />
                              <Choice
                                label="Shell"
                                value={i.group || "PowerShell"}
                                items={["PowerShell", "cmd"]}
                                change={(group) => updateItem(n, { group })}
                              />
                            </div>
                          )}
                        </div>
                      ),
                  )}
                </details>
              ),
          )}
          {!s.items.length && <p>{t("No supported items")}</p>}
          <div className="row wrap">
            {(["folder", "document", "app", "terminal"] as const)
              .filter(
                (k) =>
                  (k !== "terminal" || lib!.capabilities?.terminal !== false) &&
                  (k !== "app" ||
                    lib!.capabilities?.os === "linux" ||
                    lib!.capabilities?.os === "macos") &&
                  !prefs.skip.includes(k) &&
                  !project.skip.includes(k),
              )
              .map((k) => (
                <button className="surface" key={k} onClick={() => pick(k)}>
                  <Plus />
                  {t(k)}
                </button>
              ))}
          </div>
          <p>
            {t(
              "Send tabs or editors from a companion within 15 minutes, then refresh.",
            )}
          </p>
        </>
      ) : (
        <>
          <Field
            label="Name"
            value={d.name}
            change={(name) => patch({ name })}
          />
          {!s.id && (
            <Choice
              label="Slot"
              value={String(s.slot)}
              items={[
                ["0", t("First available")],
                ...slots.map((n) => [String(n), String(n)] as [string, string]),
              ]}
              change={(v) => save({ ...s, slot: Number(v) })}
            />
          )}
          <Field
            label="Description"
            value={d.description}
            change={(description) => patch({ description })}
          />
          <div className="pair">
            {(["task", "notes", "next", "blockers"] as const).map((k) => (
              <Field
                key={k}
                label={k}
                value={d[k]}
                change={(v) => patch({ [k]: v })}
                multi
              />
            ))}
          </div>
          <Field
            label="Tags"
            value={d.tags}
            change={(tags) => patch({ tags })}
          />
          <div className="row wrap">
            {(["favorite", "pinned", "protected"] as const).map((k) => (
              <Toggle
                key={k}
                label={k}
                on={d[k]}
                change={(v) => patch({ [k]: v })}
              />
            ))}
          </div>
        </>
      )}
      {d.shot && (
        <div>
          <img
            className="preview"
            alt={t("Preview screenshot")}
            src={"data:image/jpeg;base64," + d.shot}
          />
          <button onClick={() => patch({ shot: "" })}>
            <X />
            {t("Remove")}
          </button>
        </div>
      )}
      {!loading && (
        <div className="foot">
          {!edit && step === 1 && (
            <button onClick={() => next(0)}>{t("Back")}</button>
          )}
          <button
            className="primary"
            disabled={(!edit && !selected.length) || (!!step && !d.name.trim())}
            onClick={() => (step ? run(submit) : next(1))}
          >
            {step ? t("Save") : t("Next") + " · " + selected.length}
          </button>
        </div>
      )}
    </Box>
  );
}
export function Saved({ s }: { s: Save }) {
  return (
    <Box title="Checkpoint">
      <CheckCircle2 className="success" />
      <h2>{t("Checkpoint saved successfully")}</h2>
      <div className="foot">
        <button onClick={() => go("Home")}>{t("Home")}</button>
        <button onClick={() => newSave(s.project)}>
          {t("Create another")}
        </button>
        <button className="primary" onClick={() => modal("details", s)}>
          {t("View details")}
        </button>
      </div>
    </Box>
  );
}
export function Transfer({ s }: { s?: Save }) {
  const [password, pass] = useState(""),
    [preview, show] = useState<Save>(),
    [project, choose] = useState(current().id),
    [busy, wait] = useState(false);
  async function submit() {
    wait(true);
    try {
      if (s) {
        await api("export", { password, id: s.id });
        modal();
      } else if (preview) {
        const id = await api<string>("accept", { token: preview.id, project });
        const lib = await refresh();
        modal(
          "details",
          lib.saves.find((x) => x.id === id),
        );
      } else show(await api<Save>("import", { password }));
    } finally {
      pass("");
      wait(false);
    }
  }
  return (
    <Box title={s ? "Export" : "Import"} locked={busy}>
      {preview ? (
        <>
          <h3>{preview.details.name}</h3>
          <p>{preview.details.description}</p>
          <p className="warning">
            {t(
              "Imported references require review. Map apps and locate local files before use.",
            )}
          </p>
          {preview.items.map((i, k) => (
            <Line key={k} i={i} />
          ))}
          <ProjectSelect value={project} change={choose} />
        </>
      ) : (
        <>
          <p>
            {t(
              "Encrypted .checkpoint file · Use at least 12 characters. Keep this passphrase safe.",
            )}
          </p>
          <Field
            label="Passphrase"
            type="password"
            value={password}
            change={pass}
          />
        </>
      )}
      {busy ? (
        <Loading />
      ) : (
        <div className="foot">
          <button
            className="primary"
            disabled={!preview && password.length < 12}
            onClick={() => run(submit)}
          >
            {t(preview ? "Confirm" : s ? "Export" : "Preview")}
          </button>
        </div>
      )}
    </Box>
  );
}
