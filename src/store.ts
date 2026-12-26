import { create } from "zustand";
import { t } from "./locale";
import { invoke } from "@tauri-apps/api/core";
import {
  draft,
  selection,
  type Save,
  type Project,
  type Library,
  type Prefs,
  type Item,
} from "./model";
export const pages = [
  "Home",
  "All Checkpoints",
  "Projects",
  "Favorites",
  "Timeline",
  "Recently Deleted",
  "Integrations",
  "Settings",
  "Help",
  "Privacy",
  "Archived",
  "Assistant",
  "Diagnostics",
  "Storage",
] as const;
export type Page = (typeof pages)[number];
type Dialog =
  | "capture"
  | "selective"
  | "details"
  | "edit"
  | "project"
  | "restore"
  | "compare"
  | "palette"
  | "import"
  | "export"
  | "welcome"
  | "saved"
  | "versions";
type State = {
  lib?: Library;
  page: Page;
  query: string;
  project: string;
  dialog?: Dialog;
  save?: Save;
  editProject?: Project;
  dirtySettings?: boolean;
  note: string;
  undo?: () => Promise<void>;
  error: string;
  busy: boolean;
  selected?: string;
  assistant?: boolean;
  topic?: string;
  report?: { id: string; codes: string[]; details?: object[] };
  section?: string;
  ask?: { message: string; resolve: (v: boolean) => void };
};
export const useApp = create<State>(() => ({
  page: "Home",
  query: "",
  project: "",
  note: "",
  error: "",
  busy: false,
}));
export const set = useApp.setState,
  get = useApp.getState;
export function api<T = void>(op: string, data: object = {}): Promise<T> {
  return invoke("request", { request: { op, ...data } });
}
const summaries = new WeakSet<Save>();
export type RefRow = [string, number];
export const findRows = (criteria: Record<string, string>) =>
  api<RefRow[]>("query", { criteria });
export async function loadRows(keys: RefRow[]) {
  const rows = await api<Save[]>("selected", { ids: keys.map(([k]) => k) });
  rows.forEach((r) => summaries.add(r));
  return rows;
}
let revision = 0;
export async function full(s: Save) {
  return summaries.has(s) ? api<Save>("full", { id: s.id }) : s;
}
export async function more() {
  const lib = get().lib!;
  if (lib.saves.length >= (lib.total ?? 0)) return;
  const next = await api<Save[]>("page", { offset: lib.saves.length });
  if (get().lib !== lib) return;
  next.forEach((v) => summaries.add(v));
  const saves = [
    ...lib.saves,
    ...next.filter((n) => !lib.saves.some((v) => v.id === n.id)),
  ];
  set({
    lib: {
      ...lib,
      saves,
      total: saves.length === lib.saves.length ? saves.length : lib.total,
    },
  });
}
export async function refresh() {
  const ticket = ++revision;
  const lib = await api<Library>("library");
  if (lib.total !== undefined) lib.saves.forEach((v) => summaries.add(v));
  if (ticket === revision) set({ lib });
  return lib;
}
export function current() {
  const { lib, project } = get();
  const ps = lib!.projects;
  return (
    ps.find((p) => p.id === (project || lib!.prefs.project) && !p.archived) ??
    ps.find((p) => !p.archived) ??
    ps[0]
  );
}
type Location = [Page, string, string];
const back: Location[] = [],
  forward: Location[] = [];
