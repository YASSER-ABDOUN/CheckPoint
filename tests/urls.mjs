import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
const source = readFileSync("extensions/browser/review.js", "utf8");
const safe = vm.runInNewContext(
  "const el=()=>({value:''});" +
    source.slice(
      source.indexOf("function safe"),
      source.indexOf("async function message"),
    ) +
    ";safe",
  { URL },
);
for (const [value, mode, ok] of JSON.parse(
  readFileSync("tests/urls.json", "utf8"),
))
  assert.equal(!!safe(value, mode), ok, value);
