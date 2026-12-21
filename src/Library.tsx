import { useState, type MouseEvent } from "react";
import {
  Play,
  Star,
  Pin,
  Lock,
  Ellipsis,
  Plus,
  ArrowRight,
  Upload,
  Save as Disk,
  Zap,
  FolderPlus,
  LayoutGrid,
  List,
  Clock,
  History,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
  Copy,
  ShieldAlert,
  ChevronRight,
} from "lucide-react";
import {
  useApp,
  get,
  set,
  modal,
  go,
  current,
  mutate,
  run,
  ask,
  newSave,
  visible,
  saveAction,
  action,
  api,
} from "./store";
import { Counts, SymbolIcon, time, Empty, Glyph } from "./common";
import { type Save, type Project } from "./model";
import { t } from "./locale";
import scene from "./assets/ridge.svg";
const availability = new Map<string, boolean>();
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
  const [up, flip] = useState(false);
  function toggle(e: MouseEvent) {
    flip(e.clientY > window.innerHeight / 2);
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
        <div className={"popover " + (up ? "up" : "")}>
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
export function Card({ s }: { s: Save }) {
  const p = useApp((st) => st.lib!.projects.find((p) => p.id === s.project))!,
    d = s.details;
  return (
    <article
      className="card"
      onContextMenu={(e) => {
        e.preventDefault();
        e.currentTarget
          .querySelector<HTMLButtonElement>(".menu>button")
          ?.click();
      }}
    >
      <div className="row">
        <span className={"badge " + s.kind}>{badge(s)}</span>
        <span className="grow" />
        {availability.get(s.id + s.updated) === false && (
          <span className="warning" title={t("Missing or unsupported path")}>
            <ShieldAlert size={16} />
          </span>
        )}
        {d.imported && <ShieldAlert className="warning" />}
        {d.pinned && <Pin />}
        {d.protected && <Lock />}
        <button
          title={t("Favorites")}
          disabled={d.protected}
          aria-pressed={d.favorite}
          onClick={() => run(() => saveAction(s, "favorite"))}
        >
          <Star className={d.favorite ? "gold" : ""} />
        </button>
      </div>
      <button className="cardinfo" onClick={() => modal("details", s)}>
        <div className="row">
          {d.shot ? (
            <img
              loading="lazy"
              className="thumb"
              src={"data:image/jpeg;base64," + d.shot}
            />
          ) : (
            <SymbolIcon p={p} />
          )}
          <div className="grow">
            <h3>{d.name}</h3>
            <small>{p.name}</small>
          </div>
        </div>
        <p>{d.next || d.notes || d.description || time(s.updated)}</p>
        <Counts s={s} />
      </button>
      <div className="row">
        <span className="row grow muted" title={time(s.updated)}>
          {s.items
            .filter((i) => i.kind === "app")
            .slice(0, 2)
            .map((i, j) => (
              <Glyph key={j} i={i} />
            ))}
          {time(s.updated, true)}
        </span>
        {s.deleted ? (
          <button onClick={() => run(() => saveAction(s, "Recover"))}>
            {t("Recover")}
          </button>
        ) : (
          <>
            <button className="soft" onClick={() => modal("restore", s)}>
              <Play />
              {t("Restore")}
            </button>
            <Menu s={s} />
          </>
        )}
      </div>
    </article>
  );
}
function Home({ saves }: { saves: Save[] }) {
  const { lib, busy } = useApp();
  const last = saves[0],
    d = last?.details,
    p = lib!.projects.find((p) => p.id === last?.project) ?? current();
  const favorites = lib!.projects.filter((p) => p.favorite && !p.archived);
  return (
    <>
      <h2>{t("Continue working")}</h2>
      <section className="hero">
        <img alt="" className="scene" src={scene} />
        <div className="stack">
          <div className="row muted">
            <SymbolIcon p={p} />
            {p.name}
            {last && (
              <>
                {" "}
                · <Clock size={14} />
                {time(last.updated, true)}
              </>
            )}
          </div>
          <h1>{last ? d.name : t("Save your work. Resume your world.")}</h1>
          {last ? (
            <>
              <Counts s={last} />
              {(d.task || d.notes) && <p>{d.task || d.notes}</p>}
              {d.next && (
                <p>
                  <b>{t("Next task")}</b> · {d.next}
                </p>
              )}
              <div className="row">
                <Restore s={last} />
                <button
                  className="surface"
                  onClick={() => modal("details", last)}
                >
                  {t("View details")}
                  <ArrowRight />
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                {t(
                  "Keep your apps, folders and next task together in a checkpoint.",
                )}
              </p>
              <div>
                <button className="primary" onClick={() => newSave()}>
                  <Plus />
                  {t("New Checkpoint")}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
      <h2>{t("Quick actions")}</h2>
      <div className="actions">
        {[Disk, Zap, FolderPlus, Upload].map((Icon, i) => (
          <button
            key={i}
            disabled={i === 1 && busy}
            onClick={() =>
              [
                () => newSave(),
                () => action("quick"),
                () => modal("project"),
                () => modal("import"),
              ][i]()
            }
          >
            <Icon />
            {t(["Save workspace", "Quick save", "Create project", "Import"][i])}
          </button>
        ))}
      </div>
      <div className="row">
        <h2 className="grow">{t("Recent checkpoints")}</h2>
        <button className="link" onClick={() => go("All Checkpoints")}>
          {t("View all")}
          <ArrowRight />
        </button>
      </div>
      {saves.length ? (
        <div className="gridcards">
          {saves.slice(0, 6).map((s) => (
            <Card key={s.id} s={s} />
          ))}
        </div>
      ) : (
        <Empty title="Your saved workspaces will appear here" />
      )}
      {favorites.length > 0 && (
        <>
          <h2>{t("Favorite projects")}</h2>
          {favorites.map((p) => (
            <button key={p.id} onClick={() => go("All Checkpoints", p.id)}>
              <SymbolIcon p={p} />
              {p.name}
              <ChevronRight />
            </button>
          ))}
        </>
      )}
    </>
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
      {lib.projects.map((p) => (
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
          </small>
          <button
            title={t("Favorites")}
            onClick={() =>
              run(() =>
                mutate("project", { project: { ...p, favorite: !p.favorite } }),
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
            onClick={() =>
              run(() =>
                mutate("project", { project: { ...p, archived: !p.archived } }),
              )
            }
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
  const { lib, project } = get(),
    today = new Date();
  today.setHours(0, 0, 0, 0);
  const groups = ["Today", "Yesterday", "This week", "This month", "Older"];
  return (
    <>
      {groups.map((group, n) => {
        const rows = lib!.events.flatMap((e) => {
          const s = lib!.saves.find((s) => s.id === e.target);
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
  const [list, layout] = useState(false),
    [sort, order] = useState("Date"),
    [filter, choose] = useState("All types"),
    [tag, tags] = useState("");
  const p = lib!.projects.find((p) => p.id === project);
  const saves = visible(lib!);
  const [availabilityMode, filterAvailability] = useState("All"),
    [checking, checkingNow] = useState(false);
  async function verify(mode: string) {
    if (mode === "All") {
      filterAvailability(mode);
      return;
    }
    checkingNow(true);
    try {
      for (const s of lib!.saves.filter(
        (s) => !s.deleted && (!project || project === s.project),
      )) {
        const list = await api<{ ok: boolean }[]>("preview", { id: s.id });
        availability.set(
          s.id + s.updated,
          list.every((i) => i.ok),
        );
      }
      filterAvailability(mode);
    } finally {
      checkingNow(false);
    }
  }
  if (page === "Home" && !query) return <Home saves={saves} />;
  if (page === "Projects" && !query) return <Projects />;
  if (page === "Timeline" && !query) return <Timeline />;
  const results = (
    page === "Recently Deleted"
      ? lib!.saves.filter((s) => s.deleted)
      : p
        ? lib!.saves.filter((s) => s.project === p.id && !s.deleted)
        : saves
  )
    .filter(
      (s) =>
        (availabilityMode === "All" ||
          availability.get(s.id + s.updated) ===
            (availabilityMode === "Ready")) &&
        (page !== "Favorites" || s.details.favorite) &&
        (!tag || s.details.tags.toLowerCase().includes(tag.toLowerCase())) &&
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
            : b.updated - a.updated),
    );
  const slots =
    p &&
    !p.archived &&
    !query &&
    page === "All Checkpoints" &&
    !tag &&
    availabilityMode === "All" &&
    ["All types", "manual"].includes(filter)
      ? Array.from({ length: p.slots }, (_, i) => i + 1).filter(
          (n) => !results.some((s) => s.slot === n),
        )
      : [];
  return (
    <>
      <div className="row wrap">
        <h2 className="grow row">
          {p && <SymbolIcon p={p} />}
          {query ? t("Search") : p?.name || t(page)}
        </h2>
        {p && (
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
                  mutate("project", { project: { ...p, slots: p.slots + 1 } }),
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
      </div>
      <div className="row filters wrap">
        {page === "All Checkpoints" && (
          <select
            aria-label={t("Project")}
            value={project}
            onChange={(e) => set({ project: e.target.value })}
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
            <option value="Missing">{t("Missing or unsupported path")}</option>
          </select>
        )}
        <input
          placeholder={t("Tags")}
          value={tag}
          onChange={(e) => tags(e.target.value)}
        />
      </div>
      <div className={list ? "listcards" : "gridcards"}>
        {results.map((s) => (
          <Card key={s.id} s={s} />
        ))}
        {slots.map((n) => (
          <button className="slot" key={n} onClick={() => newSave(project, n)}>
            <small>
              {t("Slot")} {String(n).padStart(2, "0")}
            </small>
            <Plus />
            {t("Save workspace here")}
          </button>
        ))}
      </div>
      {!slots.length && !results.length && (
        <Empty title="No checkpoints found" action={() => newSave()} />
      )}
    </>
  );
}
