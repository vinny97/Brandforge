import { randomUUID } from "node:crypto";
import Link from "next/link";

import { createCreative } from "@/app/actions/creatives";
import { CreatePostComposer } from "@/components/creatives/create-post-composer";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function TestCreatePage({
  params,
  searchParams,
}: {
  params: Promise<{ testWorkspaceId: string }>;
  searchParams: Promise<{ sessionId?: string }>;
}) {
  const { testWorkspaceId } = await params;
  const { sessionId } = await searchParams;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
    { write: true },
  );
  if (testWorkspace.status !== "ACTIVE")
    return <p>This workspace is archived.</p>;
  if (!sessionId)
    return (
      <div>
        <Link
          href={`/app/testing/${testWorkspaceId}`}
          className="text-sm font-semibold text-[#6a655c]"
        >
          ← Test workspace
        </Link>
        <h1 className="mt-6 text-3xl font-semibold">Create a session first</h1>
      </div>
    );
  const database = createSupabaseAdminClient();
  const [
    { data: session },
    { data: brand },
    { data: products },
    { data: rawAssets },
  ] = await Promise.all([
    database
      .from("internal_test_sessions")
      .select("id,title,input_brief,workspace_id,brand_id,status")
      .eq("id", sessionId)
      .eq("internal_test_workspace_id", testWorkspaceId)
      .maybeSingle(),
    database
      .from("brands")
      .select("id,name")
      .eq("id", testWorkspace.brand_id)
      .single(),
    database
      .from("products_services")
      .select("id,name,description,type")
      .eq("brand_id", testWorkspace.brand_id)
      .eq("is_active", true)
      .limit(8),
    database
      .from("assets")
      .select("id,storage_bucket,storage_path,source,subject_tags")
      .eq("workspace_id", testWorkspace.workspace_id)
      .eq("brand_id", testWorkspace.brand_id)
      .eq("approval_status", "APPROVED")
      .eq("eligibility_status", "READY_TO_USE")
      .eq("do_not_use", false)
      .order("is_preferred", { ascending: false })
      .limit(4),
  ]);
  if (
    !session ||
    session.workspace_id !== testWorkspace.workspace_id ||
    session.brand_id !== testWorkspace.brand_id ||
    session.status !== "ACTIVE"
  )
    return <p>INTERNAL_TEST_RECORD_NOT_FOUND</p>;
  if (!brand) return <p>INTERNAL_TEST_RECORD_NOT_FOUND</p>;
  const assets = await Promise.all(
    (rawAssets ?? []).map(async (asset) => {
      const { data } = await database.storage
        .from(asset.storage_bucket)
        .createSignedUrl(asset.storage_path, 900);
      return {
        id: asset.id,
        label:
          asset.subject_tags?.[0] ??
          (asset.source === "UPLOAD" ? "Brand image" : "Website image"),
        url: data?.signedUrl ?? null,
      };
    }),
  );
  return (
    <CreatePostComposer
      action={createCreative}
      idempotencyKey={randomUUID()}
      brands={[brand]}
      primaryBrandId={brand.id}
      objectives={[
        "Promote an offer",
        "Generate leads",
        "Increase bookings",
        "Sell a product",
        "Promote a service",
        "Build awareness",
        "Educate customers",
        "Announce something",
      ]}
      defaultObjective="Build awareness"
      initialPrompt={session.input_brief ?? ""}
      defaultAudience=""
      defaultDirection="Internal test session: preserve real customer-safe claims only."
      assets={assets}
      products={products ?? []}
      internalTestSessionId={session.id}
    />
  );
}
