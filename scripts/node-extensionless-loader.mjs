import { access } from "node:fs/promises";
import { extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const extensions = [".js", ".mjs", ".cjs", ".json"];

export async function resolve(specifier, context, nextResolve) {
  if (!context.parentURL || !specifier.startsWith(".") || specifier.includes("?")) {
    return nextResolve(specifier, context);
  }

  let target;
  try {
    target = new URL(specifier, context.parentURL);
  } catch {
    return nextResolve(specifier, context);
  }
  if (target.protocol !== "file:" || extname(fileURLToPath(target))) {
    return nextResolve(specifier, context);
  }

  const targetPath = fileURLToPath(target);
  for (const extension of extensions) {
    const candidate = `${targetPath}${extension}`;
    try {
      await access(candidate);
      return nextResolve(pathToFileURL(candidate).href, context);
    } catch {
      // Try the next standard Node extension.
    }
  }

  for (const extension of [".js", ".mjs"]) {
    const candidate = `${targetPath}/index${extension}`;
    try {
      await access(candidate);
      return nextResolve(pathToFileURL(candidate).href, context);
    } catch {
      // No matching index module; defer to Node's normal resolution error.
    }
  }

  return nextResolve(specifier, context);
}
