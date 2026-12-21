import { describe, expect, test, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { Choice, Toggle } from "../common";
import {
  blankProject,
  direction,
  draft,
  keyName,
  matchesMode,
  toggle,
  differences,
  type Item,
  type Prefs,
} from "../model";
import { get, set } from "../store";
import { LibraryPage } from "../Library";
import { t } from "../locale";
afterEach(() => {
  cleanup();
  set({ lib: undefined, dialog: undefined, project: "", page: "Home" });
});
const item = (kind: string, name = "test") =>
  ({ kind, name, path: name }) as Item;
describe("workspace", () => {
  test("selective and grouped restore", () => {
    const items = ["app", "tab", "document", "folder", "terminal", "code"].map(
      (k) => item(k),
    );
    expect(items.filter((i) => matchesMode(i, 1))).toHaveLength(0);
    expect(items.filter((i) => matchesMode(i, 3))).toEqual([items[1]]);
    expect(items.filter((i) => matchesMode(i, 5))).toEqual(items.slice(2, 4));
    expect(items.filter((i) => matchesMode(i, 4))).toEqual(items.slice(3));
    expect(toggle([1, 2], 1)).toEqual([2]);
  });
  test("compares paths and saved context", () => {
    const a = draft("1"),
      b = draft("1");
    a.items = [item("tab", "old")];
    b.items = [item("folder", "new")];
    b.details.next = "Outline";
    expect(differences(a, b)).toEqual({
      removed: ["tab · old"],
      added: ["folder · new"],
      changed: ["next"],
    });
  });
  test("keyboard shortcut modifiers", () => {
    expect(
      keyName(
        new KeyboardEvent("keydown", {
          key: "s",
          ctrlKey: true,
          shiftKey: true,
        }),
      ),
    ).toBe("Ctrl+Shift+S");
  });
  test("ten independent empty slots open with correct identity", () => {
    set({
      page: "All Checkpoints",
      project: "p",
      lib: {
        projects: [{ ...blankProject, id: "p", name: "Test" }],
        saves: [],
        events: [],
        bytes: 0,
        prefs: { lang: "en" } as Prefs,
      },
    });
    render(<LibraryPage />);
    const slots = screen.getAllByRole("button", {
      name: /Save workspace here/,
    });
    expect(slots).toHaveLength(10);
    fireEvent.click(slots[8]);
    expect(get().save?.slot).toBe(9);
    expect(get().dialog).toBe("capture");
  });
  test("Arabic strings and direction", () => {
    set({
      lib: {
        projects: [],
        saves: [],
        events: [],
        bytes: 0,
        prefs: { lang: "ar" } as Prefs,
      },
    });
    expect(direction("ar")).toBe("rtl");
    expect(direction("fr")).toBe("ltr");
    const change = vi.fn();
    render(
      <div dir={direction("ar")}>
        <Choice label="Project" value="a" change={change} items={["a", "b"]} />
        <Toggle label="Favorites" on={false} change={change} />
      </div>,
    );
    expect(
      screen.getByText(t("Favorites")).closest("[dir]")?.getAttribute("dir"),
    ).toBe("rtl");
    fireEvent.click(screen.getByRole("checkbox", { name: "المفضلة" }));
    expect(change).toHaveBeenCalledWith(true);
  });
});
