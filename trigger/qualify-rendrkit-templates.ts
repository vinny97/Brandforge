import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";

import { SupabaseRendrKitTemplateCache } from "@/lib/templates/rendrkit-cache";
import { qualifyRendrKitTemplate } from "@/lib/templates/rendrkit-qualification";

/** Slot-model gate only. It does not approve templates or make them routable. */
export const qualifyRendrKitTemplatesTask = schemaTask({
  id: "qualify-rendrkit-templates",
  schema: z.object({}),
  run: async () => {
    const cache = new SupabaseRendrKitTemplateCache();
    const templates = await cache.get();
    const results = await Promise.all(
      templates.map(async (template) => {
        const qualification = qualifyRendrKitTemplate(template);
        await cache.putQualification({
          providerTemplateId: template.providerTemplateId ?? template.id,
          qualification,
        });
        return { id: template.providerTemplateId ?? template.id, ...qualification };
      }),
    );
    const counts = Object.fromEntries(
      Object.entries(
        results.reduce<Record<string, number>>((total, result) => {
          total[result.status] = (total[result.status] ?? 0) + 1;
          return total;
        }, {}),
      ),
    );
    logger.info("RendrKit static qualification completed", { counts, results });
    return { counts, results };
  },
});
