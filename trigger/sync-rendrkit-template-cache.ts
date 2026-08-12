import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";

import {
  SupabaseRendrKitTemplateCache,
  syncRendrKitTemplateCache,
} from "@/lib/templates/rendrkit-cache";

export const syncRendrKitTemplateCacheTask = schemaTask({
  id: "sync-rendrkit-template-cache",
  schema: z.object({ dryRun: z.boolean().default(false) }),
  run: async ({ dryRun }) => {
    const apiKey = process.env.RNDRKIT_API_KEY?.trim();
    if (!apiKey) throw new Error("RNDRKIT_API_KEY is not configured in Trigger.");
    const cache = new SupabaseRendrKitTemplateCache();
    if (dryRun) {
      const templates = await syncRendrKitTemplateCache({
        apiKey,
        cache: { get: () => cache.get(), put: async () => undefined },
      });
      logger.info("RendrKit template discovery completed (dry run)", { count: templates.length });
      return { count: templates.length, persisted: false };
    }
    const templates = await syncRendrKitTemplateCache({ apiKey, cache });
    logger.info("RendrKit template cache synchronized as DRAFT", { count: templates.length });
    return { count: templates.length, persisted: true };
  },
});
