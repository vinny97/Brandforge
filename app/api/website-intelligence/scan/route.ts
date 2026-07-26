import { NextResponse } from "next/server";
import { z } from "zod";
import { isWebsiteIntelligenceV1Enabled } from "@/lib/config/features";
import { requireWebsiteIntelligenceContext } from "@/lib/website-intelligence/api-context";
import { WebsiteIntelligenceService } from "@/lib/website-intelligence/website-service";

const scanSchema = z.object({ url: z.string().url().max(2_048) });

export async function POST(request: Request) {
  if (!isWebsiteIntelligenceV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const context = await requireWebsiteIntelligenceContext(["OWNER", "ADMIN"]);
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  const parsed = scanSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { error: "Enter a valid public website URL." },
      { status: 400 },
    );
  const scan = await new WebsiteIntelligenceService(context.database).startScan(
    {
      workspaceId: context.workspaceId,
      brandId: context.brand.id,
      userId: context.user.id,
      url: parsed.data.url,
    },
  );
  return NextResponse.json(scan, { status: 202 });
}
