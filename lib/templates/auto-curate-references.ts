import "server-only";

import sharp from "sharp";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const CURATED_REFERENCE_INDUSTRIES = [
  "food_drink",
  "cafe_bakery",
  "salon_beauty",
  "fitness_wellness",
  "retail_florist",
  "general",
] as const;

export type CuratedReferenceIndustry =
  (typeof CURATED_REFERENCE_INDUSTRIES)[number];

/**
 * Maps any free-text brand industry string to one of the curated
 * `template_references.industry_hint` buckets.
 */
export function mapBrandIndustryToReferenceHint(
  industry: string | null | undefined,
): CuratedReferenceIndustry {
  const s = String(industry || "").toLowerCase();
  if (
    /coffee|cafe|café|bakery|baker|patisserie|pastry|cake|brunch|tea|doughnut|donut|dessert|gelato|ice cream/.test(
      s,
    )
  ) {
    return "cafe_bakery";
  }
  if (
    /restaurant|bar|pub|tapas|bistro|grill|burger|pizza|sushi|cocktail|dining|steak|kitchen|food|drink|wine|brewery|takeaway|catering|hospitality/.test(
      s,
    )
  ) {
    return "food_drink";
  }
  if (
    /hair|salon|barber|beauty|spa|skin|nail|lash|brow|aesthetic|clinic|cosmetic|massage|grooming/.test(
      s,
    )
  ) {
    return "salon_beauty";
  }
  if (
    /gym|fitness|pilates|yoga|reformer|crossfit|pt|trainer|wellness|studio|boxing|athletic|sport|health/.test(
      s,
    )
  ) {
    return "fitness_wellness";
  }
  if (
    /florist|flower|petal|boutique|retail|shop|gift|homeware|fashion|jewel|apparel|clothing|store|candle|ceramic/.test(
      s,
    )
  ) {
    return "retail_florist";
  }
  return "general";
}

const visionAuditSchema = z.object({
  quality_score: z.number().int().min(10).max(98),
  industry_hint: z.enum(CURATED_REFERENCE_INDUSTRIES).catch("general"),
  layout_type: z
    .enum([
      "HERO_EDITORIAL",
      "SPLIT_PANEL",
      "PRODUCT_SPOTLIGHT",
      "MAGAZINE_FRAME",
      "CALLOUT_BENEFITS",
      "MINIMAL_POSTER",
      "CLUTTERED_SKIP",
    ])
    .catch("HERO_EDITORIAL"),
  uses_product: z.boolean().default(true),
  uses_person: z.boolean().default(false),
  notes: z.string().max(240).default(""),
});

type VisionAuditResult = z.infer<typeof visionAuditSchema>;

async function scoreReferenceImageWithVision(
  imageBytes: Uint8Array,
  apiKey: string,
): Promise<VisionAuditResult | null> {
  const thumb = await sharp(imageBytes)
    .rotate()
    .resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  const dataUri = `data:image/jpeg;base64,${thumb.toString("base64")}`;

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://brand-forge.co.uk",
      "X-Title": "BrandForge Template Reference Auditor",
    },
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: [
            "You are a senior creative director auditing social media ad templates for an AI ad recreation library.",
            "Score each image from 10 to 98 on how well its LAYOUT, COMPOSITION, LIGHTING, and TYPOGRAPHY HIERARCHY will work as a clean reference when recreated for a local small business (restaurant, café, salon, gym, florist, boutique).",
            "Score 85–96 ONLY if: clean agency-grade design, strong hero photo focus, crisp readable typography hierarchy, minimal text clutter, modern Instagram/Meta polish, easy to swap in a customer's real product photo.",
            "Score 50–75 if: average layout, busy text, or dated styling.",
            "Score 10–45 if: meme, screenshot, wall of text, collage clutter, low-res, blurry, ugly watermarks, or corporate B2B SaaS UI mockup unsuitable for local consumer brands.",
            "Return strictly JSON with keys: quality_score (int 10-98), industry_hint (one of: food_drink, cafe_bakery, salon_beauty, fitness_wellness, retail_florist, general), layout_type (one of: HERO_EDITORIAL, SPLIT_PANEL, PRODUCT_SPOTLIGHT, MAGAZINE_FRAME, CALLOUT_BENEFITS, MINIMAL_POSTER, CLUTTERED_SKIP), uses_product (bool), uses_person (bool), notes (short 1-sentence design summary).",
          ].join(" "),
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Audit this ad reference template and return JSON only.",
            },
            { type: "image_url", image_url: { url: dataUri } },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = payload.choices?.[0]?.message?.content;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    const result = visionAuditSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export type AutoCurateSummary = {
  audited: number;
  failed: number;
  shortlisted85Plus: number;
  byIndustry: Record<string, number>;
  topTemplates: Array<{
    id: string;
    quality_score: number;
    industry_hint: string;
    layout_type: string;
    notes: string;
  }>;
};

