"use server";

import { revalidatePath } from "next/cache";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";
import { searchNearbyBusinesses } from "@/lib/outreach/google-places";
import {
  fetchBusinessWebsiteFree,
  verifyEmailDomainMx,
} from "@/lib/outreach/website-fetcher";
import { generatePersonalizedOutreachEmail } from "@/lib/outreach/gemini-writer";
import {
  sendBrevoTransactionalEmail,
  syncContactToBrevo,
} from "@/lib/outreach/brevo-client";

export type OutreachActionResult = {
  ok: boolean;
  message: string;
  stats?: {
    discovered?: number;
    drafted?: number;
    noEmail?: number;
    skippedDuplicates?: number;
    sent?: number;
    failed?: number;
  };
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plainTextToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.6;color:#222222;">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`,
    )
    .join("");
}

export async function runOutreachDiscoveryAction(
  formData: FormData,
): Promise<OutreachActionResult> {
  const { user, database } = await requireInternalAdmin();

  const businessCategory = String(
    formData.get("businessCategory") ?? "",
  ).trim();
  const locationQuery = String(formData.get("locationQuery") ?? "").trim();
  const minRating = Number(formData.get("minRating") ?? 4.0) || 4.0;
  const maxResults = Math.min(
    15,
    Math.max(1, Number(formData.get("maxResults") ?? 8) || 8),
  );
  const senderName =
    String(formData.get("senderName") ?? "").trim() || "Vinny from BrandForge";
  const senderEmail =
    String(formData.get("senderEmail") ?? "").trim() ||
    "hello@brand-forge.online";
  const replyToEmail =
    String(formData.get("replyToEmail") ?? "").trim() || senderEmail;
  const rawListId = String(formData.get("brevoListId") ?? "").trim();
  const brevoListId = rawListId ? Number(rawListId) : null;
  const offerAngle = String(formData.get("offerAngle") ?? "").trim() || null;

  if (!businessCategory || !locationQuery) {
    return {
      ok: false,
      message: "Enter both a business category and a location.",
    };
  }

  try {
    const places = await searchNearbyBusinesses({
      businessCategory,
      locationQuery,
      minRating,
      maxResults,
    });

    const { data: campaign, error: campaignError } = await database
      .from("outreach_campaigns")
      .insert({
        name: `${businessCategory} — ${locationQuery}`,
        location_query: locationQuery,
        business_category: businessCategory,
        min_rating: minRating,
        sender_name: senderName,
        sender_email: senderEmail,
        reply_to_email: replyToEmail,
        brevo_list_id:
          brevoListId && Number.isInteger(brevoListId) ? brevoListId : null,
        offer_angle: offerAngle,
        created_by_user_id: user.id,
      })
      .select("id")
      .single();
    if (campaignError || !campaign) {
      throw new Error(
        campaignError?.message || "Could not create outreach campaign.",
      );
    }

    let drafted = 0;
    let noEmail = 0;
    let skippedDuplicates = 0;

    for (const place of places) {
      // Dedupe by google_place_id or normalized_domain so we never double-contact.
      const { data: existing } = await database
        .from("outreach_leads")
        .select("id")
        .or(
          `google_place_id.eq.${place.googlePlaceId},normalized_domain.eq.${place.normalizedDomain}`,
        )
        .limit(1)
        .maybeSingle();

      if (existing) {
        skippedDuplicates += 1;
        continue;
      }

      const site = await fetchBusinessWebsiteFree(place.websiteUrl);
      let websiteSummary: string | null = null;
      let websiteServices: string[] = [];
      let emailSubject: string | null = null;
      let emailBodyText: string | null = null;
      let emailBodyHtml: string | null = null;
      let draftError: string | null = null;

      try {
        const draft = await generatePersonalizedOutreachEmail({
          businessName: place.businessName,
          category: place.category,
          city: place.city,
          websiteUrl: place.websiteUrl,
          rating: place.rating,
          reviewCount: place.reviewCount,
          websiteText: site.combinedText,
          senderName,
          offerAngle,
        });
        websiteSummary = draft.websiteSummary;
        websiteServices = draft.services;
        emailSubject = draft.subject;
        emailBodyText = draft.bodyText;
        emailBodyHtml = draft.bodyHtml;
      } catch (err) {
        draftError =
          err instanceof Error ? err.message : "Gemini draft failed.";
      }

      const hasValidEmail = Boolean(site.primaryEmail);
      const status = draftError
        ? "FAILED"
        : hasValidEmail
          ? "DRAFT_READY"
          : "NO_EMAIL";
      if (status === "DRAFT_READY") drafted += 1;
      else if (status === "NO_EMAIL") noEmail += 1;

      await database.from("outreach_leads").insert({
        campaign_id: campaign.id,
        google_place_id: place.googlePlaceId,
        business_name: place.businessName,
        category: place.category,
        address: place.address,
        city: place.city,
        website_url: place.websiteUrl,
        normalized_domain: place.normalizedDomain,
        phone: place.phone,
        google_rating: place.rating,
        google_review_count: place.reviewCount,
        contact_email: site.primaryEmail,
        discovered_emails: site.emails,
        mx_verified: site.mxVerified,
        website_summary: websiteSummary,
        website_services: websiteServices,
        email_subject: emailSubject,
        email_body_text: emailBodyText,
        email_body_html: emailBodyHtml,
        status,
        error_message: draftError,
        raw_place: place.raw,
      });
    }

    revalidatePath("/internal/outreach");
    return {
      ok: true,
      message: `Found ${places.length} businesses: ${drafted} ready to review, ${noEmail} missing email, ${skippedDuplicates} already in database.`,
      stats: {
        discovered: places.length,
        drafted,
        noEmail,
        skippedDuplicates,
      },
    };
  } catch (error) {
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Outreach discovery failed unexpectedly.",
    };
  }
}

