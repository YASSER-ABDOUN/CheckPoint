import { useRef, useState, useEffect, type MouseEvent } from "react";
import {
  Play,
  Star,
  Lock,
  Ellipsis,
  Plus,
  Upload,
  Zap,
  LayoutGrid,
  List,
  History,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
  Copy,
  PanelRight,
  PanelRightClose,
  CheckCircle2,
  Pin,
  ScanLine,
} from "lucide-react";
import {
  useApp,
  get,
  set,
  modal,
  go,
  full,
  more,
  findRows,
  loadRows,
  type RefRow,
  archive,
  bulk,
  current,
  rolling,
  mutate,
  run,
  ask,
  newSave,
  visible,
  saveAction,
  api,
} from "./store";
import { Loading, SymbolIcon, time, Empty, Glyph } from "./common";
import { type Save, type Project, hasTags } from "./model";
import { t } from "./locale";
import { Line } from "./Capture";
type Health = "Ready" | "Partial" | "Missing";
const availability = new Map<string, Health>();
function healthOf(rows: { ok: boolean }[]): Health {
  if (!rows.length || !rows.some((x) => x.ok)) return "Missing";
  return rows.every((x) => x.ok) ? "Ready" : "Partial";
}
function matchHealth(key: string, mode: string) {
  const state = availability.get(key);
  return (
    mode === "All" ||
    !state ||
    Date.now() - (checkedAt.get(key) ?? 0) > 300000 ||
    mode === state
  );
}
const checkedAt = new Map<string, number>();
function badge(s: Save) {
  return s.kind === "manual"
    ? t("Slot") + " " + String(s.slot).padStart(2, "0")
    : t(s.kind);
}
export function Restore({ s }: { s: Save }) {
  return (
    <button className="primary" onClick={() => modal("restore", s)}>
      <Play fill="currentColor" />
      {t("Restore")}
    </button>
  );
}
export function Menu({ s }: { s: Save }) {
  const [open, show] = useState(false);
  const d = s.details;
  const actions: Record<string, () => void> = {
    "View details": () => modal("details", s),
    "Selective restore": () => modal("selective", s),
    "Rename / edit notes": () => modal("edit", s),
    Duplicate: () => void run(() => saveAction(s, "Duplicate")),
    Compare: () => modal("compare", s),
    Versions: () => modal("versions", s),
    [d.pinned ? "Unpin" : "Pin"]: () => void run(() => saveAction(s, "pinned")),
    [d.protected ? "Unlock" : "Protect"]: () =>
      void run(() => saveAction(s, d.protected ? "Unlock" : "protected")),
    Overwrite: () => void run(() => saveAction(s, "Overwrite")),
    Export: () => modal("export", s),
    Trash: () => void run(() => saveAction(s, "Trash")),
  };
  const [placement, place] = useState({ up: false, room: 0 });
  function toggle(e: MouseEvent<HTMLButtonElement>) {
    const button = e.currentTarget;
    const bounds = (
      button.closest(".scroll, dialog") ?? document.documentElement
    ).getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    const above = anchor.top - bounds.top;
    const below = bounds.bottom - anchor.bottom;
    place({ up: above > below, room: Math.max(above, below) - 8 });
    show(!open);
  }
  return (
    <div
      className="menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") show(false);
      }}
    >
      <button title={t("More")} aria-expanded={open} onClick={toggle}>
        <Ellipsis />
      </button>
      {open && (
        <div
          className={"popover " + (placement.up ? "up" : "")}
          style={{ maxHeight: placement.room }}
        >
          {Object.entries(actions).map(([label, fn]) => (
            <button
              key={label}
              disabled={
                (d.protected &&
                  [
                    "Rename / edit notes",
                    "Pin",
                    "Unpin",
                    "Overwrite",
                    "Trash",
                  ].includes(label)) ||
                (label === "Overwrite" && s.kind !== "manual")
              }
              onClick={() => {
                show(false);
                fn();
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Row({
  s,
  checked,
  mark,
  selected,
}: {
  s: Save;
  checked: boolean;
  mark: () => void;
  selected?: string;
}) {
  const project = get().lib!.projects.find((p) => p.id === s.project);
  const captured = s.details.captured || s.created || s.updated;
  const d = s.details,
    stale =
      Date.now() - (checkedAt.get(s.id + s.updated) ?? Date.now()) > 300000,
    ready = stale ? undefined : availability.get(s.id + s.updated);
  return (
    <article
      className={"entry row " + (s.id === selected ? "selected" : "")}
      onContextMenu={(e) => {
        e.preventDefault();
        const b =
          e.currentTarget.querySelector<HTMLButtonElement>(".menu>button");
        b?.focus();
        b?.click();
      }}
    >
      <input
        type="checkbox"
        aria-label={d.name}
        disabled={s.details.protected && !s.deleted}
        checked={checked}
        onChange={mark}
      />
      <button
        className="row grow entryTitle start"
        onDoubleClick={() => modal("details", s)}
        onClick={() => set({ selected: s.id })}
      >
        {project && <SymbolIcon p={project} />}
        <span className="grow">
          <b>
            {d.pinned && <Pin />}
            {d.protected && <Lock />}
            {d.name}
          </b>
          <small>
            <bdi>{project?.name}</bdi> · <bdi>{badge(s)}</bdi>
            {d.next || d.notes ? " / " + (d.next || d.notes) : ""}
          </small>
        </span>
        <span
          className="row count"
          title={s.items
            .map((i) => i.name)
            .slice(0, 8)
            .join(", ")}
        >
          {s.items.slice(0, 3).map((i, n) => (
            <Glyph key={n} i={i} />
          ))}
          {s.items.length}
        </span>
        <small title={time(captured)}>{time(captured, true)}</small>
      </button>
      {ready === undefined && (
        <small
          className="unknown"
          title={t(stale ? "Stale result" : "Unknown")}
        >
          ○
        </small>
      )}
      {ready !== undefined && (
        <span
          title={t(ready === "Missing" ? "Needs attention" : ready)}
          className={ready === "Ready" ? "success" : "warning"}
        >
          {ready === "Ready" ? <CheckCircle2 size={14} /> : "!"}
        </span>
      )}
      {!s.deleted ? (
        <>
          <button
            title={t("Favorites")}
            disabled={d.protected}
            onClick={() => run(() => saveAction(s, "favorite"))}
          >
            <Star className={d.favorite ? "gold" : ""} />
          </button>
          <button
            title={t("Restore preview")}
            onClick={() => modal("restore", s)}
          >
            <Play />
          </button>
          <Menu s={s} />
        </>
      ) : (
        <>
          <button onClick={() => run(() => saveAction(s, "Recover"))}>
            {t("Recover")}
          </button>
          <button
            className="danger"
            disabled={d.protected}
            title={t("Purge")}
            onClick={() => run(() => bulk("Purge", [s]))}
          >
            <Trash2 />
          </button>
        </>
      )}
    </article>
  );
}
function Inspector({ s }: { s: Save }) {
  const [loaded, show] = useState<Save>(),
    [maxRows, moreItems] = useState(60),
    [health, report] = useState<{ ok: boolean; msg: string }[]>();
  const [width, resize] = useState(
    Number(localStorage.getItem("inspection")) || 324,
  );
  const [issue, error] = useState(false);
  const inspectTicket = useRef(0);
  useEffect(() => {
    let active = true;
    inspectTicket.current++;
    error(false);
    moreItems(60);
    show(undefined);
    report(undefined);
    void full(s)
      .then((data) => {
        if (active) show(data);
      })
      .catch(() => {
        if (active) error(true);
      });
    return () => {
      active = false;
    };
  }, [s]);
  const d = loaded?.details;
  function adjust(n: number) {
    const w = Math.max(254, Math.min(n, 500));
    resize(w);
    localStorage.setItem("inspection", String(w));
  }
  return (
    <section className="inspector" style={{ width }}>
      <div
        className="grip"
        role="separator"
        aria-orientation="vertical"
        aria-label={t("Details")}
        tabIndex={0}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key))
            adjust(
              width +
                (e.key === "ArrowLeft" ? 20 : -20) *
                  (document.dir === "rtl" ? -1 : 1),
            );
        }}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId))
            adjust(document.dir === "rtl" ? e.clientX : innerWidth - e.clientX);
        }}
      />
      <div className="stack scroll inspectBody">
        {issue ? (
          <p className="warning">{t("CP-101")}</p>
        ) : !loaded || !d ? (
          <Loading />
        ) : (
          <>
            <div className="row">
              <small className="grow">
                {t("Details")} / {badge(loaded)}
              </small>
              {!s.deleted && <Menu s={loaded} />}
            </div>
            <h2 dir="auto">{d.name}</h2>
            <p>
              <bdi>
                {get().lib!.projects.find((p) => p.id === s.project)?.name}
              </bdi>{" "}
              · <bdi>{time(s.details.captured || s.created || s.updated)}</bdi>
            </p>
            {d.shot && (
              <img
                className="preview"
                src={"data:image/jpeg;base64," + d.shot}
                alt=""
              />
            )}
            {!s.deleted ? (
              <div className="row wrap">
                <Restore s={loaded} />
                <button
                  className="surface"
                  title={t("Run health check")}
                  onClick={() =>
                    run(async () => {
                      const ticket = ++inspectTicket.current;
                      const list = await api<{ ok: boolean; msg: string }[]>(
                        "preview",
                        { id: s.id },
                      );
                      if (ticket !== inspectTicket.current) return;
                      availability.set(s.id + s.updated, healthOf(list));
                      checkedAt.set(s.id + s.updated, Date.now());
                      report(list);
                    })
                  }
                >
                  <ScanLine />
                  {t("Health")}
                </button>
              </div>
            ) : (
              <button onClick={() => run(() => saveAction(s, "Recover"))}>
                {t("Recover")}
              </button>
            )}
            {health && (
              <p className={health.every((r) => r.ok) ? "success" : "warning"}>
                {health.filter((r) => r.ok).length} / {health.length}{" "}
                {t("Ready")}
              </p>
            )}
            {(
              [
                "task",
                "next",
                "notes",
                "description",
                "blockers",
                "tags",
              ] as const
            ).map(
              (k) =>
                d[k] && (
                  <div key={k}>
                    <b>{t(k)}</b>
                    <p dir="auto" className="pre">
                      {d[k]}
                    </p>
                  </div>
                ),
            )}
            <div className="row wrap">
              <button
                className="start"
                onClick={() => modal("details", loaded)}
              >
                {t("View details")}
              </button>
              <button onClick={() => modal("versions", loaded)}>
                <History />
                {t("Versions")}
              </button>
            </div>
            <h3>
              {t("Resources")} · {loaded.items.length}
            </h3>
            {loaded.items.slice(0, maxRows).map((i, n) => (
              <div key={n}>
                <Line i={i} />
                {health?.[n] && (
                  <small className={health[n].ok ? "success" : "warning"}>
                    {t(health[n].msg)}
                  </small>
                )}
              </div>
            ))}
            {loaded.items.length > maxRows && (
              <button onClick={() => moreItems((n) => n + 60)}>
                {t("Load more")}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
export function Projects() {
  const lib = useApp((s) => s.lib)!;
  async function duplicate(p: Project) {
    await mutate("duplicateProject", { id: p.id });
  }
  return (
    <>
      <div className="row">
        <h2 className="grow">{t("Projects")}</h2>
        <button className="surface" onClick={() => modal("project")}>
          <Plus />
          {t("Create project")}
        </button>
      </div>
      {lib.projects
        .filter((p) => !!p.archived === (get().page === "Archived"))
        .map((p) => (
          <section key={p.id} className="panel row wrap">
            <button
              className="grow start"
              onClick={() => go("All Checkpoints", p.id)}
            >
              <SymbolIcon p={p} />
              <div>
                <h3>{p.name}</h3>
                <p>{p.description || p.path || p.tags || time(p.updated)}</p>
              </div>
            </button>
            <small>
              {p.archived ? t("Archived") : p.slots + " " + t("Slots")}
              {!!p.auto && (
                <>
                  {" "}
                  · {t("Auto save")} {p.auto} min
                </>
              )}
              {lib.stats?.[p.id] && (
                <>
                  {" "}
                  · {lib.stats[p.id][0]} {t("All Checkpoints")} ·{" "}
                  {time(lib.stats[p.id][1])}
                </>
              )}
            </small>
            {!p.archived && (
              <button
                title={t("Quick save")}
                onClick={() => run(() => rolling("quick", p.id))}
              >
                <Zap />
              </button>
            )}
            <button
              title={t("Favorites")}
              onClick={() =>
                run(() =>
                  mutate("project", {
                    project: { ...p, favorite: !p.favorite },
                  }),
                )
              }
            >
              <Star className={p.favorite ? "gold" : ""} />
            </button>
            <button
              title={t("Edit")}
              onClick={() => modal("project", undefined, p)}
            >
              <Pencil />
            </button>
            <button
              title={t("Duplicate")}
              onClick={() => run(() => duplicate(p))}
            >
              <Copy />
            </button>
            <button
              title={t(p.archived ? "Recover" : "Archive")}
              disabled={
                !p.archived &&
                lib.projects.filter((x) => !x.archived).length === 1
              }
              onClick={() => run(() => archive(p))}
            >
              {p.archived ? <ArchiveRestore /> : <Archive />}
            </button>
            <button
              title={t("Delete project")}
              disabled={
                lib.projects.filter((x) => !x.archived).length === 1 &&
                !p.archived
              }
              onClick={() =>
                run(async () => {
                  if (
                    await ask(
                      t(
                        "Delete project and its saved checkpoints? Original files are untouched.",
                      ) +
                        " " +
                        p.name,
                    )
                  )
                    await mutate("deleteProject", { id: p.id });
                })
              }
            >
              <Trash2 />
            </button>
          </section>
        ))}
    </>
  );
}
function Timeline() {
  const [records, update] = useState<Save[]>([]);
  useEffect(() => {
    const lib = get().lib!;
    if (!lib.capabilities) return;
    void run(async () => {
      const ids = Array.from(new Set(lib.events.map((e) => e.target)));
      const all: Save[] = [];
      for (let n = 0; n < ids.length; n += 80)
        all.push(...(await loadRows(ids.slice(n, n + 80).map((k) => [k, 0]))));
      update(all);
    });
  }, []);
  const { lib, project } = get(),
    today = new Date();
  today.setHours(0, 0, 0, 0);
  const groups = ["Today", "Yesterday", "This week", "This month", "Older"];
  return (
    <>
      {groups.map((group, n) => {
        const rows = lib!.events.flatMap((e) => {
          const s =
            records.find((s) => s.id === e.target) ??
            lib!.saves.find((s) => s.id === e.target);
          if (!s || (project && s.project !== project)) return [];
          const date = new Date(e.time),
            diff = Math.round((+today - date.setHours(0, 0, 0, 0)) / 86400000);
          const i =
            diff <= 0
              ? 0
              : diff === 1
                ? 1
                : diff <= (today.getDay() + 6) % 7
                  ? 2
                  : date.getMonth() === today.getMonth() &&
                      date.getFullYear() === today.getFullYear()
                    ? 3
                    : 4;
          return i === n ? [{ s, e }] : [];
        });
        return rows.length ? (
          <section className="stack" key={group}>
            <h2>{t(group)}</h2>
            {rows.map(({ s, e }, i) => (
              <button
                className="surface start"
                key={i}
                onClick={() => modal("details", s)}
              >
                <History />
                {t(e.action)} · {badge(s)}
                <b className="grow">{s.details.name}</b>
                <small>{time(e.time)}</small>
              </button>
            ))}
          </section>
        ) : null;
      })}
      {!lib!.events.length && <Empty title="No activity yet" />}
    </>
  );
}
export function LibraryPage() {
  const { lib, page, query, project } = useApp();
  const [inspector, toggle] = useState(true),
    [limit, extend] = useState(40),
    [checked, mark] = useState<string[]>([]);
  const [list, layout] = useState(true),
    [sort, order] = useState("Date"),
    [filter, choose] = useState("All types"),
    [tag, tags] = useState("");
  const p = lib!.projects.find((p) => p.id === project);
  const saves = visible(lib!);
  const [availabilityMode, filterAvailability] = useState("All"),
    [checking, checkingNow] = useState(false);
  const home = page === "Home",
    native = !!lib!.capabilities;
  const [keys, indexRows] = useState<RefRow[]>([]),
    [rows, display] = useState<Save[]>([]),
    [progress, progressTo] = useState(0),
    [loading, setLoading] = useState(false);
  const [quickProject, pickQuick] = useState(current().id);
  const quick =
    lib!.projects.find((v) => !v.archived && v.id === quickProject) ??
    current();
  const cancel = useRef(0);
  useEffect(() => {
    mark([]);
    if (!native) {
      if (page === "Timeline" && lib!.saves.length < (lib!.total ?? 0))
        void run(more);
      return;
    }
    let alive = true;
    availability.clear();
    checkedAt.clear();
    setLoading(true);
    display([]);
    indexRows([]);
    extend(40);
    filterAvailability("All");
    checkingNow(false);
    const timer = setTimeout(
      () =>
        run(async () => {
          try {
            const ids = await findRows({
              page,
              project,
              query,
              filter,
              sort,
              tag,
            });
            if (alive) indexRows(ids);
          } finally {
            if (alive) setLoading(false);
          }
        }),
      query || tag ? 85 : 0,
    );
    return () => {
      alive = false;
      cancel.current++;
      clearTimeout(timer);
    };
  }, [lib, page, project, query, filter, sort, tag]);
  const filtered = keys.filter(([id, ts]) =>
    matchHealth(id + ts, availabilityMode),
  );
  useEffect(() => {
    if (!native) return;
    let alive = true;
    void run(async () => {
      const next: Save[] =
        rows.length <= limit &&
        rows.every(
          (s, n) => s.id === filtered[n]?.[0] && s.updated === filtered[n]?.[1],
        )
          ? [...rows]
          : [];
      for (let i = next.length; i < Math.min(filtered.length, limit); i += 40) {
        if (!alive) return;
        next.push(
          ...(await loadRows(filtered.slice(i, Math.min(i + 40, limit)))),
        );
      }
      if (alive) display(next);
    });
    return () => {
      alive = false;
    };
  }, [keys, limit, availabilityMode]);
  async function verify(mode: string) {
    if (mode === "All") {
      mark([]);
      filterAvailability(mode);
      return;
    }
    const token = ++cancel.current;
    checkingNow(true);
    progressTo(0);
    let n = 0,
      done = 0;
    mark([]);
    const targets: RefRow[] = native
      ? keys
      : saves.map((s) => [s.id, s.updated]);
    async function worker() {
      while (token === cancel.current && n < targets.length) {
        const [id, ts] = targets[n++];
        try {
          const checks = await api<{ ok: boolean }[]>("preview", { id });
          if (token !== cancel.current) return;
          checkedAt.set(id + ts, Date.now());
          availability.set(id + ts, healthOf(checks));
        } catch {
          if (token !== cancel.current) return;
          availability.delete(id + ts);
        }
        progressTo(++done);
      }
    }
    try {
      await Promise.all([worker(), worker()]);
      if (token === cancel.current) {
        extend(40);
        filterAvailability(mode);
      }
    } finally {
      if (token === cancel.current) checkingNow(false);
    }
  }
  const selected = useApp((st) => st.selected);
  if (page === "Archived") return <Projects />;
  if (page === "Projects" && !query) return <Projects />;
  if (page === "Timeline" && !query) return <Timeline />;
  const results = native
    ? rows
    : (page === "Recently Deleted"
        ? lib!.saves.filter((s) => s.deleted)
        : p
          ? lib!.saves.filter((s) => s.project === p.id && !s.deleted)
          : saves
      )
        .filter(
          (s) =>
            matchHealth(s.id + s.updated, availabilityMode) &&
            (page !== "Favorites" || s.details.favorite) &&
            (!tag || hasTags(s.details.tags, tag)) &&
            (filter === "All types" ||
              s.kind === filter ||
              (filter === "Protected" && s.details.protected) ||
              (filter === "Favorites" && s.details.favorite) ||
              (filter === "Imported" && s.details.imported)) &&
            [
              s.details.name,
              s.details.task,
              s.details.next,
              s.details.notes,
              s.details.tags,
              s.details.description,
              ...s.items.map((i) => i.name),
              lib!.projects.find((p) => p.id === s.project)?.name,
            ]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .sort(
          (a, b) =>
            Number(b.details.pinned) - Number(a.details.pinned) ||
            (sort === "Name"
              ? a.details.name.localeCompare(b.details.name)
              : sort === "Slot"
                ? a.slot - b.slot
                : (b.details.captured || b.created) -
                  (a.details.captured || a.created)),
        );
  const slots =
    p &&
    !p.archived &&
    !query &&
    page === "All Checkpoints" &&
    !tag &&
    availabilityMode === "All" &&
    ["All types", "manual"].includes(filter)
      ? Array.from({ length: p.slots }, (_, i) => i + 1).filter((n) =>
          lib!.occupied
            ? !lib!.occupied.some(([id, slot]) => id === p.id && slot === n)
            : !results.some((s) => s.slot === n),
        )
      : [];
  const focus = results.find((v) => v.id === selected) ?? results[0];
  const trash = page === "Recently Deleted";
  const eligible = results
    .slice(0, home ? 12 : limit)
    .filter((v) => trash || !v.details.protected);
  const batch = eligible.filter((v) => checked.includes(v.id));
  async function emptyTrash() {
    const all: Save[] = [];
    if (native) {
      const ids = await findRows({ page: "Recently Deleted" });
      for (let n = 0; n < ids.length; n += 80) {
        const group = ids.slice(n, n + 80),
          page = await loadRows(group);
        if (
          page.length !== group.length ||
          page.some(
            (s, i) =>
              s.id !== group[i][0] || s.updated !== group[i][1] || !s.deleted,
          )
        )
          throw "Refresh library";
        all.push(...page);
      }
    } else all.push(...lib!.saves.filter((s) => s.deleted));
    await bulk(
      "Purge",
      all.filter((s) => !s.details.protected),
    );
  }
  return (
    <div className={home ? "workbench home" : "workbench"}>
      <section className="scroll stack grow collection">
        <div className="row wrap">
          <h2 className="grow row">
            {p && <SymbolIcon p={p} />}
            {home
              ? t("Continue working")
              : query
                ? t("Search")
                : p?.name || t(page)}
          </h2>
          {home && (
            <>
              <select
                className="quickProject"
                aria-label={t("Quick save")}
                value={quick.id}
                onChange={(e) => pickQuick(e.target.value)}
              >
                {lib!.projects
                  .filter((v) => !v.archived)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
              </select>
              <button
                className="surface"
                onClick={() => run(() => rolling("quick", quick.id))}
              >
                <Zap />
                {t("Quick save")}
              </button>
              <button title={t("Import")} onClick={() => modal("import")}>
                <Upload />
              </button>
            </>
          )}
          {p && !p.archived && (
            <>
              <button
                title={t("Edit")}
                onClick={() => modal("project", undefined, p)}
              >
                <Pencil />
              </button>
              <button
                className="surface"
                onClick={() =>
                  run(() =>
                    mutate("project", {
                      project: { ...p, slots: p.slots + 1 },
                    }),
                  )
                }
              >
                <Plus />
                {t("Add slot")}
              </button>
            </>
          )}
          <button
            className={list ? "" : "active"}
            title={t("Grid")}
            onClick={() => layout(false)}
          >
            <LayoutGrid />
          </button>
          <button
            className={list ? "active" : ""}
            title={t("List")}
            onClick={() => layout(true)}
          >
            <List />
          </button>
          <button title={t("Details")} onClick={() => toggle(!inspector)}>
            {inspector ? <PanelRightClose /> : <PanelRight />}
          </button>
        </div>
        {home ? (
          <>
            <div className="row wrap bookmarks">
              {lib!.projects
                .filter((p) => p.favorite && !p.archived)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => go("All Checkpoints", p.id)}
                  >
                    <SymbolIcon p={p} />
                    {p.name}
                  </button>
                ))}
            </div>
            <div className="row homeLabel">
              <History />
              <small className="grow">{t("Recent checkpoints")}</small>
              <button onClick={() => go("All Checkpoints")}>
                {t("All Checkpoints")}
              </button>
            </div>
          </>
        ) : (
          <div className="row filters wrap">
            {page === "All Checkpoints" && (
              <select
                aria-label={t("Project")}
                value={project}
                onChange={(e) => {
                  go("All Checkpoints", e.target.value);
                  set({ query });
                }}
              >
                <option value="">{t("All projects")}</option>
                {lib!.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            {[
              [
                filter,
                choose,
                [
                  "All types",
                  "manual",
                  "quick",
                  "auto",
                  "Protected",
                  "Favorites",
                  "Imported",
                ],
              ],
              [sort, order, ["Date", "Name", "Slot"]],
            ].map(([v, change, opts], idx) => (
              <select
                aria-label={t(idx ? "Sort" : "Filter")}
                key={idx}
                value={v as string}
                onChange={(e) => (change as typeof choose)(e.target.value)}
              >
                {(opts as string[]).map((o) => (
                  <option key={o} value={o}>
                    {t(o)}
                  </option>
                ))}
              </select>
            ))}
            {page !== "Recently Deleted" && (
              <select
                aria-label={t("Availability")}
                value={availabilityMode}
                disabled={checking}
                onChange={(e) => run(() => verify(e.target.value))}
              >
                <option value="All">
                  {t(checking ? "Working…" : "Availability")}
                </option>
                <option value="Ready">{t("Ready")}</option>
                <option value="Partial">{t("Partial")}</option>
                <option value="Missing">
                  {t("Missing or unsupported path")}
                </option>
              </select>
            )}
            <input
              aria-label={t("Tags")}
              placeholder={t("Tags")}
              value={tag}
              onChange={(e) => tags(e.target.value)}
            />
          </div>
        )}
        {!home && (
          <div className="row wrap">
            {!!eligible.length && (
              <button onClick={() => mark(eligible.map((v) => v.id))}>
                {t("Select visible")} · {eligible.length}
              </button>
            )}
            {(query ||
              tag ||
              filter !== "All types" ||
              availabilityMode !== "All") && (
              <button
                onClick={() => {
                  set({ query: "" });
                  tags("");
                  choose("All types");
                  filterAvailability("All");
                }}
              >
                {t("Clear filters")}
              </button>
            )}
            {trash && (
              <button className="danger" onClick={() => run(emptyTrash)}>
                {t("Empty trash")}
              </button>
            )}
          </div>
        )}
        {batch.length > 0 && (
          <div className="row wrap">
            <button onClick={() => mark([])}>
              {t("Cancel")} · {batch.length}
            </button>
            <button
              onClick={() =>
                run(() => bulk(trash ? "Recover" : "Trash", batch))
              }
            >
              {t(trash ? "Recover" : "Trash")}
            </button>
            {trash && batch.some((v) => !v.details.protected) && (
              <button
                className="danger"
                onClick={() =>
                  run(() =>
                    bulk(
                      "Purge",
                      batch.filter((v) => !v.details.protected),
                    ),
                  )
                }
              >
                {t("Purge")}
              </button>
            )}
          </div>
        )}
        {loading && <Loading />}
        {checking && (
          <div className="row" role="status">
            {progress} / {keys.length}
            <button
              onClick={() => {
                cancel.current++;
                checkingNow(false);
                filterAvailability("All");
              }}
            >
              {t("Cancel")}
            </button>
          </div>
        )}
        <div className={list ? "rows" : "tiles"}>
          {results.slice(0, home ? 12 : limit).map((s) => (
            <Row
              s={s}
              selected={inspector ? focus?.id : undefined}
              key={s.id}
              checked={checked.includes(s.id)}
              mark={() =>
                mark(
                  checked.includes(s.id)
                    ? checked.filter((id) => id !== s.id)
                    : [...checked, s.id],
                )
              }
            />
          ))}
        </div>
        {!home &&
          (native
            ? filtered.length > limit
            : results.length > limit ||
              lib!.saves.length < (lib!.total ?? 0)) && (
            <button
              className="surface"
              onClick={() =>
                run(async () => {
                  if (!native) await more();
                  extend(limit + 40);
                })
              }
            >
              {t("Load more")}
            </button>
          )}
        <div className="tiles slots">
          {slots.map((n) => (
            <button
              className="slot"
              key={n}
              onClick={() => newSave(project, n)}
            >
              <small>
                {t("Slot")} {String(n).padStart(2, "0")}
              </small>
              <Plus />
              {t("Save workspace here")}
            </button>
          ))}
        </div>
        {!loading && !slots.length && !results.length && (
          <Empty title="No checkpoints found" action={() => newSave()} />
        )}
      </section>
      {inspector && focus && <Inspector s={focus} />}
    </div>
  );
}
