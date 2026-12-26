import { describe, it, expect } from "vitest";
import { draft, selection, differences, type Item } from "../src/model";
import {
  startLedger,
  update,
  attempt,
  subset,
  complete,
  group,
} from "../src/restoration";
import { retrieve } from "../src/knowledge";
const s = draft("one");
describe("original restoration selection", () => {
  it("keeps pending, cancelled and successful resources when retrying only failures", () => {
    let l = startLedger([1, 2, 3, 4]);
    for (const [n, status] of [
      [1, "Confirmed"],
      [2, "Failed"],
      [3, "Cancelled"],
      [4, "WaitingForCompanion"],
    ] as const)
      l = update(l, n, attempt(s, l, n, status));
    const late = l.history[2][0];
    expect(subset(l, "Retry failed")).toEqual([2]);
    expect(subset(l, "Resume cancelled")).toEqual([3]);
    l = update(l, 2, attempt(s, l, 2, "Confirmed"));
    expect(complete(l)).toBe(false);
    expect(update(l, 2, late)).toBe(l);
    l = update(l, 3, attempt(s, l, 3, "WindowReused"));
    expect(complete(l)).toBe(false);
    l = update(l, 4, { ...l.history[4][0], status: "Confirmed" });
    expect(complete(l)).toBe(true);
    expect(l.history[2]).toHaveLength(2);
  });
  it("does not treat requested launches, partial layouts or skipped items as success", () => {
    for (const status of [
      "LaunchRequested",
      "PositionApproximate",
      "ProcessStarted",
      "Skipped",
      "PartiallyRestored",
      "Unsupported",
    ] as const) {
      let l = startLedger([0]);
      l = update(l, 0, attempt(s, l, 0, status));
      expect(complete(l)).toBe(false);
    }
  });
});
it("rejects foreign acknowledgements and protects confirmed or partly positioned windows", () => {
  let l = startLedger([1, 2]);
  const pending = {
    ...attempt(s, l, 1, "WaitingForCompanion"),
    transfer: "id",
    slot: 1,
  };
  l = update(l, 1, pending);
  expect(update(l, 1, { ...pending, status: "Confirmed", slot: 0 })).toBe(l);
  l = update(l, 1, { ...pending, status: "Confirmed" });
  expect(update(l, 1, attempt(s, l, 1, "Failed"))).toBe(l);
  l = update(l, 2, attempt(s, l, 2, "PositionApproximate"));
  expect(subset(l, "Restore remaining")).toEqual([]);
  expect(complete(l)).toBe(false);
});
const tab = {
  kind: "tab",
  browser: "brave",
  profile: "p",
  path: "https://example.org",
  window: 1,
} as Item;
describe("capture and comparison", () => {
  it("requires explicit custom matches", () => {
    expect(selection([tab], [0], "custom")).toEqual([]);
    expect(selection([tab], [], "custom", [0])).toEqual([0]);
  });
  it("keeps multiplicity and browser identity", () => {
    const b = { ...tab, browser: "edge" };
    expect(group(tab)).not.toEqual(group(b));
    const result = differences(
      { ...s, items: [tab, tab] },
      { ...s, items: [tab, b] },
    );
    expect(result.removed).toHaveLength(1);
    expect(result.added[0]).toContain("edge");
  });
  it("uses position tolerance and compares notes", () => {
    const item = {
      ...tab,
      layout: {
        x: 1,
        y: 2,
        w: 3,
        h: 4,
        dpi: 96,
        state: 0,
        monitor: "One",
        mw: 1200,
        mh: 800,
      },
    };
    const cmp = (x: number) =>
      differences(
        { ...s, items: [item] },
        {
          ...s,
          details: { ...s.details, notes: "changed" },
          items: [{ ...item, layout: { ...item.layout, x } }],
        },
      );
    expect(cmp(3).added).toHaveLength(0);
    expect(cmp(10).removed).toHaveLength(1);
    expect(cmp(3).changed).toContain("notes");
  });
  it("retrieves error codes, Arabic and French without an external provider", () => {
    expect(retrieve("Revit CP-205")[0].terms).toContain("CP-205");
    expect(retrieve("حِفْظ").length).toBeGreaterThan(0);
    expect(retrieve("fenetre").length).toBeGreaterThan(0);
  });
});
