import { requireInternalAdmin } from "@/lib/brandforge/page-context";
import { getBrevoAccountSummary } from "@/lib/outreach/brevo-client";
import { getGooglePlacesApiKey } from "@/lib/outreach/google-places";
import {
  OutreachDashboard,
  type OutreachLeadRow,
} from "@/components/internal/outreach-dashboard";

export const dynamic = "force-dynamic";

export default async function InternalOutreachPage() {
  const { database } = await requireInternalAdmin();

  const [leadsResult, brevoSummary] = await Promise.all([
    database
      .from("outreach_leads")
      .select(
        "id,business_name,category,address,city,website_url,google_rating,google_review_count,contact_email,discovered_emails,mx_verified,website_summary,website_services,email_subject,email_body_text,status,brevo_contact_synced,brevo_message_id,sent_at,error_message,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100),
    getBrevoAccountSummary(),
  ]);

  const leads = (leadsResult.data ?? []) as OutreachLeadRow[];

  return (
    <OutreachDashboard
      leads={leads}
      config={{
        hasPlacesKey: Boolean(getGooglePlacesApiKey()),
        hasGeminiKey: Boolean(
          process.env.GEMINI_API_KEY?.trim() ||
            process.env.GOOGLE_API_KEY?.trim(),
        ),
        brevoConnected: brevoSummary.connected,
        brevoEmail: brevoSummary.email,
        brevoError: brevoSummary.error,
        defaultSenderEmail:
          process.env.BREVO_SENDER_EMAIL?.trim() || "hello@brand-forge.online",
      }}
    />
  );
}
