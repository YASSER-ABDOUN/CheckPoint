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
  layout?: {
    x: number;
    y: number;
    w: number;
    h: number;
    mw: number;
    mh: number;
    monitor: string;
    state: number;
    dpi: number;
  } | null;
  column?: number;
  scroll?: number;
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
  refs?: string[];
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
  verifyMs?: number;
  aiWait?: number;
  performance?: boolean;
  opacity?: number;
  blur?: number;
  zoom?: number;
  material?: boolean;
  assistantKey?: string;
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
  capabilities?: {
    os: string;
    arch: string;
    session: string;
    position: boolean;
    shots: boolean;
    startup: boolean;
    terminal: boolean;
    protection: string;
  };
  total?: number;
  occupied?: [string, number][];
  prefs: Prefs;
  projects: Project[];
  saves: Save[];
  events: { target: string; time: number; action: string }[];
  bytes: number;
}
export const defaultScope = "project";
export const blankProject: Project = {
  scope: defaultScope,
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
  function same(a: Item, b: Item) {
    if (
      [
        "kind",
        "path",
        "name",
        "key",
        "browser",
        "profile",
        "window",
        "group",
        "pinned",
        "line",
        "column",
        "active",
        "scroll",
      ].some((k) => (a[k as keyof Item] ?? "") !== (b[k as keyof Item] ?? ""))
    )
      return false;
    const x = a.layout,
      y = b.layout;
    if (!x || !y) return !x && !y;
    return (
      x.monitor === y.monitor &&
      x.state === y.state &&
      (["x", "y", "w", "h", "mw", "mh", "dpi"] as const).every(
        (k) => Math.abs(x[k] - y[k]) <= 3,
      )
    );
  }
  const ids = (s: Save) => s.items;
  const diff = (x: Item[], y: Item[]) => {
    const left = [...y];
    return x
      .filter((i) => {
        const idx = left.findIndex((other) => same(i, other));
        if (idx < 0) return true;
        left.splice(idx, 1);
        return false;
      })
      .map((i) => {
        const l = i.layout;
        return [
          i.kind,
          i.path || i.name,
          i.browser,
          i.profile,
          i.kind === "tab" && i.browser
            ? [i.window, i.group, i.pinned ? "PIN" : ""].join(" ")
            : "",
          l && [l.monitor, l.x, l.y, l.w, l.h, l.state, l.dpi].join(" / "),
        ]
          .filter(Boolean)
          .join(" · ");
      });
  };
  return {
    added: diff(ids(b), ids(a)),
    removed: diff(ids(a), ids(b)),
    changed: (
      [
        "name",
        "tags",
        "task",
        "next",
        "notes",
        "blockers",
        "git",
        "description",
      ] as const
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
export function selection(
  items: Item[],
  owned: number[],
  mode: string,
  custom: number[] = [],
) {
  return items.flatMap((item, n) =>
    mode === "workspace" ||
    ((mode === "custom" ? custom : owned).includes(n) &&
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
