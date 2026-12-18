"use client";

import { useState, useTransition } from "react";
import {
  runOutreachDiscoveryAction,
  sendOutreachLeadAction,
  sendReadyOutreachBatchAction,
  skipOutreachLeadAction,
  updateOutreachLeadAction,
} from "@/app/actions/internal-outreach";

export type OutreachLeadRow = {
  id: string;
  business_name: string;
  category: string | null;
  address: string | null;
  city: string | null;
  website_url: string | null;
  google_rating: number | null;
  google_review_count: number | null;
  contact_email: string | null;
  discovered_emails: string[];
  mx_verified: boolean;
  website_summary: string | null;
  website_services: string[];
  email_subject: string | null;
  email_body_text: string | null;
  status: string;
  brevo_contact_synced: boolean;
  brevo_message_id: string | null;
  sent_at: string | null;
  error_message: string | null;
  created_at: string;
};

type Props = {
  leads: OutreachLeadRow[];
  config: {
    hasPlacesKey: boolean;
    hasGeminiKey: boolean;
    brevoConnected: boolean;
    brevoEmail?: string;
    brevoError?: string;
    defaultSenderEmail: string;
  };
};

const STATUS_BADGE: Record<string, string> = {
  DRAFT_READY: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  SENT: "bg-sky-500/20 text-sky-300 border-sky-500/30",
  NO_EMAIL: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  FAILED: "bg-red-500/20 text-red-300 border-red-500/30",
  SKIPPED: "bg-white/10 text-white/50 border-white/15",
};

