import { spawn } from "node:child_process";
import { resolve } from "node:path";

const nextCli = resolve("node_modules/next/dist/bin/next");
const workerEntry = resolve("workers/brandforge-worker.ts");
const children = new Set();
let stopping = false;
let workerRestart;
let workerDelay;

/**
 * Free Render instances are ~512MB. Cap V8 heaps so web + embedded worker
 * do not OOM the cgroup on cold start. Native memory (sharp, etc.) is extra.
 */
const defaultHeapMb = process.env.BRANDFORGE_NODE_HEAP_MB ?? "220";
const workerStartDelayMs = Number(
  process.env.BRANDFORGE_WORKER_START_DELAY_MS ?? "12000",
);

function childEnv(label) {
  const heapFlag = `--max-old-space-size=${defaultHeapMb}`;
  const existing = process.env.NODE_OPTIONS ?? "";
  const hasHeap = /--max-old-space-size=\d+/.test(existing);
  return {
    ...process.env,
    NODE_OPTIONS: hasHeap ? existing : `${existing} ${heapFlag}`.trim(),
    BRANDFORGE_PROCESS_ROLE: label,
  };
}

function startProcess(label, args) {
  const child = spawn(process.execPath, args, {
    env: childEnv(label),
    stdio: "inherit",
  });
  children.add(child);
  console.log(
    `[BrandForge] ${label} started (pid ${child.pid}, heap≤${defaultHeapMb}MB).`,
  );
  child.once("exit", (code, signal) => {
    children.delete(child);
    console.log(
      `[BrandForge] ${label} stopped (${signal || `exit ${code ?? 1}`}).`,
    );
  });
  return child;
}

const web = startProcess("web", [nextCli, "start"]);

function startWorker() {
  if (stopping) return;
  const worker = startProcess("embedded worker", [
    "--import",
    resolve("workers/server-only-loader.mjs"),
    "--import",
    "tsx",
    workerEntry,
  ]);
  worker.once("exit", () => {
    if (stopping) return;
    console.error(
      "[BrandForge] Embedded worker exited unexpectedly; restarting in 5 seconds.",
    );
    workerRestart = setTimeout(startWorker, 5_000);
  });
}

// Stagger worker start so Next cold-start and worker import peaks do not stack.
if (process.env.DISABLE_EMBEDDED_WORKER !== "true") {
  const delay = Number.isFinite(workerStartDelayMs)
    ? Math.max(0, workerStartDelayMs)
    : 12_000;
  console.log(
    `[BrandForge] Embedded worker will start in ${Math.round(delay / 1000)}s (set DISABLE_EMBEDDED_WORKER=true to skip).`,
  );
  workerDelay = setTimeout(startWorker, delay);
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  if (workerRestart) clearTimeout(workerRestart);
  if (workerDelay) clearTimeout(workerDelay);
  console.log(`[BrandForge] Received ${signal}; stopping services.`);
  for (const child of children) child.kill("SIGTERM");
  setTimeout(() => {
    for (const child of children) child.kill("SIGKILL");
  }, 20_000).unref();
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => shutdown(signal));
}

web.once("exit", (code) => {
  shutdown("web exit");
  process.exitCode = code ?? 1;
});
