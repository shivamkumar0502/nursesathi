import { readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";

const roots = ["src", "tests"];
const files = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (entry.isFile() && path.endsWith(".js")) files.push(path);
  }
}
for (const root of roots) {
  try { await walk(root); } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
let failed = false;
for (const file of files.sort()) {
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    failed = true;
    process.stderr.write(result.stderr || result.stdout || `Syntax check failed: ${file}\n`);
  }
}
if (failed) process.exitCode = 1;
else process.stdout.write(`JavaScript syntax check passed for ${files.length} files.\n`);
