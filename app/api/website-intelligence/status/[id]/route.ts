import { NextResponse } from "next/server";
import { isWebsiteIntelligenceV1Enabled } from "@/lib/config/features";
import { requireWebsiteIntelligenceContext } from "@/lib/website-intelligence/api-context";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isWebsiteIntelligenceV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const context = await requireWebsiteIntelligenceContext([
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  const { id } = await params;
  const { data, error } = await context.database
    .from("website_connections")
    .select(
      "id, url, status, pages_crawled, error_message, last_scanned_at, updated_at",
    )
    .eq("id", id)
    .eq("brand_id", context.brand.id)
    .maybeSingle();
  if (error) throw error;
  if (!data)
    return NextResponse.json({ error: "Scan not found." }, { status: 404 });
  return NextResponse.json(data);
}
