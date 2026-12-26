import { describe, expect, it } from "vitest";
import {
  reconcileScan,
  hasTags,
  keyName,
  validPassphrase,
  type Item,
} from "../src/model";
const file = {
  kind: "document",
  origin: "manual",
  path: "C:/samples/a",
  name: "manual",
} as Item;
const app = { kind: "app", name: "Example", origin: "scan", key: "id" } as Item;
describe("capture review", () => {
  it("keeps manual choices and explicit omissions after a refresh", () => {
    const d = { items: [app], owned: [0], allowed: [0, 1], git: "" };
    const view = reconcileScan([app, file], [1], d, "project");
    expect(view.selected).toEqual([1]);
    expect(view.items[1]).toEqual(file);
    expect(
      reconcileScan([app, file], [1], { ...d, allowed: [0] }, "project").items,
    ).toEqual([app]);
  });
  it("matches multiple windows by layout without retaining removed applications", () => {
    const left = { ...app, layout: { x: -200 } } as Item;
    const right = { ...app, layout: { x: 260 } } as Item;
    const view = reconcileScan(
      [left, right],
      [0],
      { items: [right, left], owned: [], git: "" },
      "workspace",
    );
    expect(view.selected).toEqual([1]);
    expect(
      reconcileScan([app], [0], { items: [], owned: [], git: "" }, "workspace")
        .items,
    ).toEqual([]);
  });
  it("uses exact normalized tag sets", () => {
    expect(hasTags(" Build, École ، UI ", "ui, ecole")).toBe(true);
    expect(hasTags("build,guide,liquid", "ui")).toBe(false);
    expect(hasTags("كِتاب,Code", "كتاب")).toBe(true);
  });
  it("counts passphrase bytes with no normalization", () => {
    expect(validPassphrase("é".repeat(6))).toBe(true);
    expect(validPassphrase("م".repeat(5))).toBe(false);
    expect(validPassphrase("م".repeat(6))).toBe(true);
    expect(validPassphrase("é".repeat(257))).toBe(false);
    expect(validPassphrase("é".repeat(6) + "\0")).toBe(false);
  });
  it("accepts Arabic hardware fallback, AZERTY letters and bypasses composition", () => {
    const key = (key: string, code: string, isComposing = false) =>
      keyName({ key, code, ctrlKey: true, isComposing } as KeyboardEvent);
    expect(key("ب", "KeyF")).toBe("Ctrl+F");
    expect(key("a", "KeyQ")).toBe("Ctrl+A");
    expect(key("a", "KeyA", true)).toBe("");
  });
});
