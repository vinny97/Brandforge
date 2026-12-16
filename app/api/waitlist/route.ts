import { NextResponse } from "next/server";
import { launchConfig } from "@/lib/config/launch";
import { productConfig } from "@/lib/config/product";
import { sendWaitlistConfirmationEmail } from "@/lib/email/resend";
import { waitlistSignupSchema } from "@/lib/marketing/waitlist";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload." },
      { status: 400 },
    );
  }

  const parsed = waitlistSignupSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return NextResponse.json(
      {
        ok: false,
        error: firstIssue?.message ?? "Please check your details and try again.",
      },
      { status: 400 },
    );
  }

  const { email, websiteUrl, businessName, source } = parsed.data;

  try {
    const supabase = createSupabaseAdminClient();

    const { data: existing, error: lookupError } = await supabase
      .from("launch_waitlist")
      .select("id, website_url, business_name")
      .eq("email_normalized", email)
      .maybeSingle();

    if (lookupError) {
      console.error("[waitlist] lookup failed:", lookupError.message);
      return NextResponse.json(
        {
          ok: false,
          error: "We could not save your waitlist spot right now. Please try again.",
        },
        { status: 500 },
      );
    }

    if (existing) {
      const updates: Record<string, string> = {};
      if (websiteUrl && !existing.website_url) {
        updates.website_url = websiteUrl;
      }
      if (businessName && !existing.business_name) {
        updates.business_name = businessName;
      }
      if (Object.keys(updates).length > 0) {
        await supabase
          .from("launch_waitlist")
          .update({
            ...updates,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);
      }

      return NextResponse.json({
        ok: true,
        status: "already_joined",
        alreadyJoined: true,
        message:
          "You're already on the waitlist — we've kept your Founding Member spot.",
      });
    }

    const { error: insertError } = await supabase
      .from("launch_waitlist")
      .insert({
        email,
        website_url: websiteUrl ?? null,
        business_name: businessName ?? null,
        source,
      });

    if (insertError) {
      // Handle race condition where duplicate email was inserted concurrently.
      if (insertError.code === "23505") {
        return NextResponse.json({
          ok: true,
          status: "already_joined",
          alreadyJoined: true,
          message:
            "You're already on the waitlist — we've kept your Founding Member spot.",
        });
      }
      console.error("[waitlist] insert failed:", insertError.message);
      return NextResponse.json(
        {
          ok: false,
          error: "We could not save your waitlist spot right now. Please try again.",
        },
        { status: 500 },
      );
    }

    // Best-effort confirmation email if Resend is configured.
    try {
      await sendWaitlistConfirmationEmail({
        email,
        launchDateLabel: launchConfig.launchDateLabel,
        appUrl: process.env.APP_URL ?? productConfig.appUrl,
      });
    } catch (emailError) {
      console.warn(
        "[waitlist] confirmation email skipped:",
        emailError instanceof Error ? emailError.message : "unknown error",
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: "joined",
        alreadyJoined: false,
        message:
          "Thanks! You're on our updates list — BrandForge is live now with Starter locked at £11.99/mo for early customers.",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(
      "[waitlist] unexpected error:",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      {
        ok: false,
        error: "Something went wrong saving your spot. Please try again shortly.",
      },
      { status: 500 },
    );
  }
}
