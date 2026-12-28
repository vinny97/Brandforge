import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { searchNearbyBusinesses } from "@/lib/outreach/google-places";
import { fetchBusinessWebsiteFree } from "@/lib/outreach/website-fetcher";
import { generatePersonalizedOutreachEmail } from "@/lib/outreach/gemini-writer";
import {
  sendBrevoTransactionalEmail,
  syncContactToBrevo,
} from "@/lib/outreach/brevo-client";

const DEFAULT_DAILY_LIMIT = 10;
const HARD_MAX_DAILY_LIMIT = 15;

/**
 * Towns within ~50 km of Milton Keynes for daily rotating local SMB discovery.
 */
const MK_50KM_LOCATIONS = [
  "Milton Keynes",
  "Stony Stratford",
  "Bedford",
  "Northampton",
  "Newport Pagnell",
  "Woburn",
  "Olney",
  "Towcester",
  "Buckingham",
  "Leighton Buzzard",
  "Bletchley",
  "Ampthill",
  "Aylesbury",
  "Dunstable",
];

/**
 * Broad local UK small-business categories rotated daily.
 */
const SMB_CATEGORIES = [
  "independent restaurant",
  "independent coffee shop",
  "artisan bakery",
  "barber shop",
  "hair salon",
  "reformer pilates studio",
  "independent florist",
  "dog grooming salon",
  "beauty and aesthetics salon",
  "gastropub",
  "cocktail bar",
  "car detailing studio",
  "boutique gym",
  "cosmetic dental clinic",
];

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

export type DailyOutreachRunSummary = {
  dailyLimit: number;
  alreadySentToday: number;
  remainingAllowance: number;
  redraftedExisting: number;
  discoveredNew: number;
  draftedNew: number;
  sentNow: number;
  failedNow: number;
  skippedDuplicates: number;
  dryRun: boolean;
  sentRecipients: Array<{ businessName: string; email: string; messageId?: string }>;
  notes: string[];
};

/**
 * Runs BrandForge's daily automated local SMB outreach pipeline:
 * 1. Enforces the daily send cap (default 10/day UTC).
 * 2. Re-drafts any previously FAILED leads that have a valid contact email.
 * 3. If fewer than `remainingAllowance` DRAFT_READY leads are queued, discovers
 *    fresh businesses within ~50 km of Milton Keynes across rotating categories.
 * 4. Sends up to `remainingAllowance` emails via Brevo with strict deduplication.
 */
