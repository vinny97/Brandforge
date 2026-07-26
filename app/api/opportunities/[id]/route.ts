import { NextResponse } from "next/server";
import { z } from "zod";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { requireOpportunityContext } from "@/lib/opportunities/api-context";
import { OpportunityStore } from "@/lib/opportunities/store";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("VIEWED") }),
  z.object({ action: z.literal("DISMISSED") }),
  z.object({ action: z.literal("DISMISS_FOREVER") }),
  z.object({
    action: z.literal("REMIND_LATER"),
    remindAt: z.string().datetime(),
  }),
  z.object({ action: z.literal("GENERATED"), projectId: z.string().uuid() }),
  z.object({ action: z.literal("SCHEDULED") }),
  z.object({ action: z.literal("MUTE_CATEGORY") }),
]);

async function getOwnedOpportunity(id: string) {
  const context = await requireOpportunityContext();
  if (!context) return null;
  const opportunity = await new OpportunityStore(context.database).findById(
    context.brand.id,
    id,
  );
  return opportunity ? { ...context, opportunity } : null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isOpportunityEngineV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const context = await getOwnedOpportunity((await params).id);
  if (!context)
    return NextResponse.json(
      { error: "Opportunity not found." },
      { status: 404 },
    );
  const visible = await new OpportunityStore(context.database).findVisibleById(
    context.brand.id,
    context.opportunity.id,
  );
  if (!visible)
    return NextResponse.json(
      { error: "Opportunity not found." },
      { status: 404 },
    );
  return NextResponse.json({ opportunity: visible });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isOpportunityEngineV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const parsed = actionSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid opportunity action.", issues: parsed.error.issues },
      { status: 400 },
    );
  const context = await getOwnedOpportunity((await params).id);
  if (!context)
    return NextResponse.json(
      { error: "Opportunity not found." },
      { status: 404 },
    );
  await requireOpportunityContext(context.brand.id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const action = parsed.data;
  const current = context.opportunity.status;
  if (action.action === "VIEWED" && !["NEW", "VIEWED"].includes(current))
    return NextResponse.json(
      { error: "This opportunity can no longer be viewed." },
      { status: 409 },
    );
  if (
    ["DISMISSED", "DISMISS_FOREVER", "REMIND_LATER"].includes(action.action) &&
    !["NEW", "VIEWED"].includes(current)
  )
    return NextResponse.json(
      { error: "This opportunity can no longer be dismissed or snoozed." },
      { status: 409 },
    );
  if (action.action === "GENERATED" && !["NEW", "VIEWED"].includes(current))
    return NextResponse.json(
      { error: "This opportunity cannot be generated again." },
      { status: 409 },
    );
  if (action.action === "GENERATED") {
    const { data: project, error } = await context.database
      .from("creative_projects")
      .select("id")
      .eq("id", action.projectId)
      .eq("brand_id", context.brand.id)
      .maybeSingle();
    if (error) throw error;
    if (!project)
      return NextResponse.json(
        { error: "Creative project not found." },
        { status: 404 },
      );
  }
  if (action.action === "SCHEDULED" && current !== "GENERATED")
    return NextResponse.json(
      { error: "Only generated opportunities can be scheduled." },
      { status: 409 },
    );

  const database = context.database;
  let status = current;
  const eventType = `OPPORTUNITY_${action.action}`;
  if (action.action === "VIEWED") status = "VIEWED";
  if (action.action === "DISMISSED" || action.action === "DISMISS_FOREVER")
    status = "DISMISSED";
  if (action.action === "GENERATED") status = "GENERATED";
  if (action.action === "SCHEDULED") status = "SCHEDULED";
  if (action.action === "REMIND_LATER") {
    const remindAt = new Date(action.remindAt);
    if (remindAt.getTime() <= Date.now())
      return NextResponse.json(
        { error: "Reminder must be in the future." },
        { status: 400 },
      );
    const { error } = await database
      .from("opportunities")
      .update({ snoozed_until: remindAt.toISOString(), status: "NEW" })
      .eq("id", context.opportunity.id)
      .eq("brand_id", context.brand.id);
    if (error) throw error;
    const { error: suppressionError } = await database
      .from("opportunity_suppressions")
      .upsert(
        {
          brand_id: context.brand.id,
          fingerprint: context.opportunity.fingerprint,
          suppressed_until: remindAt.toISOString(),
        },
        { onConflict: "brand_id,fingerprint" },
      );
    if (suppressionError) throw suppressionError;
    status = "NEW";
  } else if (action.action === "MUTE_CATEGORY") {
    const { error: preferenceError } = await database
      .from("opportunity_category_preferences")
      .upsert(
        {
          brand_id: context.brand.id,
          category: context.opportunity.category,
          muted: true,
        },
        { onConflict: "brand_id,category" },
      );
    if (preferenceError) throw preferenceError;
    const { error } = await database
      .from("opportunities")
      .update({ status: "DISMISSED" })
      .eq("brand_id", context.brand.id)
      .eq("category", context.opportunity.category)
      .in("status", ["NEW", "VIEWED"]);
    if (error) throw error;
    status = "DISMISSED";
  } else {
    if (action.action === "DISMISS_FOREVER") {
      const { error: suppressionError } = await database
        .from("opportunity_suppressions")
        .upsert(
          {
            brand_id: context.brand.id,
            fingerprint: context.opportunity.fingerprint,
            suppressed_until: null,
          },
          { onConflict: "brand_id,fingerprint" },
        );
      if (suppressionError) throw suppressionError;
    }
    const { error } = await database
      .from("opportunities")
      .update({
        status,
        ...(action.action === "GENERATED"
          ? { generated_project_id: action.projectId }
          : {}),
      })
      .eq("id", context.opportunity.id)
      .eq("brand_id", context.brand.id);
    if (error) throw error;
  }
  const { error: eventError } = await database.from("usage_events").insert({
    workspace_id: context.workspaceId,
    user_id: context.user.id,
    event_type: eventType,
    quantity: 1,
    metadata: {
      brand_id: context.brand.id,
      opportunity_id: context.opportunity.id,
      category: context.opportunity.category,
    },
  });
  if (eventError) throw eventError;
  return NextResponse.json({ id: context.opportunity.id, status });
}