export function OutreachDashboard({ leads, config }: Props) {
  const [pending, startTransition] = useTransition();
  const [banner, setBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [filter, setFilter] = useState<string>("ALL");

  const filteredLeads =
    filter === "ALL"
      ? leads
      : leads.filter((lead) => lead.status === filter);

  const readyCount = leads.filter((l) => l.status === "DRAFT_READY").length;
  const sentCount = leads.filter((l) => l.status === "SENT").length;
  const noEmailCount = leads.filter((l) => l.status === "NO_EMAIL").length;

  function handleDiscover(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setBanner(null);
    startTransition(async () => {
      const result = await runOutreachDiscoveryAction(formData);
      setBanner({ ok: result.ok, message: result.message });
    });
  }

  function handleBatchSend() {
    setBanner(null);
    startTransition(async () => {
      const result = await sendReadyOutreachBatchAction(10);
      setBanner({ ok: result.ok, message: result.message });
    });
  }

  return (
    <div className="space-y-8">
      {/* Header & Integration Status */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#ff7c5b]">
            Internal Outreach
          </p>
          <h1 className="mt-2 text-3xl font-semibold">
            Local Business Outreach (Google Places + Gemini + Brevo)
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-white/60">
            Finds top-rated nearby businesses via Google Places, fetches their
            website for free (no Firecrawl), uses Gemini to summarise what they
            do and draft a personalised email, and lets you review before
            sending via Brevo from{" "}
            <span className="font-mono text-white/90">
              {config.defaultSenderEmail}
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs font-semibold">
          <span
            className={`rounded-full border px-3 py-1 ${
              config.hasPlacesKey
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/15 text-amber-300"
            }`}
          >
            Google Places: {config.hasPlacesKey ? "Ready" : "Missing key"}
          </span>
          <span
            className={`rounded-full border px-3 py-1 ${
              config.hasGeminiKey
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/15 text-amber-300"
            }`}
          >
            Gemini: {config.hasGeminiKey ? "Ready" : "Missing key"}
          </span>
          <span
            className={`rounded-full border px-3 py-1 ${
              config.brevoConnected
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                : "border-amber-500/30 bg-amber-500/15 text-amber-300"
            }`}
            title={config.brevoError}
          >
            Brevo:{" "}
            {config.brevoConnected
              ? `Connected (${config.brevoEmail ?? "OK"})`
              : config.brevoError || "Not connected"}
          </span>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
            banner.ok
              ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-200"
              : "border-red-500/30 bg-red-500/15 text-red-200"
          }`}
        >
          {banner.message}
        </div>
      )}

      {/* Discovery Form */}
      <form
        onSubmit={handleDiscover}
        className="rounded-2xl border border-white/10 bg-white/5 p-6"
      >
        <h2 className="text-lg font-semibold">
          1. Find Nearby Businesses &amp; Draft Emails
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-medium text-white/70">
            Business category
            <input
              name="businessCategory"
              required
              placeholder="e.g. hair salons, cafes, dentists"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Location (UK town / city / postcode)
            <input
              name="locationQuery"
              required
              placeholder="e.g. Manchester, UK"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Min Google rating
            <input
              name="minRating"
              type="number"
              step="0.1"
              min="0"
              max="5"
              defaultValue="4.2"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Max businesses per run
            <input
              name="maxResults"
              type="number"
              min="1"
              max="15"
              defaultValue="8"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Sender name
            <input
              name="senderName"
              defaultValue="Vinny from BrandForge"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Sender email (Brevo verified)
            <input
              name="senderEmail"
              type="email"
              defaultValue={config.defaultSenderEmail}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Brevo List ID (optional)
            <input
              name="brevoListId"
              type="number"
              placeholder="e.g. 3"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35"
            />
          </label>
          <label className="block text-xs font-medium text-white/70">
            Custom offer angle (optional)
            <input
              name="offerAngle"
              placeholder="2 free social posts from their site"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/35"
            />
          </label>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-white/50">
            Emails are saved as drafts for your review — nothing sends
            automatically until you click Send.
          </p>
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-[#ff5c35] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#ff724f] disabled:opacity-50"
          >
            {pending
              ? "Searching, fetching websites & drafting…"
              : "Find businesses & draft emails"}
          </button>
        </div>
      </form>

      {/* Queue Summary & Batch Send */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          {[
            ["ALL", `All (${leads.length})`],
            ["DRAFT_READY", `Ready to review (${readyCount})`],
            ["NO_EMAIL", `Missing email (${noEmailCount})`],
            ["SENT", `Sent (${sentCount})`],
            ["FAILED", "Failed"],
            ["SKIPPED", "Skipped"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3.5 py-1.5 transition ${
                filter === key
                  ? "bg-white text-[#151716]"
                  : "bg-white/10 text-white/70 hover:bg-white/15"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {readyCount > 0 && (
          <button
            type="button"
            disabled={pending || !config.brevoConnected}
            onClick={handleBatchSend}
            className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-40"
          >
            {pending
              ? "Sending via Brevo…"
              : `Sync & Send next ${Math.min(10, readyCount)} ready drafts via Brevo`}
          </button>
        )}
      </div>

      {/* Lead Cards */}
      <div className="space-y-4">
        {filteredLeads.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-sm text-white/50">
            No leads in this view yet. Run a search above to discover local
            businesses and draft personalised emails.
          </div>
        ) : (
          filteredLeads.map((lead) => (
            <LeadReviewCard
              key={lead.id}
              lead={lead}
              brevoConnected={config.brevoConnected}
              onFeedback={(ok, message) => setBanner({ ok, message })}
            />
          ))
        )}
      </div>
    </div>
  );
}

function LeadReviewCard({
  lead,
  brevoConnected,
  onFeedback,
}: {
  lead: OutreachLeadRow;
  brevoConnected: boolean;
  onFeedback: (ok: boolean, message: string) => void;
}) {
  const [pending, startTransition] = useTransition();
  const isSent = lead.status === "SENT";

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const res = await updateOutreachLeadAction(formData);
      onFeedback(res.ok, res.message);
    });
  }

  function handleSend() {
    startTransition(async () => {
      const res = await sendOutreachLeadAction(lead.id);
      onFeedback(res.ok, res.message);
    });
  }

  function handleSkip() {
    startTransition(async () => {
      const res = await skipOutreachLeadAction(lead.id);
      onFeedback(res.ok, res.message);
    });
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold">{lead.business_name}</h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                STATUS_BADGE[lead.status] ??
                "border-white/15 bg-white/10 text-white/70"
              }`}
            >
              {lead.status}
            </span>
            {lead.google_rating ? (
              <span className="text-xs text-amber-300">
                ★ {lead.google_rating} ({lead.google_review_count ?? 0})
              </span>
            ) : null}
            {lead.mx_verified && (
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                MX verified
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-white/55">
            {lead.category}
            {lead.city ? ` · ${lead.city}` : ""}
            {lead.website_url ? (
              <>
                {" · "}
                <a
                  href={lead.website_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#ffb39f] underline"
                >
                  {lead.website_url}
                </a>
              </>
            ) : null}
          </p>
        </div>

        {lead.sent_at && (
          <span className="text-xs text-sky-300">
            Sent {new Date(lead.sent_at).toLocaleString("en-GB")}
          </span>
        )}
      </div>

      {lead.website_summary && (
        <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3 text-xs text-white/75">
          <p className="font-semibold text-white/90">
            Gemini website summary:
          </p>
          <p className="mt-1 leading-5">{lead.website_summary}</p>
          {lead.website_services?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {lead.website_services.map((service) => (
                <span
                  key={service}
                  className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] text-white/75"
                >
                  {service}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {lead.error_message && (
        <p className="mt-2 text-xs text-red-300">Error: {lead.error_message}</p>
      )}

      <form onSubmit={handleSave} className="mt-4 space-y-3">
        <input type="hidden" name="leadId" value={lead.id} />
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-white/65">
            Contact email
            <input
              name="contactEmail"
              type="email"
              disabled={isSent}
              defaultValue={lead.contact_email ?? ""}
              placeholder="Paste email if not found on site…"
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white placeholder:text-white/30 disabled:opacity-60"
            />
          </label>
          <label className="block text-xs text-white/65">
            Subject line
            <input
              name="emailSubject"
              disabled={isSent}
              defaultValue={lead.email_subject ?? ""}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm text-white disabled:opacity-60"
            />
          </label>
        </div>

        <label className="block text-xs text-white/65">
          Personalised email body
          <textarea
            name="emailBodyText"
            rows={5}
            disabled={isSent}
            defaultValue={lead.email_body_text ?? ""}
            className="mt-1 w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm leading-6 text-white disabled:opacity-60"
          />
        </label>

        {!isSent && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={pending}
              className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50"
            >
              Save edits
            </button>
            <button
              type="button"
              disabled={
                pending ||
                !brevoConnected ||
                !lead.contact_email ||
                !lead.email_subject ||
                !lead.email_body_text
              }
              onClick={handleSend}
              className="rounded-xl bg-[#ff5c35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#ff724f] disabled:opacity-40"
            >
              {pending ? "Sending…" : "Sync & Send via Brevo"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={handleSkip}
              className="ml-auto rounded-xl px-3 py-2 text-xs font-semibold text-white/50 hover:text-white/80"
            >
              Skip
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
