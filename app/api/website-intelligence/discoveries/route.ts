import { NextResponse } from "next/server";
import { isWebsiteIntelligenceV1Enabled } from "@/lib/config/features";
import { requireWebsiteIntelligenceContext } from "@/lib/website-intelligence/api-context";
import { WebsiteIntelligenceService } from "@/lib/website-intelligence/website-service";

export async function GET() {
  if (!isWebsiteIntelligenceV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const context = await requireWebsiteIntelligenceContext([
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  return NextResponse.json(
    await new WebsiteIntelligenceService(context.database).getDiscoveries(
      context.brand.id,
    ),
  );
}
