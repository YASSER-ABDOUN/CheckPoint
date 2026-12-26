// Local staging only. Build and validate the binaries before packaging.
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  existsSync,
  writeFileSync,
  constants,
  lstatSync,
} from "node:fs";
import { join, resolve, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
assert.equal(version, "0.3.1");
// A second preview of the same version must leave the original delivery intact.
const dest = resolve(
  "release",
  process.argv.includes("--glass") ? version + "-glass" : version,
);
const target = resolve("src-tauri", "target", "release");
const stem = "Checkpoint_" + version + "_windows_x64_";
const digest = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const files = new Map();
function include(src, rel) {
  assert(lstatSync(src).isFile(), src);
  files.set(rel, src);
}
for (const file of ["checkpoint.exe", "WebView2Loader.dll"])
  include(join(target, file), file);
for (const name of [
  "README",
  "ROADMAP",
  "SECURITY",
  "CHANGELOG",
  "CROSS_PLATFORM_STATUS",
  "BUG_TRACKER",
  "TESTING_REPORT",
  "PERFORMANCE_REPORT",
  "IMPLEMENTATION_REPORT",
])
  include(name + ".md", name + ".md");
for (const dir of ["docs", "extensions/browser", "extensions/vscode"]) {
  for (const f of readdirSync(dir))
    if (/\.(md|html|js|css|json|svg|png)$/.test(f) && !f.includes("0.2"))
      include(join(dir, f), join(dir, f));
}
const installers = [
  ["nsis", "Checkpoint_" + version + "_x64-setup.exe", "setup.exe"],
  ["msi", "Checkpoint_" + version + "_x64_en-US.msi", "setup.msi"],
]
  .map(([folder, file, suffix]) => [
    join(target, "bundle", folder, file),
    stem + suffix,
  ])
  .filter(([f]) => existsSync(f));
const archive = stem + "portable.zip";
assert(
  !existsSync(dest),
  "Existing delivery directory. Preserve it and choose a fresh staging location.",
);
mkdirSync(dest, { recursive: true });
for (const [file, src] of files) {
  const out = join(dest, "Checkpoint", file);
  mkdirSync(dirname(out), { recursive: true });
  copyFileSync(src, out, constants.COPYFILE_EXCL);
}
const sums = [];
for (const [file, name] of installers) {
  copyFileSync(file, join(dest, name), constants.COPYFILE_EXCL);
  assert.equal(digest(file), digest(join(dest, name)));
  sums.push(digest(file) + "  " + name);
}
execFileSync("tar.exe", ["-a", "-cf", archive, "Checkpoint"], {
  cwd: dest,
  windowsHide: true,
});
mkdirSync(".tools", { recursive: true });
const tmp = mkdtempSync(resolve(".tools", "verified-"));
execFileSync("tar.exe", ["-xf", join(dest, archive), "-C", tmp], {
  windowsHide: true,
});
for (const [file, src] of files)
  assert.equal(digest(src), digest(join(tmp, "Checkpoint", file)), file);
sums.push(digest(join(dest, archive)) + "  " + archive);
writeFileSync(join(dest, "SHA256SUMS.txt"), sums.join("\n") + "\n", {
  flag: "wx",
});
console.log("Verified", files.size, "portable files", sums);
