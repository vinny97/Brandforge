import { logger, task } from "@trigger.dev/sdk";

import { completeStructuredJson } from "../lib/ai/structured-completion";
import { generatedCreativeBriefSchema } from "../lib/domain/schemas";

/**
 * Production connectivity check for the OpenRouter creative-brief chain.
 * It performs one text-only structured completion and does not read or write
 * BrandForge data, enqueue generation jobs, or create images.
 */
export const openrouterCreativeBriefSmokeTest = task({
  id: "openrouter-creative-brief-smoke-test",
  retry: { maxAttempts: 1 },
  run: async () => {
    const completed = await completeStructuredJson({
      schema: generatedCreativeBriefSchema,
      schemaName: "creative_brief",
      fallbackPolicy: "openrouter_only",
      system:
        "You are a concise social-media creative strategist. Return only the requested structured creative brief.",
      user: {
        brand: {
          name: "BrandForge smoke test",
          industry: "software",
          voice: "clear, practical, and confident",
        },
        objective: "Demonstrate that the text-only creative-brief provider chain is healthy.",
        audience: "Small business owners",
        offer: "A simple social-media planning workspace",
        constraints: [
          "Use fictional content only.",
          "Do not request or generate an image.",
          "Do not include personal data.",
        ],
      },
    });

    const result = {
      status: "passed" as const,
      provider: completed.providerUsed,
      model: completed.model,
      attemptedProviders: completed.providerAttempted,
      priorFailures: completed.priorFailures,
      headline: completed.data.headline,
    };
    logger.info("OpenRouter creative brief smoke test passed", result);
    return result;
  },
});
