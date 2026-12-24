export const categories = [
  "app",
  "folder",
  "document",
  "terminal",
  "tab",
  "code",
] as const;
export type Kind = (typeof categories)[number];
export const modes = [
  "Full restore",
  "Selective restore",
  "Applications only",
  "Browser tabs only",
  "Programming workspace",
  "Documents and folders",
];
export interface Item {
  browser?: string;
  profile?: string;
  privacy?: string;
  kind: Kind;
  name: string;
  path: string;
  key: string;
  icon: string;
  group: string;
  line: number;
  active: boolean;
  window: number;
  pinned: boolean;
}
export interface Project {
  scope?: string;
  roots?: string[];
  apps?: string[];
  domains?: string[];
  exclude?: string[];
  id: string;
  name: string;
  description: string;
  notes: string;
  tags: string;
  path: string;
  color: string;
  icon: string;
  slots: number;
  updated: number;
  favorite: boolean;
  archived: boolean;
  auto: number;
  skip: string[];
}
export interface Details {
  name: string;
  description: string;
  notes: string;
  task: string;
  next: string;
  blockers: string;
  tags: string;
  favorite: boolean;
  pinned: boolean;
  protected: boolean;
  shot: string;
  git: string;
  imported: boolean;
}
export interface Save {
  id: string;
  project: string;
  slot: number;
  kind: "manual" | "quick" | "auto";
  created: number;
  updated: number;
  restored: number;
  deleted: number;
  details: Details;
  items: Item[];
}
export interface Prefs {
  allow?: string[];
  privacy?: boolean;
  timeout?: number;
  strategy?: string;
  layout?: string;
  backupHours?: number;
  backupKeep?: number;
  developer?: boolean;
  ai?: string;
  model?: string;
  history?: boolean;
  theme: string;
  lang: string;
  accent: string;
  onboarded: boolean;
  compact: boolean;
  reduced: boolean;
  collapsed: boolean;
  project: string;
  clock24: boolean;
  tray: boolean;
  startup: boolean;
  global: boolean;
  shortcuts: string[];
  skip: string[];
  exclude: string[];
  shots: boolean;
  retention: number;
  budget: number;
  paused: boolean;
  position: boolean;
  reuse: boolean;
  delay: number;
  mode: number;
  confirm: boolean;
  approved: boolean;
}
export interface Library {
  total?: number;
  occupied?: [string, number][];
  prefs: Prefs;
  projects: Project[];
  saves: Save[];
  events: { target: string; time: number; action: string }[];
  bytes: number;
}
export const blankProject: Project = {
  id: "",
  name: "",
  description: "",
  notes: "",
  tags: "",
  path: "",
  color: "#148573",
  icon: "Layers",
  slots: 10,
  updated: 0,
  favorite: false,
  archived: false,
  auto: 0,
  skip: [],
};
export const empty: Details = {
  name: "",
  description: "",
  task: "",
  notes: "",
  next: "",
  blockers: "",
  tags: "",
  git: "",
  shot: "",
  favorite: false,
  pinned: false,
  protected: false,
  imported: false,
};
export function draft(project: string, slot = 0): Save {
  return {
    id: "",
    project,
    slot,
    created: 0,
    updated: 0,
    restored: 0,
    deleted: 0,
    kind: "manual",
    details: { ...empty },
    items: [],
  };
}
export function matchesMode(i: Item, m: number) {
  return [
    true,
    false,
    i.kind === "app",
    i.kind === "tab",
    ["terminal", "code", "folder"].includes(i.kind) ||
      /code|studio|terminal/i.test(i.name),
    ["document", "folder"].includes(i.kind),
  ][m];
}
export function toggle<T>(a: T[], v: T) {
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}
export function differences(a: Save, b: Save) {
  const ids = (s: Save) =>
    s.items.map((i) => i.kind + " · " + (i.path || i.name));
  const diff = (x: string[], y: string[]) => x.filter((k) => !y.includes(k));
  return {
    added: diff(ids(b), ids(a)),
    removed: diff(ids(a), ids(b)),
    changed: (
      ["task", "next", "notes", "blockers", "git", "description"] as const
    ).filter((k) => a.details[k] !== b.details[k]),
  };
}
export function keyName(e: KeyboardEvent) {
  return [
    e.ctrlKey && "Ctrl",
    e.altKey && "Alt",
    e.shiftKey && "Shift",
    e.key.length === 1 ? e.key.toUpperCase() : e.key,
  ]
    .filter(Boolean)
    .join("+");
}
export const defaults = [
  "Ctrl+Shift+S",
  "Ctrl+Alt+S",
  "Ctrl+Shift+R",
  "Ctrl+K",
  "Ctrl+F",
  "Ctrl+N",
];
export function direction(lang: string) {
  return lang === "ar" ? "rtl" : "ltr";
}

export const scopes = ["project", "workspace", "applications", "custom"];
export function selection(items: Item[], owned: number[], mode: string) {
  return items.flatMap((item, n) =>
    mode === "workspace" ||
    (mode !== "custom" &&
      owned.includes(n) &&
      (mode !== "applications" || item.kind === "app"))
      ? [n]
      : [],
  );
}
export function fuzzy(text: string, q: string) {
  let offset = 0;
  const value = text.toLowerCase();
  for (const ch of q.trim().toLowerCase()) {
    offset = value.indexOf(ch, offset) + 1;
    if (!offset) return false;
  }
  return true;
}
export function confirmed(msg: string) {
  return [
    "Window positioned",
    "Window detected",
    "Reused window",
    "Already open",
  ].some((prefix) => msg.startsWith(prefix));
}
export function canRetry(msg: string) {
  return (
    !confirmed(msg) &&
    ![
      "Queued",
      "Terminal requested",
      "Open requested",
      "CP-204",
      "CP-205",
    ].some((prefix) => msg.startsWith(prefix))
  );
}
