import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const roots = [resolve(root, "src"), resolve(root, "supabase/functions")];
const checkoutUiTest = resolve(root, "src/components/cart/aiCheckout.ui.test.mjs");

async function findFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) files.push(...await findFiles(path));
    else if (entry.isFile() && /\.test\.(?:js|mjs)$/.test(entry.name)) files.push(path);
  }
  return files;
}

const candidates = (await Promise.all(roots.map(findFiles))).flat();
const tests = [];
for (const file of candidates) {
  if (file === checkoutUiTest) {
    tests.push(file);
    continue;
  }
  if (file.endsWith(".ui.test.mjs")) continue;
  const source = await readFile(file, "utf8");
  if (source.includes("node:test")) tests.push(file);
}

tests.sort();
if (!tests.length) {
  console.error("No Node-compatible test files were found.");
  process.exitCode = 1;
} else {
  const loaderRegistration = resolve(root, "scripts/register-node-extensionless-loader.mjs");
  const result = spawnSync(process.execPath, ["--import", loaderRegistration, "--test", ...tests], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