export async function updateOutreachLeadAction(
  formData: FormData,
): Promise<OutreachActionResult> {
  const { database } = await requireInternalAdmin();
  const leadId = String(formData.get("leadId") ?? "").trim();
  const contactEmail = String(formData.get("contactEmail") ?? "")
    .trim()
    .toLowerCase();
  const emailSubject = String(formData.get("emailSubject") ?? "").trim();
  const emailBodyText = String(formData.get("emailBodyText") ?? "").trim();

  if (!leadId) return { ok: false, message: "Missing lead ID." };

  const mxVerified = contactEmail
    ? await verifyEmailDomainMx(contactEmail)
    : false;
  const nextStatus =
    contactEmail && emailSubject && emailBodyText ? "DRAFT_READY" : "NO_EMAIL";

  const { error } = await database
    .from("outreach_leads")
    .update({
      contact_email: contactEmail || null,
      mx_verified: mxVerified,
      email_subject: emailSubject || null,
      email_body_text: emailBodyText || null,
      email_body_html: emailBodyText ? plainTextToHtml(emailBodyText) : null,
      status: nextStatus,
      error_message: null,
    })
    .eq("id", leadId)
    .neq("status", "SENT");

  if (error) return { ok: false, message: error.message };
  revalidatePath("/internal/outreach");
  return { ok: true, message: "Draft saved." };
}

export async function skipOutreachLeadAction(
  leadId: string,
): Promise<OutreachActionResult> {
  const { database } = await requireInternalAdmin();
  const { error } = await database
    .from("outreach_leads")
    .update({ status: "SKIPPED" })
    .eq("id", leadId)
    .neq("status", "SENT");
  if (error) return { ok: false, message: error.message };
  revalidatePath("/internal/outreach");
  return { ok: true, message: "Lead marked as skipped." };
}