/**
 * Audits a batch of un-scored `template_references` using OpenRouter Vision
 * and persists quality_score, industry_hint, layout_type, and notes.
 */
export async function autoCurateTemplateReferences(options?: {
  limit?: number;
  rescore?: boolean;
}): Promise<AutoCurateSummary> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is required to audit template references.");
  }

  const limit = Math.max(1, Math.min(options?.limit ?? 40, 60));
  const admin = createSupabaseAdminClient();

  let query = admin
    .from("template_references")
    .select("id,storage_path,quality_score")
    .not("storage_path", "is", null)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (!options?.rescore) {
    query = query.or("quality_score.is.null,quality_score.eq.0");
  }

  const { data: rows, error } = await query;
  if (error) throw error;
  const candidates = rows ?? [];

  let audited = 0;
  let failed = 0;
  let shortlisted85Plus = 0;
  const byIndustry: Record<string, number> = {};
  const scoredList: AutoCurateSummary["topTemplates"] = [];

  const concurrency = 6;
  for (let i = 0; i < candidates.length; i += concurrency) {
    const batch = candidates.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (row) => {
        try {
          if (!row.storage_path) {
            failed += 1;
            return;
          }
          const { data: blob, error: dlError } = await admin.storage
            .from("template-references")
            .download(row.storage_path);
          if (dlError || !blob) {
            failed += 1;
            return;
          }
          const bytes = new Uint8Array(await blob.arrayBuffer());
          const audit = await scoreReferenceImageWithVision(bytes, apiKey);
          if (!audit) {
            failed += 1;
            return;
          }

          const { error: updError } = await admin
            .from("template_references")
            .update({
              quality_score: audit.quality_score,
              industry_hint: audit.industry_hint,
              layout_type: audit.layout_type,
              uses_product: audit.uses_product,
              uses_person: audit.uses_person,
              notes: audit.notes,
              status:
                audit.quality_score >= 85
                  ? "SHORTLISTED"
                  : audit.quality_score >= 60
                    ? "CLASSIFIED"
                    : "REJECTED",
            })
            .eq("id", row.id);

          if (updError) {
            failed += 1;
            return;
          }

          audited += 1;
          byIndustry[audit.industry_hint] =
            (byIndustry[audit.industry_hint] ?? 0) + 1;
          if (audit.quality_score >= 85) {
            shortlisted85Plus += 1;
          }
          scoredList.push({
            id: row.id,
            quality_score: audit.quality_score,
            industry_hint: audit.industry_hint,
            layout_type: audit.layout_type,
            notes: audit.notes,
          });
        } catch {
          failed += 1;
        }
      }),
    );
  }

  scoredList.sort((a, b) => b.quality_score - a.quality_score);

  return {
    audited,
    failed,
    shortlisted85Plus,
    byIndustry,
    topTemplates: scoredList.slice(0, 20),
  };
}
