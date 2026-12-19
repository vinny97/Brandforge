/**
 * One-off repair for stuck free onboarding preview items.
 *
 * Re-queues recent FREE_PREVIEW/UNLOCKED items that never reached MEDIA_READY
 * (FAILED, or stuck in COPY_READY/PLANNED because a generation job died on a
 * provider outage) through the production retry path. Successful posts are
 * kept; everything else for the affected brands is replaced and re-materialized.
 *
 * Requires the production worker environment (getServerEnvironment validation)
 * plus the react-server resolution condition for "server-only" modules:
 *
 *   NODE_OPTIONS="--conditions=react-server" npx tsx scripts/repair-onboarding-previews.ts --dry-run
 *
 * Use scripts/repair-onboarding-previews.sh to load the Cloud Run env.
 */
import { createSupabaseAdminClient } from "../lib/supabase/admin";
import { OnboardingPreviewService } from "../lib/onboarding/preview-service";

// supabase-js initializes its realtime client even for REST-only usage; on
// Node < 22 it needs a global WebSocket implementation. The repair script
// never opens a socket.
if (typeof globalThis.WebSocket === "undefined") {
  // Non-literal specifier: ws ships no type declarations here and this is a
  // runtime-only shim.
  const wsModuleName = "ws";
  const wsModule = (await import(wsModuleName)) as { default?: unknown };
  globalThis.WebSocket = (wsModule.default ??
    wsModule) as typeof globalThis.WebSocket;
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const sinceArg =
  args.find((arg) => arg.startsWith("--since="))?.slice("--since=".length) ??
  "2026-12-01";
const brandFilter = args
  .find((arg) => arg.startsWith("--brand="))
  ?.slice("--brand=".length);

async function main() {
  const admin = createSupabaseAdminClient();
  const service = new OnboardingPreviewService(admin);

  const { data: batches, error: batchesError } = await admin
    .from("onboarding_preview_batches")
    .select("id,brand_id,workspace_id");
  if (batchesError) throw batchesError;
  const batchById = new Map(
    (batches ?? []).map((batch) => [batch.id, batch] as const),
  );

  const { data: items, error: itemsError } = await admin
    .from("onboarding_preview_items")
    .select("id,batch_id,access_state,generation_status,created_at")
    .in("access_state", ["FREE_PREVIEW", "UNLOCKED"])
    .in("generation_status", ["FAILED", "COPY_READY", "PLANNED"])
    .gte("created_at", sinceArg)
    .order("created_at", { ascending: true });
  if (itemsError) throw itemsError;

  type BrandEntry = {
    batch: { id: string; brand_id: string; workspace_id: string };
    items: Array<{
      id: string;
      access_state: string;
      generation_status: string;
    }>;
  };
  const byBrand = new Map<string, BrandEntry>();
  for (const item of items ?? []) {
    const batch = batchById.get(item.batch_id);
    if (!batch) continue;
    if (brandFilter && batch.brand_id !== brandFilter) continue;
    const entry: BrandEntry = byBrand.get(batch.brand_id) ?? {
      batch,
      items: [],
    };
    entry.items.push(item);
    byBrand.set(batch.brand_id, entry);
  }

  if (byBrand.size === 0) {
    console.log(`No stuck free-preview items since ${sinceArg}.`);
    return;
  }

  for (const [brandId, { batch: targetBatch, items: stuckItems }] of byBrand) {
    console.log(
      `brand ${brandId} (batch ${targetBatch.id}): ${stuckItems.length} stuck item(s) — ${stuckItems
        .map((item) => `${item.generation_status}/${item.access_state}`)
        .join(", ")}`,
    );
    if (dryRun) continue;

    const { data: onboarding, error: onboardingError } = await admin
      .from("workspace_onboarding")
      .select("owner_user_id")
      .eq("workspace_id", targetBatch.workspace_id)
      .maybeSingle();
    if (onboardingError) throw onboardingError;
    const userId = onboarding?.owner_user_id as string | undefined;
    if (!userId) {
      console.error(
        `brand ${brandId}: no workspace owner for ${targetBatch.workspace_id}; skipping`,
      );
      continue;
    }

    const result = await service.retryFailedFreePreviews({
      workspaceId: targetBatch.workspace_id,
      brandId,
      userId,
      mode: "all",
    });
    console.log(`  retry queued:`, JSON.stringify(result));
  }
}

main().catch((error) => {
  console.error("repair failed:", error);
  process.exit(1);
});