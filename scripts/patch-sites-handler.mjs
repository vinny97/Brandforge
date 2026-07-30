import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const handlerPath = resolve(
  "dist/server/server-functions/default/handler.mjs",
);
const marker = "__brandforgeCreateRequire";
const source = await readFile(handlerPath, "utf8");

if (!source.includes(marker)) {
  const requireShim = [
    'import { createRequire as __brandforgeCreateRequire } from "node:module";',
    'const __brandforgeRequire = __brandforgeCreateRequire("/worker/index.js");',
    "globalThis.require ??= __brandforgeRequire;",
    "",
  ].join("\n");
  const patchedSource = source.replace(
    /(?<![.\w])require\(/g,
    "__brandforgeRequire(",
  );
  await writeFile(handlerPath, `${requireShim}${patchedSource}`);
}
