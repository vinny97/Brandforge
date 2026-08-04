import { defineConfig } from "@trigger.dev/sdk";

/**
 * Trigger.dev project config.
 * Set TRIGGER_PROJECT_REF in the environment (e.g. proj_xxxx from the dashboard).
 * Deploy tasks with: npx trigger.dev@latest deploy
 */
export default defineConfig({
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_rpfnhjxfluhrreesosto",
  runtime: "node-22",
  logLevel: "info",
  maxDuration: 3600,
  retries: {
    enabledInDev: true,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1_000,
      maxTimeoutInMs: 30_000,
      factor: 2,
      randomize: true,
    },
  },
  dirs: ["./trigger"],
});
