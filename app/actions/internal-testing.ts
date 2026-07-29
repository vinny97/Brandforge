"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/require-user";
import { setCurrentWorkspace } from "@/lib/auth/workspace-access";
import {
  requireInternalTestAdmin,
  requireInternalTestWorkspaceAccess,
} from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { normaliseWebsiteUrl } from "@/lib/brandforge/url-safety";

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "internal-test"
  );
}

function required(value: FormDataEntryValue | null, label: string, max = 160) {
  const text = String(value ?? "")
    .trim()
    .slice(0, max);
  if (text.length < 2) throw new Error(`Enter a ${label}.`);
  return text;
}

export async function createInternalTestWorkspace(formData: FormData) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const name = required(formData.get("name"), "test workspace name");
  const businessName = required(formData.get("businessName"), "business name");
  const category = required(
    formData.get("businessCategory"),
    "business category",
    80,
  );
  const rawWebsite = String(formData.get("websiteUrl") ?? "").trim();
  let websiteUrl: string | null = null;
  if (rawWebsite) websiteUrl = normaliseWebsiteUrl(rawWebsite);
  const database = createSupabaseAdminClient();
  const workspaceId = randomUUID();
  const brandId = randomUUID();
  const testWorkspaceId = randomUUID();
  const slug = `${slugify(name)}-${randomUUID().slice(0, 6)}`;

  const { error: workspaceError } = await database.from("workspaces").insert({
    id: workspaceId,
    name,
    slug,
    created_by_user_id: user.id,
  });
  if (workspaceError) throw workspaceError;
  try {
    const { error: memberError } = await database
      .from("workspace_members")
      .insert({
        workspace_id: workspaceId,
        user_id: user.id,
        role: "OWNER",
      });
    if (memberError) throw memberError;
    const { error: brandError } = await database.from("brands").insert({
      id: brandId,
      workspace_id: workspaceId,
      name: businessName,
      website_url: websiteUrl,
      industry: category,
      short_description:
        String(formData.get("description") ?? "").trim() || null,
      target_audience:
        String(formData.get("targetAudience") ?? "").trim() || null,
      brand_voice: String(formData.get("brandTone") ?? "").trim() || null,
    });
    if (brandError) throw brandError;
    const { error: testError } = await database
      .from("internal_test_workspaces")
      .insert({
        id: testWorkspaceId,
        workspace_id: workspaceId,
        brand_id: brandId,
        created_by: user.id,
        name,
        business_category: category,
        source_website: websiteUrl,
        notes: String(formData.get("notes") ?? "").trim() || null,
      });
    if (testError) throw testError;
    const { error: accessError } = await database
      .from("internal_test_workspace_members")
      .insert({
        internal_test_workspace_id: testWorkspaceId,
        user_id: user.id,
        role: "MANAGER",
      });
    if (accessError) throw accessError;
  } catch (error) {
    // This is a narrow, compensating cleanup for records created by this request only.
    await database.from("workspaces").delete().eq("id", workspaceId);
    throw error;
  }
  await setCurrentWorkspace(workspaceId);
  revalidatePath("/app/testing");
  redirect(
    `/app/onboarding?brandId=${brandId}&step=${websiteUrl ? "analyse" : "review"}`,
  );
}

export async function enterInternalTestWorkspace(
  internalTestWorkspaceId: string,
  destination: "auto" | "onboarding" | "assets" | "create" = "auto",
) {
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    internalTestWorkspaceId,
  );
  await setCurrentWorkspace(testWorkspace.workspace_id);
  const { data: brand, error } = await createSupabaseAdminClient()
    .from("brands")
    .select("id,onboarding_status")
    .eq("id", testWorkspace.brand_id)
    .single();
  if (error) throw error;
  if (destination === "assets") redirect("/app/brand/assets");
  if (destination === "create" && brand.onboarding_status === "COMPLETE")
    redirect("/app/create");
  if (destination === "onboarding")
    redirect(
      `/app/onboarding?brandId=${brand.id}&step=${
        brand.onboarding_status === "DRAFT" ? "analyse" : "review"
      }`,
    );
  if (brand.onboarding_status !== "COMPLETE")
    redirect(
      `/app/onboarding?brandId=${brand.id}&step=${
        brand.onboarding_status === "DRAFT" ? "analyse" : "review"
      }`,
    );
  redirect("/app");
}

export async function archiveInternalTestWorkspace(
  internalTestWorkspaceId: string,
) {
  const user = await requireUser();
  await requireInternalTestWorkspaceAccess(user.id, internalTestWorkspaceId, {
    write: true,
  });
  const { error } = await createSupabaseAdminClient()
    .from("internal_test_workspaces")
    .update({ status: "ARCHIVED", archived_at: new Date().toISOString() })
    .eq("id", internalTestWorkspaceId);
  if (error) throw error;
  revalidatePath("/app/testing");
  revalidatePath(`/app/testing/${internalTestWorkspaceId}`);
}

export async function createInternalTestSession(
  internalTestWorkspaceId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    internalTestWorkspaceId,
    { write: true },
  );
  if (testWorkspace.status !== "ACTIVE")
    throw new Error("INTERNAL_TEST_WORKSPACE_ARCHIVED");
  const title = required(formData.get("title"), "session title");
  const inputBrief = String(formData.get("inputBrief") ?? "")
    .trim()
    .slice(0, 2_000);
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("internal_test_sessions")
    .insert({
      internal_test_workspace_id: internalTestWorkspaceId,
      workspace_id: testWorkspace.workspace_id,
      brand_id: testWorkspace.brand_id,
      title,
      input_brief: inputBrief || null,
      created_by: user.id,
    })
    .select("id")
    .single();
  if (error) throw error;
  redirect(
    `/app/testing/${internalTestWorkspaceId}/create?sessionId=${data.id}`,
  );
}

export async function updateInternalAttemptReview(
  attemptId: string,
  formData: FormData,
) {
  const user = await requireUser();
  const database = createSupabaseAdminClient();
  const { data: attempt, error } = await database
    .from("internal_test_attempts")
    .select("id,internal_test_sessions(id,internal_test_workspace_id)")
    .eq("id", attemptId)
    .single();
  if (error) throw error;
  const session = Array.isArray(attempt.internal_test_sessions)
    ? attempt.internal_test_sessions[0]
    : attempt.internal_test_sessions;
  if (!session?.internal_test_workspace_id)
    throw new Error("INTERNAL_TEST_RECORD_NOT_FOUND");
  await requireInternalTestWorkspaceAccess(
    user.id,
    session.internal_test_workspace_id,
    { write: true },
  );
  const outcome = String(formData.get("outcome") ?? "");
  if (
    outcome &&
    !["PREFERRED", "USABLE", "NEEDS_WORK", "UNUSABLE"].includes(outcome)
  )
    throw new Error("Invalid internal outcome.");
  const { error: updateError } = await database
    .from("internal_test_attempts")
    .update({
      internal_outcome: outcome || null,
      internal_notes:
        String(formData.get("notes") ?? "")
          .trim()
          .slice(0, 2_000) || null,
    })
    .eq("id", attemptId);
  if (updateError) throw updateError;
  revalidatePath("/app/testing");
  revalidatePath(
    `/app/testing/${session.internal_test_workspace_id}/sessions/${session.id}`,
  );
  revalidatePath(
    `/app/testing/${session.internal_test_workspace_id}/riverflow`,
  );
}
