import Link from "next/link";
import { requireUser } from "@/lib/auth/require-user";
import { isInternalTestAdmin } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isConversionOnboardingV1Enabled } from "@/lib/config/features";
import { redirect } from "next/navigation";
import { Card } from "@/components/ui/card";

/**
 * Admin inspection for conversion onboarding stages (not customer-facing).
 */
export default async function InternalConversionOnboardingPage() {
  const user = await requireUser();
  if (!(await isInternalTestAdmin(user.id))) redirect("/app");
  const admin = createSupabaseAdminClient();
  const flagOn = isConversionOnboardingV1Enabled();

  const [
    { data: sessions },
    { data: batches },
    { data: planned },
    { data: events },
  ] = await Promise.all([
    admin
      .from("anonymous_onboarding_sessions")
      .select(
        "id,normalized_domain,quick_scan_status,claimed_at,detected_business_name,created_at,expires_at",
      )
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("onboarding_preview_batches")
      .select("id,brand_id,workspace_id,status,period_label,created_at")
      .order("created_at", { ascending: false })
      .limit(15),
    admin
      .from("onboarding_planned_concepts")
      .select("id,brand_id,status,is_premium_render,score,created_at")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("onboarding_analytics_events")
      .select("event_name,brand_id,created_at,metadata")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  return (
    <div className="mx-auto max-w-5xl p-6 text-white">
      <Link href="/internal" className="text-sm text-white/60">
        ← Internal
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-[-.04em]">
        Conversion onboarding
      </h1>
      <p className="mt-2 text-sm text-white/55">
        Flag{" "}
        <code className="text-[#ffb39f]">
          FEATURE_CONVERSION_ONBOARDING_V1
        </code>{" "}
        is {flagOn ? "ON" : "OFF"}. Customer UI never shows Firecrawl/Apify
        internals.
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Card className="border-white/10 bg-white/5 p-4">
          <p className="text-xs uppercase tracking-wider text-white/40">
            Anonymous sessions
          </p>
          <p className="mt-2 text-3xl font-semibold">
            {sessions?.length ?? 0}
          </p>
        </Card>
        <Card className="border-white/10 bg-white/5 p-4">
          <p className="text-xs uppercase tracking-wider text-white/40">
            Preview batches
          </p>
          <p className="mt-2 text-3xl font-semibold">{batches?.length ?? 0}</p>
        </Card>
        <Card className="border-white/10 bg-white/5 p-4">
          <p className="text-xs uppercase tracking-wider text-white/40">
            Planned concepts (sample)
          </p>
          <p className="mt-2 text-3xl font-semibold">{planned?.length ?? 0}</p>
        </Card>
      </div>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Recent anonymous scans</h2>
        <div className="mt-3 grid gap-2">
          {(sessions ?? []).map((session) => (
            <div
              key={session.id}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-semibold">
                  {session.normalized_domain}
                </span>
                <span className="text-white/50">{session.quick_scan_status}</span>
              </div>
              <p className="mt-1 text-xs text-white/45">
                {session.detected_business_name ?? "—"} · claimed{" "}
                {session.claimed_at
                  ? new Date(session.claimed_at).toLocaleString("en-GB")
                  : "no"}{" "}
                · {new Date(session.created_at).toLocaleString("en-GB")}
              </p>
            </div>
          ))}
          {!sessions?.length && (
            <p className="text-sm text-white/40">No anonymous sessions yet.</p>
          )}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Preview batches</h2>
        <div className="mt-3 grid gap-2">
          {(batches ?? []).map((batch) => (
            <div
              key={batch.id}
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <span className="font-mono text-xs text-white/70">
                  {batch.id.slice(0, 8)}…
                </span>
                <span>{batch.status}</span>
              </div>
              <p className="mt-1 text-xs text-white/45">
                brand {batch.brand_id.slice(0, 8)}… · {batch.period_label}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Analytics events</h2>
        <div className="mt-3 grid gap-1">
          {(events ?? []).map((event, index) => (
            <div
              key={`${event.event_name}-${index}-${event.created_at}`}
              className="flex flex-wrap justify-between gap-2 rounded-lg border border-white/5 px-3 py-2 text-xs text-white/60"
            >
              <span className="font-semibold text-white/80">
                {event.event_name}
              </span>
              <span>
                {event.created_at
                  ? new Date(event.created_at).toLocaleString("en-GB")
                  : ""}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
