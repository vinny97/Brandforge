import { NextResponse } from "next/server";
import { z } from "zod";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { requireOpportunityContext } from "@/lib/opportunities/api-context";
import { OpportunityStore } from "@/lib/opportunities/store";
import {
  opportunityCategories,
  opportunityPriorities,
} from "@/lib/opportunities/types";

const querySchema = z.object({
  brandId: z.string().uuid().optional(),
  category: z.enum(opportunityCategories).optional(),
  priority: z.enum(opportunityPriorities).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(request: Request) {
  if (!isOpportunityEngineV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const url = new URL(request.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid opportunity filters.", issues: parsed.error.issues },
      { status: 400 },
    );
  const context = await requireOpportunityContext(parsed.data.brandId);
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  const opportunities = await new OpportunityStore(context.database).listActive(
    {
      brandId: context.brand.id,
      category: parsed.data.category,
      priority: parsed.data.priority,
      limit: parsed.data.limit,
    },
  );
  return NextResponse.json({ opportunities });
}
