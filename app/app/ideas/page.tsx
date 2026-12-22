import {
  dismissContentIdea,
  generateContentIdeas,
} from "@/app/actions/brandforge-production";
import { IdeaSubmitButton } from "@/components/ideas/idea-submit-button";
import {
  ArrowRight,
  ArrowsClockwise,
  Broadcast,
  Compass,
  Storefront,
  TrendUp,
  X,
} from "@/components/ideas/ideas-icons";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";
import { ModuleIntroModal } from "@/components/ui/module-intro-modal";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { loadAdaptiveIdeasContext } from "@/lib/ideas/ideas-service";

function formatLabel(value: string | null | undefined) {
  if (!value) return "Post";
  const clean = value.toLowerCase().replaceAll("_", " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function archetypeLabel(value: string | null | undefined) {
  if (!value || value === "non_hospitality") return "Brand profile";
  const clean = value.replaceAll("_", " ");
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export default async function IdeasPage() {
  const context = await getBrandForgePageContext();
  const [{ data: ideas, error }, adaptive] = await Promise.all([
    context.database
      .from("content_ideas")
      .select("*")
      .eq("workspace_id", context.workspaceId)
      .eq("brand_id", context.brand.id)
      .eq("status", "SUGGESTED")
      .order("freshness_score", { ascending: false }),
    loadAdaptiveIdeasContext({
      database: context.database,
      workspaceId: context.workspaceId,
      brandId: context.brand.id,
    }).catch(() => null),
  ]);
  if (error) throw error;

  const activeSignalsCount =
    (adaptive?.sportsTriggers.length ?? 0) +
    (adaptive?.weatherTriggers.length ?? 0) +
    (adaptive?.seasonalTriggers.length ?? 0);

  const signalSummary = [
    adaptive?.sportsTriggers.length ? "Sports fixtures" : null,
    adaptive?.weatherTriggers.length ? "Local weather" : null,
    adaptive?.seasonalTriggers.length ? "Seasonal calendar" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto max-w-6xl pb-16 text-[#18181B]">
      {/* Editorial Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-900/[0.08] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[12px] font-medium text-[#71717A]">
            Adaptive content strategy
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#18181B] sm:text-[28px]">
            Content ideas
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#52525B]">
            Timely post concepts tailored to {context.brand.name}, grounded in
            your verified offerings, local conditions, and past performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ModuleIntroModal
            moduleKey="content-ideas"
            eyebrow="Adaptive content strategy"
            title="Welcome to Content ideas"
            description={`BrandForge studies ${context.brand.name}'s verified offerings, local signals, and past performance to surface ready-to-create post concepts.`}
            steps={[
              {
                title: "Review tailored ideas",
                detail:
                  "Each idea is grounded in your real products, services, and timely hooks.",
              },
              {
                title: "Refresh anytime",
                detail:
                  "Click Refresh ideas whenever you want a fresh batch of angles.",
              },
              {
                title: "Create in one click",
                detail:
                  "Open any idea directly in Quick Create to generate copy and visuals.",
              },
            ]}
            highlight={{
              title: "Grounded in your real business",
              detail:
                "Ideas only reference verified offerings from your brand profile — never invented promos or prices.",
              tone: "tip",
            }}
          />
          <form action={generateContentIdeas}>
            <IdeaSubmitButton
              pendingLabel={ideas?.length ? "Refreshing…" : "Generating…"}
              className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-[#18181B] px-3.5 text-[13px] font-medium text-white shadow-[0_1px_2px_rgba(24,24,27,0.12)] transition-colors hover:bg-[#27272A]"
            >
              <ArrowsClockwise size={15} />
              {ideas?.length ? "Refresh ideas" : "Generate ideas"}
            </IdeaSubmitButton>
          </form>
        </div>
      </header>

      {/* Business Dissection & Context Strip */}
      {adaptive && (
        <section
          aria-label="Business context and learning"
          className="mt-6 grid divide-y divide-zinc-900/[0.08] overflow-hidden rounded-2xl border border-zinc-900/[0.09] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          <div className="px-5 py-4">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717A]">
              <Storefront size={16} className="text-[#71717A]" />
              <span>Business lens</span>
            </div>
            <p className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-[#18181B]">
              {archetypeLabel(adaptive.venueArchetype)}
              {adaptive.countryCode ? ` · ${adaptive.countryCode}` : ""}
            </p>
            <p className="mt-0.5 text-[12.5px] tabular-nums text-[#71717A]">
              {adaptive.verifiedMenuItems.length} verified{" "}
              {adaptive.verifiedMenuItems.length === 1 ? "offering" : "offerings"}
            </p>
          </div>

          <div className="px-5 py-4">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717A]">
              <Broadcast size={16} className="text-[#71717A]" />
              <span>Live signals</span>
            </div>
            <p className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-[#18181B] tabular-nums">
              {activeSignalsCount > 0
                ? `${activeSignalsCount} active ${activeSignalsCount === 1 ? "trigger" : "triggers"}`
                : "Evergreen & menu"}
            </p>
            <p className="mt-0.5 truncate text-[12.5px] text-[#71717A]">
              {signalSummary || "No external fixtures or weather alerts"}
            </p>
          </div>

          <div className="px-5 py-4">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[#71717A]">
              <TrendUp size={16} className="text-[#71717A]" />
              <span>Learning loop</span>
            </div>
            <p className="mt-1.5 text-[15px] font-semibold tracking-[-0.01em] text-[#18181B] tabular-nums">
              {adaptive.learningStats.acceptedCount} used ·{" "}
              {adaptive.learningStats.dismissedCount} dismissed
            </p>
            <p className="mt-0.5 truncate text-[12.5px] text-[#71717A]">
              {adaptive.preferredFormats.length
                ? `Favouring ${adaptive.preferredFormats.map((f) => formatLabel(f)).join(", ")}`
                : "Refines automatically as you act"}
            </p>
          </div>
        </section>
      )}

      {/* Ideas Grid or Empty State */}
      {ideas?.length ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {ideas.map((idea) => (
            <article
              key={idea.id}
              className="group flex flex-col justify-between rounded-2xl border border-zinc-900/[0.09] bg-white p-6 transition-colors hover:border-zinc-900/[0.16]"
            >
              <div>
                <div className="flex items-center justify-between gap-3 text-[12px] text-[#71717A]">
                  <span className="font-medium text-[#52525B]">
                    {formatLabel(idea.suggested_format)}
                    {idea.objective ? ` · ${formatLabel(idea.objective)}` : ""}
                  </span>
                  {typeof idea.freshness_score === "number" && (
                    <span className="tabular-nums text-[#71717A]">
                      {Math.round(Number(idea.freshness_score))}% fit
                    </span>
                  )}
                </div>

                <h2 className="mt-3 text-[17px] font-semibold leading-snug tracking-[-0.015em] text-[#18181B]">
                  {idea.title}
                </h2>

                {idea.hook && (
                  <p className="mt-3 border-l-2 border-[#EA5837]/60 pl-3 text-[13.5px] font-medium leading-relaxed text-[#27272A]">
                    {idea.hook}
                  </p>
                )}

                {idea.description && (
                  <p className="mt-3 text-[13.5px] leading-relaxed text-[#52525B]">
                    {idea.description}
                  </p>
                )}

                {idea.source_reason && (
                  <div className="mt-4 rounded-lg border border-zinc-900/[0.06] bg-[#FAF9F7] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#52525B]">
                    <span className="font-medium text-[#18181B]">Why now: </span>
                    {idea.source_reason}
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-zinc-900/[0.06] pt-4">
                <QuickCreateTrigger
                  context={{
                    workspaceId: context.workspaceId,
                    source: "IDEAS",
                    ideaId: idea.id,
                    initialPrompt:
                      `${idea.title}\n${idea.hook || idea.description || ""}`.slice(
                        0,
                        500,
                      ),
                  }}
                  fallbackHref={`/app/create?ideaId=${idea.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-[#EA5837] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#D44828]"
                >
                  Use this idea
                  <ArrowRight size={14} />
                </QuickCreateTrigger>

                <form action={dismissContentIdea}>
                  <input type="hidden" name="ideaId" value={idea.id} />
                  <IdeaSubmitButton
                    pendingLabel="Dismissing…"
                    className="inline-flex h-8 items-center gap-1 rounded-[9px] border border-zinc-900/[0.1] bg-white px-2.5 text-[12px] font-medium text-[#71717A] transition-colors hover:border-zinc-900/[0.18] hover:text-[#18181B]"
                  >
                    <X size={13} />
                    Dismiss
                  </IdeaSubmitButton>
                </form>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="mt-6 rounded-2xl border border-zinc-900/[0.09] bg-white px-6 py-14 text-center">
          <div className="mx-auto grid size-10 place-items-center rounded-[10px] border border-zinc-900/[0.08] bg-[#FAF9F7] text-[#52525B]">
            <Compass size={19} />
          </div>
          <h2 className="mt-4 text-[18px] font-semibold tracking-[-0.015em] text-[#18181B]">
            Ready to generate your next set of ideas
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#52525B]">
            BrandForge will combine {context.brand.name}&apos;s offerings with
            local weather, calendar moments, and relevant fixtures.
          </p>
          <form action={generateContentIdeas} className="mt-6">
            <IdeaSubmitButton
              pendingLabel="Generating…"
              className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-[#EA5837] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#D44828]"
            >
              Generate ideas
              <ArrowRight size={15} />
            </IdeaSubmitButton>
          </form>
        </section>
      )}
    </div>
  );
}
