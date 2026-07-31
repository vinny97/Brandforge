import "server-only";

import { publicBusinessProfileUrls } from "@/lib/business-research/social-profiles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function stringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function safeUrl(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

function connectedProfileUrl(connection: {
  provider: string;
  account_name: string | null;
  metadata: unknown;
}) {
  const metadata =
    connection.metadata && typeof connection.metadata === "object"
      ? (connection.metadata as Record<string, unknown>)
      : {};
  for (const key of ["profileUrl", "profile_url", "url", "permalink"]) {
    const url = safeUrl(metadata[key]);
    if (url) return url;
  }
  if (connection.provider === "INSTAGRAM" && connection.account_name)
    return `https://www.instagram.com/${encodeURIComponent(connection.account_name.replace(/^@/, ""))}`;
  return undefined;
}

export async function getBrandLibraryData(input: {
  workspaceId: string;
  brandId: string;
}) {
  const database = createSupabaseAdminClient();
  const [assetsResult, connectionsResult, factsResult] = await Promise.all([
    database
      .from("assets")
      .select(
        "id,type,source,storage_bucket,storage_path,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,created_at,metadata",
      )
      .eq("workspace_id", input.workspaceId)
      .eq("brand_id", input.brandId)
      .neq("type", "FINAL_CREATIVE")
      .order("created_at", { ascending: false })
      .limit(150),
    database
      .from("social_connections")
      .select(
        "id,provider,status,account_name,account_external_id,metadata,updated_at",
      )
      .eq("workspace_id", input.workspaceId)
      .order("updated_at", { ascending: false }),
    database
      .from("brand_facts")
      .select("key,value_json")
      .eq("brand_id", input.brandId)
      .eq("fact_type", "IDENTITY")
      .in("key", ["social_urls", "manual_social_urls"]),
  ]);
  if (assetsResult.error) throw assetsResult.error;
  if (connectionsResult.error) throw connectionsResult.error;
  if (factsResult.error) throw factsResult.error;

  const assets = await Promise.all(
    (assetsResult.data ?? []).map(async (asset) => {
      const { data } = await database.storage
        .from(asset.storage_bucket)
        .createSignedUrl(asset.storage_path, 3_600);
      return { ...asset, imageUrl: data?.signedUrl ?? null };
    }),
  );
  const factByKey = new Map(
    (factsResult.data ?? []).map((fact) => [fact.key, fact.value_json]),
  );
  return {
    assets,
    connectedProfiles: (connectionsResult.data ?? []).map((connection) => ({
      ...connection,
      profileUrl: connectedProfileUrl(connection),
    })),
    scannedProfiles: publicBusinessProfileUrls(
      stringArray(factByKey.get("social_urls")),
    ),
    manualProfiles: publicBusinessProfileUrls(
      stringArray(factByKey.get("manual_social_urls")),
    ),
  };
}
