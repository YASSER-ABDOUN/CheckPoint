import { afterEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { Assistant } from "../src/Support";
import { set } from "../src/store";
import { diagnostic, attempt, update, startLedger } from "../src/restoration";
import { draft, type Item, type Prefs } from "../src/model";
import { invoke } from "@tauri-apps/api/core";
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
afterEach(() => {
  cleanup();
  set({ lib: undefined, assistant: false, report: undefined });
  vi.resetAllMocks();
});
it("requires separate consent for model context and sanitized diagnostics", async () => {
  const save = draft("hidden-project");
  save.items = [
    {
      kind: "app",
      name: "Fixture software",
      path: "/private/folder",
      key: "private-key",
    } as Item,
  ];
  let ledger = startLedger([0]);
  ledger = update(ledger, 0, attempt(save, ledger, 0, "Failed"));
  const details = diagnostic(save, ledger);
  expect(JSON.stringify(details)).not.toContain("private");
  set({
    assistant: true,
    lib: {
      projects: [],
      saves: [],
      events: [],
      bytes: 0,
      prefs: {
        ai: "openai",
        model: "fixture",
        lang: "en",
        history: true,
      } as Prefs,
    },
    report: { id: "secret", codes: [], details },
  });
  const reviews: string[] = [];
  vi.mocked(invoke).mockImplementation(async (_cmd, data) => {
    const args = (data as { request: { op: string; text: string } }).request;
    if (args.op === "prepare") {
      reviews.push(args.text);
      return {
        token: String(reviews.length),
        provider: "openai",
        body: args.text,
      };
    }
    return "previous response";
  });
  render(<Assistant />);
  const input = screen.getByRole("textbox");
  const enter = () => fireEvent.keyDown(input, { key: "Enter" });
  const ask = async (q: string, n: number) => {
    fireEvent.change(input, { target: { value: q } });
    enter();
    await waitFor(() => expect(reviews.length).toBe(n));
    await waitFor(() =>
      expect(document.querySelector(".helpdesk pre")).toBeTruthy(),
    );
  };
  await ask("question_one", 1);
  expect(reviews[0]).not.toContain("Fixture software");
  enter();
  await screen.findByText("previous response");
  await ask("question_two", 2);
  expect(reviews[1]).not.toContain("previous response");
  fireEvent.change(input, { target: { value: "changed" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Share context" }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Attach/ }));
  enter();
  await waitFor(() => expect(reviews.length).toBe(3));
  expect(reviews[2]).toContain("previous response");
  expect(reviews[2]).toContain("Fixture software");
  expect(reviews[2]).not.toContain("private-key");
});
