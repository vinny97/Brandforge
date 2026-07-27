import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatDateKey, nextScheduleSlot } from "@/lib/content/scheduling";

type AutopilotSettings = {
  workspace_id: string;
  approval_required: boolean;
  posts_per_week: number;
  schedule_days: number[];
  default_post_time: string;
  timezone: string;
};

type PlannerResult = {
  workspaceId: string;
  created: number;
  skipped: number;
  reason?: string;
};

const themes = [
  {
    title: (name: string) => `${name} in focus`,
    objective: "Build brand awareness",
    offer: (name: string, summary: string) =>
      `Explain what ${name} does and why it matters: ${summary}`,
    headline: (name: string) => `Why ${name} matters`,
    templateFamily: "bold-headline",
  },
  {
    title: () => "A useful tip for your audience",
    objective: "Educate the target audience",
    offer: (_name: string, summary: string) =>
      `Share one practical insight connected to this business: ${summary}`,
    headline: () => "A smarter way forward",
    templateFamily: "educational-tip",
  },
  {
    title: (name: string) => `Inside ${name}`,
    objective: "Build trust and consideration",
    offer: (name: string, summary: string) =>
      `Show the thinking, service or product value behind ${name}: ${summary}`,
    headline: (name: string) => `Built differently by ${name}`,
    templateFamily: "product-spotlight",
  },
  {
    title: () => "Solve a customer problem",
    objective: "Create demand",
    offer: (name: string, summary: string) =>
      `Connect a common customer problem to the value offered by ${name}: ${summary}`,
    headline: () => "Turn the problem into progress",
    templateFamily: "bold-headline",
  },
] as const;

async function queuePost(input: {
  settings: AutopilotSettings;
  brand: {
    id: string;
    workspace_id: string;
    name: string;
    short_description: string | null;
    target_audience: string | null;
    default_call_to_action: string | null;
  };
  connectionId: string;
  userId: string;
  scheduledFor: Date;
  themeIndex: number;
}) {
  const admin = createSupabaseAdminClient();
  const timezone = input.settings.timezone || "Europe/London";
  const dateKey = formatDateKey(input.scheduledFor, timezone);
  const idempotencyKey = `autopilot:${input.brand.id}:${dateKey}`;
  const { data: existingPost, error: existingError } = await admin
    .from("social_posts")
    .select("project_id")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existingPost) {
    const { data: existingJob, error: jobLookupError } = await admin
      .from("generation_jobs")
      .select("id")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (jobLookupError) throw jobLookupError;
    if (!existingJob) {
      const { error: repairError } = await admin
        .from("generation_jobs")
        .insert({
          workspace_id: input.brand.workspace_id,
          brand_id: input.brand.id,
          project_id: existingPost.project_id,
          job_type: "CREATIVE_PLANNING",
          status: "QUEUED",
          idempotency_key: idempotencyKey,
          input_payload: { userId: input.userId, mode: "INITIAL" },
          next_attempt_at: new Date().toISOString(),
        });
      if (repairError && repairError.code !== "23505") throw repairError;
    }
    return false;
  }

  const theme = themes[input.themeIndex % themes.length];
  const summary =
    String(input.brand.short_description || input.brand.name).slice(0, 400) ||
    input.brand.name;
  const audience =
    String(input.brand.target_audience || "your customers").slice(0, 240) ||
    "your customers";
  const callToAction =
    String(input.brand.default_call_to_action || "Learn more").slice(0, 40) ||
    "Learn more";
  const title = theme.title(input.brand.name).slice(0, 160);
  const headline = theme.headline(input.brand.name).slice(0, 90);
  const placeholderCaption =
    `BrandForge is creating “${title}” for ${input.brand.name}. It will be ready for review shortly.`.slice(
      0,
      2_200,
    );
  const scheduledFor = input.scheduledFor.toISOString();
  const { data: project, error: projectError } = await admin
    .from("creative_projects")
    .insert({
      workspace_id: input.brand.workspace_id,
      brand_id: input.brand.id,
      title,
      objective: theme.objective,
      offer: theme.offer(input.brand.name, summary).slice(0, 500),
      audience_override: audience,
      additional_instructions:
        "Create a polished, useful Instagram post for the upcoming content calendar. Avoid repeating recent posts.",
      output_format: "INSTAGRAM_PORTRAIT",
      creative_type: "IMAGE_POST",
      platform: "INSTAGRAM",
      status: "QUEUED",
      scheduled_at: scheduledFor,
      content_fingerprint: idempotencyKey,
      created_by_user_id: input.userId,
    })
    .select("id")
    .single();
  if (projectError) throw projectError;

  const creativeBrief = {
    objective: theme.objective,
    intendedAudience: audience.slice(0, 300),
    headline,
    supportingCopy: null,
    callToAction,
    caption: placeholderCaption,
    hashtags: [],
    visualConcept: `An on-brand editorial post for ${input.brand.name}.`,
    imageSubject: `${input.brand.name} ${theme.objective.toLowerCase()}`,
    compositionDirection:
      "Clear mobile-first composition with readable branded typography.",
    imagePrompt: `Create a polished Instagram image for ${input.brand.name}, aligned with its established visual identity and this objective: ${theme.objective}.`,
    exclusions: [],
    templateFamily: theme.templateFamily,
  };
  const { data: version, error: versionError } = await admin
    .from("creative_versions")
    .insert({
      project_id: project.id,
      version_number: 1,
      change_type: "INITIAL_PLACEHOLDER",
      headline,
      supporting_copy: null,
      call_to_action: callToAction,
      caption: placeholderCaption,
      hashtags: [],
      creative_brief: creativeBrief,
      template_key: theme.templateFamily,
      render_options: {
        logoVisible: true,
        textAlignment: "left",
        focalPosition: "center",
      },
      generation_metadata: { autopilotPlaceholder: true },
      created_by_user_id: input.userId,
    })
    .select("id")
    .single();
  if (versionError) {
    await admin.from("creative_projects").delete().eq("id", project.id);
    throw versionError;
  }

  const { error: postError } = await admin.from("social_posts").insert({
    workspace_id: input.brand.workspace_id,
    project_id: project.id,
    version_id: version.id,
    connection_id: input.connectionId,
    status: input.settings.approval_required ? "NEEDS_APPROVAL" : "SCHEDULED",
    caption: placeholderCaption,
    hashtags: [],
    scheduled_for: scheduledFor,
    is_autopilot: true,
    idempotency_key: idempotencyKey,
    metadata: {
      autopilotPlanned: true,
      generationStatus: "QUEUED",
    },
    created_by_user_id: input.userId,
  });
  if (postError) {
    await admin.from("creative_projects").delete().eq("id", project.id);
    if (postError.code === "23505") return false;
    throw postError;
  }

  const { error: jobError } = await admin.from("generation_jobs").insert({
    workspace_id: input.brand.workspace_id,
    brand_id: input.brand.id,
    project_id: project.id,
    job_type: "CREATIVE_PLANNING",
    status: "QUEUED",
    idempotency_key: idempotencyKey,
    input_payload: { userId: input.userId, mode: "INITIAL" },
    next_attempt_at: new Date().toISOString(),
  });
  if (jobError && jobError.code !== "23505") throw jobError;
  return true;
}