export async function runDailyOutreachBatch(options?: {
  dailyLimit?: number;
  dryRun?: boolean;
}): Promise<DailyOutreachRunSummary> {
  const dailyLimit = Math.min(
    HARD_MAX_DAILY_LIMIT,
    Math.max(1, options?.dailyLimit ?? DEFAULT_DAILY_LIMIT),
  );
  const dryRun = Boolean(options?.dryRun);
  const admin = createSupabaseAdminClient();
  const notes: string[] = [];

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const { count: alreadySentCount } = await admin
    .from("outreach_leads")
    .select("id", { count: "exact", head: true })
    .eq("status", "SENT")
    .gte("sent_at", startOfToday.toISOString());

  const alreadySentToday = alreadySentCount ?? 0;
  const remainingAllowance = Math.max(0, dailyLimit - alreadySentToday);

  const summary: DailyOutreachRunSummary = {
    dailyLimit,
    alreadySentToday,
    remainingAllowance,
    redraftedExisting: 0,
    discoveredNew: 0,
    draftedNew: 0,
    sentNow: 0,
    failedNow: 0,
    skippedDuplicates: 0,
    dryRun,
    sentRecipients: [],
    notes,
  };

  if (remainingAllowance === 0) {
    notes.push(`Daily cap of ${dailyLimit} emails already reached today.`);
    return summary;
  }

  const defaultSenderName =
    process.env.BREVO_SENDER_NAME?.trim() || "Vinny from BrandForge";
  const defaultSenderEmail =
    process.env.BREVO_SENDER_EMAIL?.trim() || "hello@brand-forge.online";

  // Step 1: Re-draft previously FAILED leads that already have a real contact email.
  const { data: failedWithEmail } = await admin
    .from("outreach_leads")
    .select(
      "id,business_name,category,city,website_url,google_rating,google_review_count,contact_email,outreach_campaigns(sender_name,offer_angle)",
    )
    .eq("status", "FAILED")
    .not("contact_email", "is", null)
    .order("created_at", { ascending: true })
    .limit(remainingAllowance);

  for (const lead of failedWithEmail ?? []) {
    if (!lead.contact_email || !lead.website_url) continue;
    const campaign = Array.isArray(lead.outreach_campaigns)
      ? lead.outreach_campaigns[0]
      : lead.outreach_campaigns;
    try {
      const site = await fetchBusinessWebsiteFree(lead.website_url);
      const draft = await generatePersonalizedOutreachEmail({
        businessName: lead.business_name,
        category: lead.category,
        city: lead.city,
        websiteUrl: lead.website_url,
        rating: lead.google_rating ? Number(lead.google_rating) : null,
        reviewCount: lead.google_review_count ?? null,
        websiteText: site.combinedText,
        senderName: campaign?.sender_name || defaultSenderName,
        offerAngle: campaign?.offer_angle ?? null,
      });
      await admin
        .from("outreach_leads")
        .update({
          website_summary: draft.websiteSummary,
          website_services: draft.services,
          email_subject: draft.subject,
          email_body_text: draft.bodyText,
          email_body_html: draft.bodyHtml,
          status: "DRAFT_READY",
          error_message: null,
        })
        .eq("id", lead.id);
      summary.redraftedExisting += 1;
    } catch (err) {
      notes.push(
        `Re-draft failed for ${lead.business_name}: ${err instanceof Error ? err.message : "unknown"}`,
      );
    }
  }

  // Step 2: Check how many DRAFT_READY leads with emails we currently have.
  const { count: readyCountRaw } = await admin
    .from("outreach_leads")
    .select("id", { count: "exact", head: true })
    .eq("status", "DRAFT_READY")
    .not("contact_email", "is", null);

  let readyCount = readyCountRaw ?? 0;

  // Step 3: Auto-discover fresh MK-50km businesses if we need more to hit the daily cap.
  if (readyCount < remainingAllowance) {
    const dayIndex = Math.floor(Date.now() / 86_400_000);
    // Find an existing admin user_id for campaign attribution if needed
    const { data: latestCampaign } = await admin
      .from("outreach_campaigns")
      .select("created_by_user_id")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Try up to 3 rotating (category, town) pairs until we have enough ready drafts.
    for (let attempt = 0; attempt < 3 && readyCount < remainingAllowance; attempt++) {
      const category =
        SMB_CATEGORIES[(dayIndex * 3 + attempt) % SMB_CATEGORIES.length]!;
      const locationQuery =
        MK_50KM_LOCATIONS[(dayIndex + attempt * 5) % MK_50KM_LOCATIONS.length]!;

      try {
        const places = await searchNearbyBusinesses({
          businessCategory: category,
          locationQuery,
          minRating: 4.0,
          maxResults: 12,
        });
        summary.discoveredNew += places.length;
        if (!places.length) continue;

        const { data: campaign } = await admin
          .from("outreach_campaigns")
          .insert({
            name: `Auto: ${category} — ${locationQuery}`,
            location_query: locationQuery,
            business_category: category,
            radius_meters: 50_000,
            min_rating: 4.0,
            sender_name: defaultSenderName,
            sender_email: defaultSenderEmail,
            reply_to_email: defaultSenderEmail,
            created_by_user_id: latestCampaign?.created_by_user_id ?? null,
          })
          .select("id")
          .single();

        if (!campaign?.id) continue;

        for (const place of places) {
          if (readyCount >= remainingAllowance) break;

          const { data: existing } = await admin
            .from("outreach_leads")
            .select("id")
            .or(
              `google_place_id.eq.${place.googlePlaceId},normalized_domain.eq.${place.normalizedDomain}`,
            )
            .limit(1)
            .maybeSingle();
          if (existing) {
            summary.skippedDuplicates += 1;
            continue;
          }

          const site = await fetchBusinessWebsiteFree(place.websiteUrl);
          if (!site.primaryEmail) {
            await admin.from("outreach_leads").insert({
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
              contact_email: null,
              discovered_emails: site.emails,
              mx_verified: false,
              status: "NO_EMAIL",
              raw_place: place.raw,
            });
            continue;
          }

          try {
            const draft = await generatePersonalizedOutreachEmail({
              businessName: place.businessName,
              category: place.category,
              city: place.city,
              websiteUrl: place.websiteUrl,
              rating: place.rating,
              reviewCount: place.reviewCount,
              websiteText: site.combinedText,
              senderName: defaultSenderName,
            });
            await admin.from("outreach_leads").insert({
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
              website_summary: draft.websiteSummary,
              website_services: draft.services,
              email_subject: draft.subject,
              email_body_text: draft.bodyText,
              email_body_html: draft.bodyHtml,
              status: "DRAFT_READY",
              raw_place: place.raw,
            });
            summary.draftedNew += 1;
            readyCount += 1;
          } catch (err) {
            notes.push(
              `Draft failed for ${place.businessName}: ${err instanceof Error ? err.message : "unknown"}`,
            );
          }
        }
      } catch (err) {
        notes.push(
          `Discovery failed for ${category} in ${locationQuery}: ${err instanceof Error ? err.message : "unknown"}`,
        );
      }
    }
  }

  // Step 4: Send up to `remainingAllowance` DRAFT_READY leads via Brevo.
  const { data: readyLeads } = await admin
    .from("outreach_leads")
    .select(
      "*, outreach_campaigns(sender_name,sender_email,reply_to_email,brevo_list_id)",
    )
    .eq("status", "DRAFT_READY")
    .not("contact_email", "is", null)
    .not("email_subject", "is", null)
    .not("email_body_text", "is", null)
    .order("created_at", { ascending: true })
    .limit(remainingAllowance);

  for (const lead of readyLeads ?? []) {
    if (!lead.contact_email || !lead.email_subject || !lead.email_body_text) {
      continue;
    }

    // Strict cross-campaign dedupe so we never email the same address twice.
    const { data: alreadySent } = await admin
      .from("outreach_leads")
      .select("id")
      .ilike("contact_email", lead.contact_email)
      .eq("status", "SENT")
      .limit(1)
      .maybeSingle();

    if (alreadySent) {
      await admin
        .from("outreach_leads")
        .update({
          status: "SKIPPED",
          error_message: "Skipped: this email address was already contacted.",
        })
        .eq("id", lead.id);
      summary.skippedDuplicates += 1;
      continue;
    }

    if (dryRun) {
      summary.sentRecipients.push({
        businessName: lead.business_name,
        email: lead.contact_email,
      });
      continue;
    }

    const campaign = Array.isArray(lead.outreach_campaigns)
      ? lead.outreach_campaigns[0]
      : lead.outreach_campaigns;
    const senderName = campaign?.sender_name || defaultSenderName;
    const senderEmail = campaign?.sender_email || defaultSenderEmail;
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

      await admin
        .from("outreach_leads")
        .update({
          status: "SENT",
          brevo_contact_synced: syncResult.synced,
          brevo_message_id: sent.messageId,
          sent_at: new Date().toISOString(),
          error_message: null,
        })
        .eq("id", lead.id);

      summary.sentNow += 1;
      summary.sentRecipients.push({
        businessName: lead.business_name,
        email: lead.contact_email,
        messageId: sent.messageId,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to send email via Brevo.";
      await admin
        .from("outreach_leads")
        .update({
          status: "FAILED",
          error_message: message,
        })
        .eq("id", lead.id);
      summary.failedNow += 1;
      notes.push(`Send failed for ${lead.business_name}: ${message}`);
    }
  }

  return summary;
}