export async function sendOutreachLeadAction(
  leadId: string,
): Promise<OutreachActionResult> {
  const { database } = await requireInternalAdmin();
  const { data: lead, error } = await database
    .from("outreach_leads")
    .select(
      "*, outreach_campaigns(sender_name,sender_email,reply_to_email,brevo_list_id)",
    )
    .eq("id", leadId)
    .single();

  if (error || !lead) {
    return { ok: false, message: "Outreach lead not found." };
  }
  if (lead.status === "SENT") {
    return { ok: false, message: "Email was already sent to this lead." };
  }
  if (!lead.contact_email || !lead.email_subject || !lead.email_body_text) {
    return {
      ok: false,
      message: "Lead must have a contact email, subject, and body before sending.",
    };
  }

  // Prevent double-emailing the same email address across campaigns.
  const { data: alreadySent } = await database
    .from("outreach_leads")
    .select("id")
    .ilike("contact_email", lead.contact_email)
    .eq("status", "SENT")
    .limit(1)
    .maybeSingle();

  if (alreadySent) {
    await database
      .from("outreach_leads")
      .update({
        status: "SKIPPED",
        error_message: "Skipped: this email address was already contacted.",
      })
      .eq("id", lead.id);
    revalidatePath("/internal/outreach");
    return {
      ok: false,
      message: `Skipped — ${lead.contact_email} was already emailed previously.`,
    };
  }

  const campaign = Array.isArray(lead.outreach_campaigns)
    ? lead.outreach_campaigns[0]
    : lead.outreach_campaigns;
  const senderName =
    campaign?.sender_name ||
    process.env.BREVO_SENDER_NAME?.trim() ||
    "Vinny from BrandForge";
  const senderEmail =
    campaign?.sender_email ||
    process.env.BREVO_SENDER_EMAIL?.trim() ||
    "hello@brand-forge.online";
  const replyToEmail = campaign?.reply_to_email || senderEmail;
  const brevoListId = campaign?.brevo_list_id ?? null;

  try {
    const syncResult = await syncContactToBrevo({
      email: lead.contact_email,
      businessName: lead.business_name,
      websiteUrl: lead.website_url,
      city: lead.city,
      category: lead.category,
      rating: lead.google_rating ? Number(lead.google_rating) : null,
      listId: brevoListId,
    });

    const sent = await sendBrevoTransactionalEmail({
      toEmail: lead.contact_email,
      toName: lead.business_name,
      senderEmail,
      senderName,
      replyToEmail,
      subject: lead.email_subject,
      textContent: lead.email_body_text,
      htmlContent:
        lead.email_body_html || plainTextToHtml(lead.email_body_text),
      tags: ["brandforge-outreach", lead.city || "uk"],
    });

    await database
      .from("outreach_leads")
      .update({
        status: "SENT",
        brevo_contact_synced: syncResult.synced,
        brevo_message_id: sent.messageId,
        sent_at: new Date().toISOString(),
        error_message: null,
      })
      .eq("id", lead.id);

    revalidatePath("/internal/outreach");
    return {
      ok: true,
      message: `Sent to ${lead.contact_email} via Brevo (message ID: ${sent.messageId}).`,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to send email via Brevo.";
    await database
      .from("outreach_leads")
      .update({
        status: "FAILED",
        error_message: message,
      })
      .eq("id", lead.id);
    revalidatePath("/internal/outreach");
    return { ok: false, message };
  }
}

export async function sendReadyOutreachBatchAction(
  limit = 10,
): Promise<OutreachActionResult> {
  const { database } = await requireInternalAdmin();
  const cappedLimit = Math.min(25, Math.max(1, limit));

  const { data: leads, error } = await database
    .from("outreach_leads")
    .select("id")
    .eq("status", "DRAFT_READY")
    .not("contact_email", "is", null)
    .order("created_at", { ascending: true })
    .limit(cappedLimit);

  if (error) return { ok: false, message: error.message };
  if (!leads?.length) {
    return { ok: false, message: "No ready drafts to send." };
  }

  let sent = 0;
  let failed = 0;
  for (const lead of leads) {
    const res = await sendOutreachLeadAction(lead.id);
    if (res.ok) sent += 1;
    else failed += 1;
  }

  revalidatePath("/internal/outreach");
  return {
    ok: sent > 0,
    message: `Batch finished: ${sent} sent via Brevo, ${failed} failed/skipped.`,
    stats: { sent, failed },
  };
}
