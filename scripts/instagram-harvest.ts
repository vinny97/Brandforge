/**
 * Manual/daily Instaloader Instagram harvest runner.
 *
 * Examples:
 *   node --conditions=react-server --import tsx scripts/instagram-harvest.ts
 *   node --conditions=react-server --import tsx scripts/instagram-harvest.ts --brand=<uuid> --handle=brandhandle
 *   node --conditions=react-server --import tsx scripts/instagram-harvest.ts --brand=<uuid> --website=https://brand.com
 *
 * Requires the production/Next environment variables plus:
 *   FEATURE_INSTAGRAM_HARVEST=true
 *   INSTALOADER_BIN (optional; defaults to /opt/homebrew/bin/instaloader or PATH)
 *   INSTALOADER_SESSIONFILE / INSTALOADER_LOGIN_USERNAME (optional auth)
 */
import { createSupabaseAdminClient } from "../lib/supabase/admin";
import { syncInstagramProfilePosts } from "../lib/instagram/collector";
import { runDailyInstagramHarvest } from "../lib/instagram/daily-harvest";
import { resolveBrandInstagramProfile } from "../lib/instagram/resolve-profile";

if (typeof globalThis.WebSocket === "undefined") {
  const wsModuleName = "ws";
  const wsModule = (await import(wsModuleName)) as { default?: unknown };
  globalThis.WebSocket = (wsModule.default ??
    wsModule) as typeof globalThis.WebSocket;
}

function arg(name: string) {
  const prefix = `--${name}=`;
  const hit = process.argv.slice(2).find((value) => value.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : undefined;
}

function numberArg(name: string) {
  const value = arg(name);
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

async function main() {
  const database = createSupabaseAdminClient();
  const brandId = arg("brand");
  const handleArg = arg("handle");
  const workspaceArg = arg("workspace");
  const websiteArg = arg("website");
  const count = numberArg("count");
  const analysisCount = numberArg("analysis");
  const templateLimit = numberArg("templates");

  if (brandId && (handleArg || websiteArg)) {
    let workspaceId = workspaceArg;
    if (!workspaceId) {
      const { data: brand, error } = await database
        .from("brands")
        .select("workspace_id")
        .eq("id", brandId)
        .single();
      if (error || !brand?.workspace_id) {
        throw new Error(`Brand ${brandId} was not found.`);
      }
      workspaceId = String(brand.workspace_id);
    }
    let handle = handleArg?.replace(/^@/, "").trim().toLowerCase();
    let profileUrl: string | undefined;
    if (!handle) {
      const resolved = await resolveBrandInstagramProfile({
        database,
        workspaceId,
        brandId,
        websiteUrl: websiteArg,
      });
      if (!resolved) {
        throw new Error("Could not resolve an Instagram handle for this brand.");
      }
      handle = resolved.handle;
      profileUrl = resolved.profileUrl;
    }
    const result = await syncInstagramProfilePosts({
      database,
      workspaceId,
      brandId,
      handle,
      profileUrl,
      count: count ?? 12,
      analysisCount: analysisCount ?? 5,
      templateLimit,
      mode: "MANUAL",
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const result = await runDailyInstagramHarvest({
    database,
    workspaceId: workspaceArg,
    brandId,
    handle: handleArg,
    count,
    analysisCount,
    templateLimit,
  });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error("Instagram harvest failed:", error);
  process.exitCode = 1;
});
