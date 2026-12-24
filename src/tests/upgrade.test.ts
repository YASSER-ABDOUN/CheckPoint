import { test, expect, vi } from "vitest";
import {
  selection,
  fuzzy,
  confirmed,
  canRetry,
  type Item,
  type Library,
  type Prefs,
  blankProject,
} from "../model";
import { set, rolling } from "../store";
import { retrieve } from "../knowledge";
import { invoke } from "@tauri-apps/api/core";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
const items = [
  { kind: "app", name: "brave.exe" },
  { kind: "folder", name: "project" },
  { kind: "app", name: "unrelated" },
] as Item[];
test("ambiguous resources require a guided selection", () => {
  expect(selection(items, [0, 1], "project")).toEqual([0, 1]);
  expect(selection(items, [0, 1], "applications")).toEqual([0]);
  expect(selection(items, [0, 1], "custom")).toEqual([]);
  expect(selection(items, [], "workspace")).toHaveLength(3);
});
test("a queued companion and slow launch are not confirmed", () => {
  for (const msg of [
    "Queued",
    "Open requested",
    "CP-204 · CreateProcessW",
    "CP-205 · Reused window",
  ]) {
    expect(confirmed(msg)).toBe(false);
    expect(canRetry(msg)).toBe(false);
  }
  expect(confirmed("Window detected · CreateProcessW")).toBe(true);
  expect(canRetry("CP-203 · Windows 5")).toBe(true);
  expect(canRetry("Cancelled")).toBe(true);
});
test("palette and local troubleshooting", () => {
  expect(fuzzy("Open integrations", "opint")).toBe(true);
  expect(retrieve("Claude CP-203")[0].title).toBe("Launch requested");
  expect(retrieve("Brave changed executable")[0].title).toBe(
    "Application updated",
  );
  expect(retrieve("كيفية استرداد المحذوفة")[0].title).toBe("Recently Deleted");
});
test("overlapping jobs execute serially and continue after a failure", async () => {
  const lib = {
    prefs: { lang: "en", approved: true } as Prefs,
    projects: ["a", "b"].map((id) => ({
      ...blankProject,
      id,
      scope: "project",
      auto: 5,
    })),
    saves: [],
    events: [],
    bytes: 0,
  } as Library;
  set({ lib });
  const log: string[] = [];
  vi.mocked(invoke).mockImplementation(async (_, data) => {
    const { op, project } = (
      data as { request: { op: string; project: string } }
    ).request;
    log.push(op + (project ?? ""));
    if (op === "library") return lib;
    if (op === "scan") {
      if (project === "a") throw new Error("Fixture");
      return { items, owned: [0], git: "" };
    }
    return "ok";
  });
  const status = await Promise.allSettled([
    rolling("quick", "a"),
    rolling("auto", "b"),
  ]);
  expect(status.map((r) => r.status)).toEqual(["rejected", "fulfilled"]);
  expect(log).toEqual(["scana", "scanb", "create", "library"]);
});
