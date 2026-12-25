import { stage, db, exchange, origin } from "./host-fixture.mjs";
import assert from "node:assert/strict";
stage("chrome", origin);
for (const [source, item] of [
  [
    origin,
    {
      kind: "tab",
      path: "https://example.test/",
      name: "Fixture",
      pinned: true,
      group: "5|unit",
      window: 3,
    },
  ],
  [
    "--checkpoint-vscode",
    {
      kind: "code",
      path: "C:\\fixture\\example.rs",
      name: "example.rs",
      line: 12,
      column: 3,
      group: "1",
    },
  ],
]) {
  const key =
    item.kind === "code"
      ? "code"
      : "chrome-12345678-0000-4000-8000-000000000000";
  const items = [item];
  assert.equal(exchange(source, { op: "capture", items }).op, "ok");
  const blob = db.prepare("SELECT data FROM vault WHERE id=?").get(key).data;
  assert(!Buffer.from(blob).includes(item.name));
  stage("out-" + key, { op: "restore", items, time: Date.now() });
  const delivery = exchange(source, { op: "restore" }),
    transfer = delivery.transfer,
    result = delivery.items[0];
  assert.equal(exchange(source, { op: "restore" }).transfer, transfer);
  assert.equal(exchange(source, { op: "begin", transfer, slot: 0 }).op, "ok");
  assert.equal(exchange(source, { op: "begin", transfer, slot: 0 }), null);
  assert.equal(
    exchange(source, { op: "ack", transfer, slot: 0, status: "Confirmed" }).op,
    "ok",
  );
  for (const [k, v] of Object.entries(item)) assert.equal(result[k], v);
  assert.deepEqual(exchange(source, { op: "restore" }).items, []);
}
assert.equal(
  exchange(origin, {
    op: "capture",
    items: [{ kind: "tab", path: "https://example.test/?token=x" }],
  }),
  null,
);
assert.equal(
  exchange(origin, {
    op: "capture",
    items: [{ kind: "app", path: "C:\\test.exe" }],
  }),
  null,
);
assert.equal(exchange(origin, { browser: "brave", op: "restore" }), null);
stage("brave", origin);
stage("out-brave-12345678-0000-4000-8000-000000000000", {
  op: "restore",
  items: [{ kind: "tab", path: "https://example.test/" }],
  time: Date.now(),
});
assert.deepEqual(exchange(origin, { op: "restore" }).items, []);
assert.equal(
  exchange(origin, { op: "restore", browser: "brave" }).items.length,
  1,
);
db.close();
console.log("Native browser and VS Code protocols passed");
