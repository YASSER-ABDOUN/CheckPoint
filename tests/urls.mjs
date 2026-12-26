import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
const source = readFileSync("extensions/browser/review.js", "utf8");
const check = vm.runInNewContext(
  "const el=()=>({value:''});" +
    source.slice(
      source.indexOf("function safe"),
      source.indexOf("async function message"),
    ) +
    ";reviewUrl",
  { URL },
);
const ids = new Set();
for (const row of JSON.parse(readFileSync("tests/urls.json", "utf8"))) {
  assert.ok(row.description && !ids.has(row.id));
  ids.add(row.id);
  const [value, reason] = check(row.input, row.mode, row.exclusions);
  assert.equal(!!value, row.accepted, row.id);
  assert.equal(value, row.normalized, row.id);
  assert.equal(reason, row.rejection, row.id);
}
