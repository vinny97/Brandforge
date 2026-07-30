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

export async function startCreativeEditorTestRun(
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
  const projectId = String(formData.get("projectId") ?? "");
  const database = createSupabaseAdminClient();
  const { data: project, error } = await database
    .from("creative_projects")
    .select("id,current_version_id,creative_type,output_format")
    .eq("id", projectId)
    .eq("workspace_id", testWorkspace.workspace_id)
    .maybeSingle();
  if (error) throw error;
  if (!project) throw new Error("EDITOR_TEST_PROJECT_NOT_FOUND");
  const { data: version, error: versionError } = project.current_version_id
    ? await database
        .from("creative_versions")
        .select("id,generation_metadata")
        .eq("id", project.current_version_id)
        .eq("project_id", project.id)
        .maybeSingle()
    : { data: null, error: null };
  if (versionError) throw versionError;
  const metadata = version?.generation_metadata as {
    renderRecipe?: { template?: { id?: string } };
  } | null;
  const { data: run, error: runError } = await database
    .from("creative_editor_test_runs")
    .insert({
      internal_test_workspace_id: internalTestWorkspaceId,
      workspace_id: testWorkspace.workspace_id,
      brand_id: testWorkspace.brand_id,
      project_id: project.id,
      creative_version_id: version?.id ?? null,
      template_id: metadata?.renderRecipe?.template?.id ?? null,
      output_format: project.output_format,
      creative_type: project.creative_type,
      diagnostics: { launch: "ADMIN_TESTING_CENTRE" },
      created_by: user.id,
    })
    .select("id")
    .single();
  if (runError) throw runError;
  redirect(
    `/app/projects/${project.id}/editor?${new URLSearchParams({
      source: "PROJECT",
      ...(version?.id ? { version: version.id } : {}),
      returnTo: `/app/testing/${internalTestWorkspaceId}/editor?run=${run.id}`,
    }).toString()}`,
  );
}

export async function completeCreativeEditorTestRun(
  internalTestWorkspaceId: string,
  runId: string,
  formData: FormData,
) {
  const user = await requireUser();
  await requireInternalTestWorkspaceAccess(user.id, internalTestWorkspaceId, {
    write: true,
  });
  const outcome = String(formData.get("outcome") ?? "");
  if (
    !(["PREFERRED", "USABLE", "NEEDS_WORK", "UNUSABLE"] as string[]).includes(
      outcome,
    )
  )
    throw new Error("EDITOR_TEST_OUTCOME_INVALID");
  const { error } = await createSupabaseAdminClient()
    .from("creative_editor_test_runs")
    .update({
      status: "COMPLETE",
      outcome,
      notes:
        String(formData.get("notes") ?? "")
          .trim()
          .slice(0, 2_000) || null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId)
    .eq("internal_test_workspace_id", internalTestWorkspaceId);
  if (error) throw error;
  revalidatePath(`/app/testing/${internalTestWorkspaceId}/editor`);
}

export async function updateCreativeEditorTemplateQualification(
  testWorkspaceId: string,
  formData: FormData,
) {
  const user = await requireUser();
  await requireInternalTestWorkspaceAccess(user.id, testWorkspaceId, {
    write: true,
  });
  const templateId = String(formData.get("templateId") ?? "").trim();
  const templateVersion = Number(formData.get("templateVersion"));
  const status = String(formData.get("status") ?? "");
  const formats = formData
    .getAll("formats")
    .map((value) => String(value))
    .filter((value) =>
      ["INSTAGRAM_SQUARE", "INSTAGRAM_PORTRAIT", "STORY"].includes(value),
    );
  if (
    !/^[a-z0-9_-]{2,120}$/.test(templateId) ||
    !Number.isInteger(templateVersion)
  )
    throw new Error("EDITOR_QUALIFICATION_INVALID_TEMPLATE");
  if (
    !(
      ["NOT_STARTED", "IN_PROGRESS", "QUALIFIED", "REJECTED"] as string[]
    ).includes(status)
  )
    throw new Error("EDITOR_QUALIFICATION_INVALID_STATUS");
  if (status === "QUALIFIED" && !formats.length)
    throw new Error("EDITOR_QUALIFICATION_FORMAT_REQUIRED");
  const { error } = await createSupabaseAdminClient()
    .from("creative_editor_template_qualifications")
    .upsert({
      template_id: templateId,
      template_version: templateVersion,
      status,
      document_schema_version: 1,
      qualified_formats: formats,
      notes:
        String(formData.get("notes") ?? "")
          .trim()
          .slice(0, 1_000) || null,
      qualified_by: status === "QUALIFIED" ? user.id : null,
      qualified_at: status === "QUALIFIED" ? new Date().toISOString() : null,
    });
  if (error) throw error;
  revalidatePath(`/app/testing/${testWorkspaceId}/editor`);
}
