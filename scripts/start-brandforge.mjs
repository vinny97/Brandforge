import { spawn } from "node:child_process";
import { resolve } from "node:path";

const nextCli = resolve("node_modules/next/dist/bin/next");
const workerEntry = resolve("workers/brandforge-worker.ts");
const children = new Set();
let stopping = false;
let workerRestart;

function startProcess(label, args) {
  const child = spawn(process.execPath, args, {
    env: process.env,
    stdio: "inherit",
  });
  children.add(child);
  console.log(`[BrandForge] ${label} started (pid ${child.pid}).`);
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
    "--conditions=react-server",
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

if (process.env.DISABLE_EMBEDDED_WORKER !== "true") startWorker();

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  if (workerRestart) clearTimeout(workerRestart);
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
