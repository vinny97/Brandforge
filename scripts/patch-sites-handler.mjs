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
    "const require = __brandforgeCreateRequire(import.meta.url);",
    "",
  ].join("\n");
  await writeFile(handlerPath, `${requireShim}${source}`);
}
