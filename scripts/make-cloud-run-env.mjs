#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Converts a standard KEY=VALUE `.env` file (e.g. copied from Render's
 * Environment tab) into a Cloud Run `--env-vars-file` YAML file.
 *
 * - Strips Cloud Run reserved variables (PORT, K_SERVICE, K_REVISION, K_CONFIGURATION)
 * - Strips Render 512MB heap caps & removed Trigger.dev variables
 * - Properly quotes every value as a YAML string so gcloud never rejects
 *   unquoted booleans (`true`/`false`), numbers, or colons.
 */
const SKIP_KEYS = new Set([
  "PORT",
  "K_SERVICE",
  "K_REVISION",
  "K_CONFIGURATION",
  "NODE_OPTIONS",
  "NODE_VERSION",
  "BRANDFORGE_NODE_HEAP_MB",
  "BRANDFORGE_WORKER_START_DELAY_MS",
  "FEATURE_TRIGGER_JOBS",
  "FEATURE_TRIGGER_DRAIN",
  "TRIGGER_SECRET_KEY",
  "TRIGGER_PROJECT_REF",
  "TRIGGER_DRAIN_BATCH",
]);

const inputPath = resolve(process.argv[2] ?? "render.env");
const outputPath = resolve(process.argv[3] ?? "cloud-run.env.yaml");

let raw;
try {
  raw = readFileSync(inputPath, "utf8");
} catch {
  console.error(`Could not read ${inputPath}.`);
  console.error("Create render.env with your KEY=VALUE variables first, then re-run:");
  console.error("  node scripts/make-cloud-run-env.mjs render.env cloud-run.env.yaml");
  process.exit(1);
}

const entries = new Map();
for (const line of raw.split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eqIndex = trimmed.indexOf("=");
  if (eqIndex <= 0) continue;

  const key = trimmed.slice(0, eqIndex).replace(/^export\s+/, "").trim();
  let value = trimmed.slice(eqIndex + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  if (!key || !value || SKIP_KEYS.has(key)) continue;
  entries.set(key, value);
}

const yaml =
  Array.from(entries.entries())
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n") + "\n";

writeFileSync(outputPath, yaml, { mode: 0o600 });
console.log(`Wrote ${entries.size} environment variables to ${outputPath}`);