async function planWorkspace(
  settings: AutopilotSettings,
  now: Date,
): Promise<PlannerResult> {
  const admin = createSupabaseAdminClient();
  const [
    { data: brand, error: brandError },
    { data: connection, error: connectionError },
    { data: workspace, error: workspaceError },
    { data: upcoming, error: upcomingError },
    { data: occupiedPosts, error: occupiedError },
  ] = await Promise.all([
    admin
      .from("brands")
      .select(
        "id,workspace_id,name,short_description,target_audience,default_call_to_action",
      )
      .eq("workspace_id", settings.workspace_id)
      .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("social_connections")
      .select("id")
      .eq("workspace_id", settings.workspace_id)
      .eq("provider", "INSTAGRAM")
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("workspaces")
      .select("created_by_user_id")
      .eq("id", settings.workspace_id)
      .single(),
    admin
      .from("social_posts")
      .select("scheduled_for")
      .eq("workspace_id", settings.workspace_id)
      .eq("is_autopilot", true)
      .in("status", [
        "DRAFT",
        "NEEDS_APPROVAL",
        "APPROVED",
        "SCHEDULED",
        "PUBLISHING",
        "FAILED",
      ])
      .gte("scheduled_for", now.toISOString()),
    admin
      .from("social_posts")
      .select("scheduled_for")
      .eq("workspace_id", settings.workspace_id)
      .in("status", [
        "DRAFT",
        "NEEDS_APPROVAL",
        "APPROVED",
        "SCHEDULED",
        "PUBLISHING",
        "FAILED",
      ])
      .gte("scheduled_for", now.toISOString()),
  ]);
  if (brandError) throw brandError;
  if (connectionError) throw connectionError;
  if (workspaceError) throw workspaceError;
  if (upcomingError) throw upcomingError;
  if (occupiedError) throw occupiedError;
  if (!brand)
    return {
      workspaceId: settings.workspace_id,
      created: 0,
      skipped: settings.posts_per_week,
      reason: "No completed brand",
    };
  if (!connection)
    return {
      workspaceId: settings.workspace_id,
      created: 0,
      skipped: settings.posts_per_week,
      reason: "Instagram is not connected",
    };

  const desired = Math.max(1, Math.min(7, settings.posts_per_week));
  const missing = Math.max(0, desired - (upcoming ?? []).length);
  const occupied = (occupiedPosts ?? []).flatMap((post) =>
    post.scheduled_for ? [post.scheduled_for] : [],
  );
  let created = 0;
  for (let index = 0; index < missing; index += 1) {
    const slot = nextScheduleSlot({
      scheduleDays: settings.schedule_days,
      defaultPostTime: String(settings.default_post_time).slice(0, 5),
      timeZone: settings.timezone,
      occupied,
      after: now,
    });
    occupied.push(slot.toISOString());
    const didCreate = await queuePost({
      settings,
      brand,
      connectionId: connection.id,
      userId: workspace.created_by_user_id,
      scheduledFor: slot,
      themeIndex: occupied.length + slot.getUTCDate(),
    });
    if (didCreate) created += 1;
  }
  return {
    workspaceId: settings.workspace_id,
    created,
    skipped: desired - created,
  };
}

export async function planAutopilotContent(now = new Date()) {
  const admin = createSupabaseAdminClient();
  const { data: settings, error } = await admin
    .from("workspace_settings")
    .select(
      "workspace_id,approval_required,posts_per_week,schedule_days,default_post_time,timezone",
    )
    .eq("autopilot_enabled", true);
  if (error) throw error;

  const results: PlannerResult[] = [];
  for (const workspaceSettings of settings ?? []) {
    try {
      results.push(
        await planWorkspace(
          workspaceSettings as AutopilotSettings,
          new Date(now),
        ),
      );
    } catch (error) {
      console.error("Autopilot planning failed", {
        workspaceId: workspaceSettings.workspace_id,
        error,
      });
      results.push({
        workspaceId: workspaceSettings.workspace_id,
        created: 0,
        skipped: workspaceSettings.posts_per_week,
        reason: "Planning failed",
      });
    }
  }
  return results;
}
