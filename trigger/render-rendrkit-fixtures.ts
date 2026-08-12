import { logger, schemaTask } from "@trigger.dev/sdk";
import { z } from "zod";

const endpoint = "https://api.rendrkit.dev/api/v1/generate";

const fixtures = [
  {
    templateId: "testimonial",
    slots: {
      heading: "\u201cOur skin has never looked better.\u201d",
      subheading: "Luna Beauty Studio client review",
      accent_color: "#C68B5C",
    },
  },
  {
    templateId: "before-after",
    slots: {
      heading: "Six weeks of healthier hair",
      subheading: "A real client transformation at Luna Beauty Studio",
      accent_color: "#C68B5C",
    },
    photoQuery: "healthy hair salon before after",
  },
  {
    templateId: "tip-list",
    slots: {
      heading: "3 ways to make your skincare routine work harder",
      tip1: "Keep your routine consistent",
      tip2: "Use SPF every morning",
      tip3: "Book professional guidance when you need it",
      accent_color: "#C68B5C",
    },
  },
] as const;

export const renderRendrKitFixturesTask = schemaTask({
  id: "render-rendrkit-fixtures",
  schema: z.object({}),
  run: async () => {
    const apiKey = process.env.RNDRKIT_API_KEY?.trim();
    if (!apiKey) throw new Error("RNDRKIT_API_KEY is not configured in Trigger.");
    const outputs = [] as Array<{ templateId: string; url?: string; id?: string; error?: string }>;
    for (const fixture of fixtures) {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ...fixture, size: "1080x1350" }),
      });
      const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
      if (!response.ok) {
        outputs.push({ templateId: fixture.templateId, error: `HTTP ${response.status}: ${JSON.stringify(body)}` });
        continue;
      }
      outputs.push({
        templateId: fixture.templateId,
        id: typeof body?.id === "string" ? body.id : undefined,
        url: typeof body?.url === "string" ? body.url : undefined,
      });
    }
    logger.info("RendrKit visual fixtures rendered", { outputs });
    return { outputs };
  },
});
