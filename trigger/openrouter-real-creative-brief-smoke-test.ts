import { logger, task } from "@trigger.dev/sdk";
import { createClient } from "@supabase/supabase-js";

import { OpenAICreativeIntelligenceProvider } from "../lib/ai/providers";
import type { Brand } from "../lib/domain/types";

function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for this smoke test.",
    );
  }
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Runs the real provider path against a recent failed creative-planning input.
 * It neither changes the job nor stores/logs the customer's brand or post copy.
 */
export const openrouterRealCreativeBriefSmokeTest = task({
  id: "openrouter-real-creative-brief-smoke-test",
  retry: { maxAttempts: 1 },
  run: async () => {
    const database = createAdminClient();
    const { data: job, error: jobError } = await database
      .from("generation_jobs")
      .select("project_id")
      .eq("job_type", "CREATIVE_PLANNING")
      .eq("status", "FAILED")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (jobError) throw jobError;
    if (!job?.project_id) {
      throw new Error("No failed creative-planning job is available for the real-input smoke test.");
    }

    const { data: project, error: projectError } = await database
      .from("creative_projects")
      .select(
        "brand_id, objective, offer, title, audience_override, additional_instructions",
      )
      .eq("id", job.project_id)
      .single();
    if (projectError) throw projectError;

    const { data: brand, error: brandError } = await database
      .from("brands")
      .select("*")
      .eq("id", project.brand_id)
      .single();
    if (brandError) throw brandError;

    const brief = await new OpenAICreativeIntelligenceProvider().generateCreativeBrief({
      brand: brand as Brand,
      objective: project.objective,
      offer: project.offer ?? project.title,
      audience: project.audience_override ?? undefined,
      additionalInstructions: project.additional_instructions ?? undefined,
    });

    const result = {
      status: "passed" as const,
      source: "latest_failed_creative_planning_job",
      projectId: job.project_id,
      // Return operational metadata only; do not expose customer content in logs.
      headlineLength: brief.headline.length,
      captionLength: brief.caption.length,
      hashtagCount: brief.hashtags.length,
    };
    logger.info("OpenRouter real creative brief smoke test passed", result);
    return result;
  },
});
