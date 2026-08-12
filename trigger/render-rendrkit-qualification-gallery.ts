import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isLogicalFourByFive } from "@/lib/templates/rendrkit-qualification";
import type { UnifiedTemplate } from "@/lib/templates/unified-registry";

const endpoint = "https://api.rendrkit.dev/api/v1/generate";
const fixtures = [
  { key: "ecommerce", imageUrl: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=1600&q=85", heading: "The everyday trainer, refined", subheading: "Comfort engineered for miles, not moments.", cta: "Explore the collection" },
  { key: "saas", imageUrl: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1600&q=85", heading: "Know what is growing your business", subheading: "Clear reporting for teams that move quickly.", cta: "See the dashboard" },
  { key: "local-service", imageUrl: "https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=1600&q=85", heading: "Work you can rely on", subheading: "Careful renovation, clear communication.", cta: "View recent projects" },
  { key: "beauty", imageUrl: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1600&q=85", heading: "Skin that feels like you", subheading: "Thoughtful treatments, tailored to you.", cta: "Book your consultation" },
] as const;

function slotsFor(template: UnifiedTemplate, fixture: (typeof fixtures)[number]) {
  const fields = new Set([...template.requiredSlots, ...template.optionalSlots]);
  const value: Record<string, string> = {};
  for (const field of fields) {
    const key = field.toLowerCase();
    if (["heading", "headline", "title"].includes(key)) value[field] = fixture.heading;
    else if (["subheading", "description", "body"].includes(key)) value[field] = fixture.subheading;
    else if (["cta_text", "cta"].includes(key)) value[field] = fixture.cta;
    else if (key === "accent_color") value[field] = "#C68B5C";
    else if (key === "badge_text") value[field] = "FIELD NOTES";
    else if (key === "brand_name") value[field] = "Northstar";
    else if (key === "app_name") value[field] = "Northstar";
    else if (key === "feature_name") value[field] = "Better visibility";
  }
  return value;
}

export const renderRendrKitQualificationGalleryTask = schemaTask({
  id: "render-rendrkit-qualification-gallery",
  schema: z.object({}),
  run: async () => {
    const apiKey = process.env.RNDRKIT_API_KEY?.trim();
    if (!apiKey) throw new Error("RNDRKIT_API_KEY is not configured in Trigger.");
    const { data, error } = await createSupabaseAdminClient()
      .from("template_provider_cache")
      .select("provider_template_id,normalized_template")
      .eq("provider", "RENDRKIT")
      .eq("qualification_status", "QUALIFIED_FOR_QA");
    if (error) throw error;
    const results = [] as Array<Record<string, unknown>>;
    for (const row of data ?? []) {
      const template = row.normalized_template as UnifiedTemplate;
      const renders = [] as Array<Record<string, unknown>>;
      for (const fixture of fixtures) {
        const response = await fetch(endpoint, { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ templateId: row.provider_template_id, slots: slotsFor(template, fixture), imageUrl: fixture.imageUrl, size: "1080x1350" }) });
        const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
        const width = Number(body?.width ?? 0), height = Number(body?.height ?? 0);
        renders.push({ businessType: fixture.key, url: body?.url, id: body?.id, rendered: response.ok, logicalFourByFive: isLogicalFourByFive(width, height), width, height, slots: slotsFor(template, fixture), ...(response.ok ? {} : { error: body }) });
      }
      results.push({ templateId: row.provider_template_id, renders, recommendation: "KEEP_QA" });
    }
    logger.info("RendrKit multi-business visual QA renders completed", { results });
    return { results };
  },
});
