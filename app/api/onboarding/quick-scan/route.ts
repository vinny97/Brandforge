import { NextResponse } from "next/server";
import { z } from "zod";

import { isConversionOnboardingV1Enabled } from "@/lib/config/features";
import { createAnonymousQuickScan } from "@/lib/onboarding/conversion";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const bodySchema = z.object({
  website: z.string().trim().min(3).max(300),
  clientFingerprint: z.string().trim().max(120).optional(),
});

export async function POST(request: Request) {
  if (!isConversionOnboardingV1Enabled()) {
    return NextResponse.json(
      { error: "Conversion onboarding is not enabled." },
      { status: 404 },
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json(
      { error: "Enter a valid website address." },
      { status: 400 },
    );
  }

  const forwarded = request.headers.get("x-forwarded-for");
  const clientIp =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null;

  try {
    const database = createSupabaseAdminClient();
    // Pre-signup events use a synthetic workspace_id only if schema allows null —
    // recordConversionFunnelEvent skips when workspace is missing.
    const result = await createAnonymousQuickScan(database, {
      website: body.website,
      clientIp,
      clientFingerprint: body.clientFingerprint ?? null,
    });
    if (result.status === "FAILED") {
      return NextResponse.json(
        {
          error: result.errorMessage ?? "We could not scan that website.",
          sessionId: result.sessionId,
          claimToken: result.claimToken,
        },
        { status: 422 },
      );
    }
    return NextResponse.json({
      sessionId: result.sessionId,
      claimToken: result.claimToken,
      normalizedDomain: result.normalizedDomain,
      business: {
        name: result.detectedBusinessName,
        category: result.detectedCategory,
        description: result.detectedDescription,
        logoUrl: result.detectedLogoUrl,
        colours: result.detectedColours ?? [],
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Website scan failed.";
    const status = /too many/i.test(message) ? 429 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
