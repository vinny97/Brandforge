import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";

import { SupabaseRendrKitTemplateCache } from "@/lib/templates/rendrkit-cache";

export const reportRendrKitTemplateCacheTask = schemaTask({
  id: "report-rendrkit-template-cache",
  schema: z.object({}),
  run: async () => {
    const templates = await new SupabaseRendrKitTemplateCache().get();
    const report = templates.map((template) => ({
      providerTemplateId: template.providerTemplateId ?? template.id,
      inferredFamily: template.templateFamily,
      creativeContext: template.creativeContext,
      businessTypes: template.businessTypes,
      contentPurposes: template.contentPurposes,
      requiredSlots: template.requiredSlots,
      organicSuitability: template.organicSuitabilityScore ?? 0,
      promotionalSuitability: template.promotionalSuitabilityScore ?? 0,
      paidAdSuitability: template.paidAdSuitabilityScore ?? 0,
      qualityScore: template.qualityScore ?? 0,
      // Classification is evidence, not approval. Every live import remains DRAFT.
      safeToApproveForOrganicUse: false,
      status: template.status,
    }));
    const counts = {
      discovered: report.length,
      organicCandidates: report.filter((row) => row.organicSuitability >= 0.65).length,
      promotionalOnly: report.filter(
        (row) => row.promotionalSuitability >= 0.7 && row.organicSuitability < 0.5,
      ).length,
    };
    logger.info("RendrKit DRAFT classification report", { counts, report });
    return { counts, report };
  },
});
