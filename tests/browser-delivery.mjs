import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";
const src = readFileSync("extensions/browser/review.js", "utf8");
const handler = src.slice(src.indexOf('el("confirm").onclick'));
async function restore(policy, existing = false, failWindow = 0) {
  const url = "https://fixture.test/docs";
  const items = [1, 1, 2].map((window) => ({ path: url, window }));
  const events = [];
  const controls = {
    confirm: {},
    status: {},
    items: {
      querySelectorAll: () => [],
      children: items.map(() => ({ firstChild: { checked: true } })),
    },
  };
  const chrome = {
    tabs: {
      query: async () => (existing ? [{ url }] : []),
      create: async () => ({ id: 10 }),
    },
    windows: {
      create: async () => {
        if (failWindow-- > 0) throw Error("fixture unavailable");
        return { id: 2, tabs: [{ id: 2 }] };
      },
    },
  };
  const ctx = {
    items,
    restoring: true,
    delivery: { policy, items, transfer: "isolated" },
    safe: (x) => x,
    el: (key) => controls[key],
    message: async (e) => events.push(e),
    handle: (x) => x,
    display() {},
    chrome,
  };
  vm.runInNewContext(handler, ctx);
  await controls.confirm.onclick();
  assert.deepEqual(
    events.map((e) => e.op),
    ["begin", "ack", "begin", "ack", "begin", "ack"],
  );
  assert.deepEqual(
    events.filter((e) => e.op === "ack").map((e) => e.slot),
    [0, 1, 2],
  );
  return events.filter((e) => e.op === "ack").map((e) => e.status);
}
assert.deepEqual(await restore("allow"), [
  "Confirmed",
  "Confirmed",
  "Confirmed",
]);
assert.deepEqual(await restore("window"), [
  "Confirmed",
  "Skipped",
  "Confirmed",
]);
assert.deepEqual(await restore("profile"), ["Confirmed", "Skipped", "Skipped"]);
assert.deepEqual(await restore("global", true), [
  "Skipped",
  "Skipped",
  "Skipped",
]);
assert.deepEqual(await restore("allow", false, 1), [
  "Failed",
  "Confirmed",
  "Confirmed",
]);
console.log(
  "Browser policy, per-item acknowledgement and failure isolation fixtures passed",
);