export function travel(undo: boolean) {
  const here = get(),
    target = undo ? back : forward,
    other = undo ? forward : back;
  if (here.dirtySettings) {
    void ask(t("Discard changes?")).then((ok) => {
      if (ok) {
        set({ dirtySettings: false });
        travel(undo);
      }
    });
    return;
  }
  const loc = target.pop();
  if (!loc) return;
  other.push([here.page, here.project, here.query]);
  go(loc[0], loc[1], true);
  set({ query: loc[2] });
}
export function canTravel(undo: boolean) {
  return (undo ? back : forward).length > 0;
}
let session = 0;
export function go(page: Page, project = "", skip = false) {
  if (page === "Assistant") {
    if (get().lib?.prefs.hideAssistant) {
      go("Settings");
      set({ section: "AI Assistant" });
      return;
    }
    set({ assistant: true, dialog: undefined });
    return;
  }
  if (get().dirtySettings) {
    void ask(t("Discard changes?")).then((ok) => {
      if (ok) {
        set({ dirtySettings: false });
        go(page, project, skip);
      }
    });
    return;
  }
  session++;
  const here = get();
  if (!skip && (here.page !== page || here.project !== project)) {
    back.push([here.page, here.project, here.query]);
    forward.length = 0;
  }
  set({ selected: undefined, section: undefined });
  set({ page, project, query: "", dialog: undefined, error: "" });
}
export function modal(dialog?: Dialog, save?: Save, editProject?: Project) {
  const ticket = ++session;
  if (save && summaries.has(save)) {
    void run(async () => {
      const loaded = await full(save);
      if (ticket === session)
        set({ dialog, save: loaded, editProject, error: "" });
    });
    return;
  }
  set({ dialog, save, editProject, error: "" });
}
export function ask(message: string) {
  return new Promise<boolean>((resolve) => set({ ask: { message, resolve } }));
}
let timer = 0;
export function toast(note: string, undo?: () => Promise<void>) {
  set({ note, undo });
  clearTimeout(timer);
  timer = window.setTimeout(
    () => set({ note: "", undo: undefined }),
    undo ? 9000 : 3600,
  );
}
export function fail(e: unknown) {
  if (String(e) !== "Cancelled")
    set({
      error:
        typeof e === "string" && e.length < 180 && !e.includes("invalid args")
          ? e
          : "Operation failed. Check permissions and storage.",
    });
}
export async function run(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    fail(e);
  }
}
export async function mutate(op: string, data: object = {}, message = "") {
  const id = await api<string>(op, data);
  await refresh();
  if (message) toast(message);
  return id;
}
export async function preference(patch: Partial<Prefs>) {
  const expected = get().lib!.prefs;
  await mutate("preferences", { prefs: { ...expected, ...patch }, expected });
}
export function newSave(p = current().id, slot = 0) {
  modal("capture", draft(p, slot));
}
export function visible(lib: Library) {
  return lib.saves.filter(
    (s) =>
      !s.deleted && !lib.projects.find((p) => p.id === s.project)?.archived,
  );
}
let tail: Promise<void> = Promise.resolve();
export function rolling(kind: "quick" | "auto", project = current().id) {
  const next = tail.then(() => capture(kind, project));
  tail = next.then(
    () => {},
    () => {},
  );
  return next;
}
async function capture(kind: "quick" | "auto", project: string) {
  const p = get().lib!.projects.find((x) => x.id === project);
  if (
    !p ||
    p.archived ||
    (kind === "auto" && (!p.auto || get().lib!.prefs.paused))
  )
    return;
  const { prefs } = get().lib!;
  if (!prefs.approved) {
    go("Settings");
    toast("Approve capture preferences first");
    return;
  }
  set({ busy: true });
  try {
    const data = await api<{
      items: Item[];
      git: string;
      owned: number[];
      custom?: number[];
    }>("scan", {
      project,
    });
    const { git } = data;
    const mode = p.scope || "project";
    const items = selection(
      data.items,
      data.owned ?? [],
      mode,
      data.custom,
    ).map((n) => data.items[n]);
    if (!items.length) {
      toast("No matching resources");
      return;
    }
    const save = draft(project);
    save.kind = kind;
    save.items = items;
    save.details.git =
      items.some((i) => i.kind === "code") &&
      data.items.every((i) => i.kind !== "code" || items.includes(i))
        ? git
        : "";
    save.details.name =
      t(kind === "quick" ? "Quick save" : "Auto save") +
      " · " +
      new Date().toLocaleString(prefs.lang);
    await mutate(
      "create",
      { save },
      kind === "quick" ? "Checkpoint saved successfully" : "",
    );
    return true;
  } finally {
    set({ busy: false });
  }
}
export function action(a: string) {
  if (get().ask || get().dialog) {
    if (a === "quick" && get().lib?.prefs.approved)
      void run(() => rolling("quick"));
    return;
  }
  const lib = get().lib;
  if (!lib) return;
  const last = visible(lib).find(
    (s) => !get().project || s.project === get().project,
  );
  switch (a) {
    case "assistant":
      if (!lib.prefs.hideAssistant) set({ assistant: !get().assistant });
      break;
    case "new":
      newSave();
      break;
    case "quick":
      void run(() => rolling("quick"));
      break;
    case "last":
      if (last) modal("restore", last);
      else go("All Checkpoints");
      break;
    case "palette":
      modal("palette");
      break;
    case "search":
      document.querySelector<HTMLInputElement>("#search")?.focus();
      break;
    case "project":
      modal("project");
      break;
    case "all":
      go("All Checkpoints");
      break;
    case "pause":
      void run(() => preference({ paused: !lib.prefs.paused }));
      break;
    case "settings":
      go("Settings");
      break;
  }
}
export const operations = [
  "new",
  "quick",
  "last",
  "palette",
  "search",
  "project",
];
export async function bulk(
  action: "Trash" | "Recover" | "Purge",
  saves: Save[],
  confirm = true,
) {
  if (!saves.length) return;
  const message =
    t(action) +
    " · " +
    saves.length +
    "?" +
    (action === "Purge" ? "\n" + t("Purge warning") : "");
  if ((confirm || action === "Purge") && !(await ask(message))) return;
  const targets = saves.map((s) => [s.id, s.updated, s.deleted]);
  const changed = await api<[string, number, number][]>("bulk", {
    action,
    targets,
  });
  await refresh();
  if (action === "Trash" && changed?.length) {
    toast("Moved to trash", async () => {
      await mutate("bulk", { action: "Recover", targets: changed }, "Done");
    });
  } else toast("Done");
}
export async function archive(p: Project) {
  await mutate("project", { project: { ...p, archived: !p.archived } });
  const updated = get().lib!.projects.find((v) => v.id === p.id);
  if (updated && updated.archived !== p.archived)
    toast(updated.archived ? "Archived" : "Recover", async () => {
      await mutate(
        "project",
        { project: { ...updated, archived: p.archived } },
        "Done",
      );
    });
}
export async function saveAction(s: Save, op: string) {
  s = await full(s);
  if (
    ["Trash", "Unlock"].includes(op) &&
    !(await ask(t(op) + " · " + s.details.name + "?"))
  )
    return;
  if (op === "Overwrite") {
    modal("capture", s);
    return;
  }
  if (op === "Duplicate") {
    const copy = {
      ...s,
      id: "",
      slot: 0,
      kind: "manual",
      details: {
        ...s.details,
        name: s.details.name + " (2)",
        shot: "",
        protected: false,
      },
    };
    await mutate("create", { save: copy }, "Checkpoint saved successfully");
    modal();
    return;
  }
  if (op === "Trash" || op === "Recover") {
    await bulk(op, [s], false);
    modal();
    return;
  }
  if (op === "Unlock") {
    await mutate(op.toLowerCase(), { id: s.id });
    modal();
    return;
  }
  const details = { ...s.details };
  const key = op as "favorite" | "protected" | "pinned";
  details[key] = !details[key];
  await mutate("edit", { id: s.id, details, updated: s.updated });
  if (get().dialog)
    modal(
      "details",
      get().lib?.saves.find((x) => x.id === s.id),
    );
}
