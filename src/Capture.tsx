import { useState, useEffect, useEffectEvent, useRef } from "react";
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
  Passphrases,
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
  identity,
  reconcileScan,
  validPassphrase,
  type ScanResult,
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
        <p>{t("Choose what to save")}</p>
        <div className="row wrap">
          {categories.map((k) => (
            <Toggle
              key={k}
              label={k}
              on={!p.skip.includes(k)}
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
  const ticket = useRef(0),
    scanTicket = useRef(0),
    submitted = useRef(false);
  const omitted = useRef(new Set<string>());
  const [search, filter] = useState("");
  const [retained, retain] = useState<number[]>([]);
  const [reviewed, review] = useState(false);
  const dirty = useRef(false);
  function remember(ids: number[]) {
    dirty.current = true;
    scopeTo("custom");
    for (let n = 0; n < s.items.length; n++) {
      const key = identity(s.items[n]);
      if (ids.includes(n)) omitted.current.delete(key);
      else omitted.current.add(key);
    }
    select(ids);
  }
  async function dismiss() {
    if (!dirty.current || (await ask(t("Discard changes?")))) modal();
  }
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
  const patch = (v: Partial<Details>) => {
    dirty.current = true;
    save((prev) => ({ ...prev, details: { ...prev.details, ...v } }));
  };
  const project = lib!.projects.find((p) => p.id === s.project)!;
  async function scan(id: string, forceMode?: string) {
    const request = ++scanTicket.current;
    const same = id === s.project;
    const previous = same ? s.items : [];
    const checked = reviewed ? selected : previous.map((_, n) => n);
    ticket.current++;
    save((prev) => ({ ...prev, details: { ...prev.details, shot: "" } }));
    load(true);
    try {
      const data = await api<ScanResult>("scan", { project: id, previous });
      if (request !== scanTicket.current) return;
      if (!same) omitted.current.clear();
      const mode =
        forceMode ??
        (same && reviewed
          ? scope
          : get().lib!.projects.find((p) => p.id === id)?.scope || "project");
      const merged = reconcileScan(
        previous,
        checked,
        data,
        mode,
        omitted.current,
      );
      save((prev) => ({
        ...prev,
        project: id,
        slot: same ? prev.slot : 0,
        items: merged.items,
        details: { ...prev.details, git: data.git, shot: "" },
      }));
      mark(data.owned ?? []);
      setCustom(data.custom ?? []);
      scopeTo(mode);
      retain(merged.retained);
      review(true);
      setSelected(merged.selected);
    } catch (e) {
      if (request === scanTicket.current) fail(e);
    } finally {
      if (request === scanTicket.current) load(false);
    }
  }
  const firstScan = useEffectEvent(() => void scan(initial.project));
  useEffect(() => {
    if (!edit) firstScan();
    return () => {
      scanTicket.current++;
      ticket.current++;
    };
  }, [edit, initial.project]);
  const pick = (kind: Kind) =>
    run(async () => {
      load(true);
      try {
        const item = await api<Item>("pick", { kind });
        const n = s.items.findIndex(
          (other) => identity(item) === identity(other),
        );
        const index = n < 0 ? s.items.length : n;
        const items = [...s.items];
        items[index] = { ...item, origin: "manual" };
        save((prev) => ({ ...prev, items }));
        dirty.current = true;
        omitted.current.delete(identity(item));
        select([...new Set([...selected, index])]);
      } finally {
        load(false);
      }
    });
  const matches = (item: Item) =>
    (item.name + " " + item.path)
      .toLowerCase()
      .includes(search.trim().toLowerCase());
  async function submit() {
    if (submitted.current || loading) return;
    if (
      s.id &&
      !edit &&
      !(await ask(t("Overwrite") + " · " + initial.details.name + "?"))
    )
      return;
    if (submitted.current) return;
    submitted.current = true;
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
      const savedId = id || s.id;
      modal(
        edit ? "details" : "saved",
        get().lib!.saves.find((v) => v.id === savedId) ??
          (await api<Save>("full", { id: savedId })),
      );
    } finally {
      submitted.current = false;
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
    dirty.current = true;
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
      close={() => run(dismiss)}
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
          {s.id && (
            <p>
              {t("Overwrite")} · <bdi>{initial.details.name}</bdi> ·{" "}
              {initial.items.length} → {selected.length}
            </p>
          )}
          {retained.length > 0 && (
            <p className="warning">
              {t("Review retained resources")} · {retained.length}
            </p>
          )}
          <input
            type="search"
            aria-label={t("Search resources")}
            placeholder={t("Search resources")}
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
          {!selected.length && (
            <div className="row wrap">
              <p>{t("No matching resources")}</p>
              <button
                className="surface"
                onClick={() => {
                  scopeTo("workspace");
                  select(selection(s.items, owned, "workspace"));
                }}
              >
                {t("workspace")}
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    if (!dirty.current || (await ask(t("Discard changes?"))))
                      modal("project", undefined, project);
                  })
                }
              >
                {t("Edit project")}
              </button>
            </div>
          )}
          <div className="row wrap">
            {!selected.length && (
              <small role="status">{t("Select at least one resource")}</small>
            )}
            <button onClick={() => remember(s.items.map((_, i) => i))}>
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
                    await scan(s.project, "custom");
                  })
                }
              >
                {t("Remember references")}
              </button>
            )}
            <button onClick={() => remember([])}>{t("Deselect all")}</button>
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
              s.items.some((i) => i.kind === k && matches(i)) && (
                <details className="panel" key={k} open={all}>
                  <summary>
                    {t(k)} · {s.items.filter((i) => i.kind === k).length}
                  </summary>
                  <button
                    className="link"
                    onClick={() => {
                      const ids = s.items.flatMap((item, n) =>
                        item.kind === k && matches(item) ? [n] : [],
                      );
                      remember(
                        ids.every((n) => selected.includes(n))
                          ? selected.filter((n) => !ids.includes(n))
                          : [...new Set([...selected, ...ids])],
                      );
                    }}
                  >
                    {t("Toggle category")}
                  </button>
                  {s.items.map(
                    (i, n) =>
                      i.kind === k &&
                      matches(i) && (
                        <div key={n} className="item row wrap">
                          <label className="grow row">
                            <input
                              type="checkbox"
                              checked={selected.includes(n)}
                              onChange={() => {
                                remember(toggle(selected, n));
                              }}
                            />
                            <Line i={i} />
                            {retained.includes(n) && (
                              <small>{t("Retained")}</small>
                            )}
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
          <details>
            <summary>{t("Additional details")}</summary>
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
          </details>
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
            disabled={
              (!edit && (!reviewed || !selected.length)) ||
              (!!step && !d.name.trim())
            }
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
    [confirm, repeat] = useState(""),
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
      repeat("");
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
          <Passphrases
            value={password}
            setValue={pass}
            confirm={s ? confirm : undefined}
            repeat={repeat}
          />
        </>
      )}
      {busy ? (
        <Loading />
      ) : (
        <div className="foot">
          <button
            className="primary"
            disabled={
              !preview &&
              (!validPassphrase(password) || (!!s && password !== confirm))
            }
            onClick={() => run(submit)}
          >
            {t(preview ? "Confirm" : s ? "Export" : "Preview")}
          </button>
        </div>
      )}
    </Box>
  );
}
