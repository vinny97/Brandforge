import { NextResponse } from "next/server";
import { z } from "zod";
import { isWebsiteIntelligenceV1Enabled } from "@/lib/config/features";
import { requireWebsiteIntelligenceContext } from "@/lib/website-intelligence/api-context";
import { WebsiteApprovalService } from "@/lib/website-intelligence/approvals/approval-service";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { refreshOpportunityBrandSafely } from "@/lib/opportunities/engine";

const reviewSchema = z.object({
  kind: z.enum(["knowledge", "product", "asset"]),
  status: z.enum(["APPROVED", "REJECTED"]),
  edits: z.record(z.string(), z.unknown()).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isWebsiteIntelligenceV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const context = await requireWebsiteIntelligenceContext(["OWNER", "ADMIN"]);
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  const parsed = reviewSchema.safeParse(await request.json());
  if (!parsed.success)
    return NextResponse.json(
      { error: "Invalid review action." },
      { status: 400 },
    );
  const { id } = await params;
  const result = await new WebsiteApprovalService(context.database).review({
    id,
    ...parsed.data,
    brandId: context.brand.id,
    workspaceId: context.workspaceId,
    userId: context.user.id,
  });
  if (parsed.data.status === "APPROVED" && isOpportunityEngineV1Enabled())
    await refreshOpportunityBrandSafely(
      context.database,
      context.brand.id,
      "WEBSITE_APPROVAL",
    );
  return NextResponse.json(result);
}
