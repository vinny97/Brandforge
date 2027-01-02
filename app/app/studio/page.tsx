import Link from "next/link";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { ModuleIntroModal } from "@/components/ui/module-intro-modal";
import { VisualStudioGallery } from "@/components/studio/visual-studio-gallery";
import { listStudioTemplatesForWorkspace } from "@/lib/studio/template-repository";

export default async function VisualStudioPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) {
    return (
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[#18181B]">
          Set up your brand first
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Add your business profile so Studio can tailor every viral format to
          your brand.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-[10px] bg-[#EA5837] px-5 text-xs font-semibold text-white hover:bg-[#D44828]"
        >
          Start brand setup
        </Link>
      </Card>
    );
  }

  const database = createSupabaseAdminClient();
  const { data: brands } = await database
    .from("brands")
    .select("id,name,onboarding_status")
    .eq("workspace_id", membership.workspace_id)
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
    .order("updated_at", { ascending: false });

  const brand = brands?.[0];
  if (!brand) {
    return (
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[#18181B]">
          Finish adding your brand
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Complete your brand profile so Studio can generate posts using your
          real business details and visuals.
        </p>
        <Link
          href="/app/brands"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-[10px] bg-[#EA5837] px-5 text-xs font-semibold text-white hover:bg-[#D44828]"
        >
          Open brands
        </Link>
      </Card>
    );
  }

  const templates = await listStudioTemplatesForWorkspace(
    membership.workspace_id,
  );

  return (
    <div className="mx-auto max-w-6xl text-[#18181B]">
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-900/[0.08] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[12px] font-medium text-[#71717A]">
            Visual studio
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#18181B] sm:text-[28px]">
            Pick a format you like
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#52525B]">
            No marketing jargon needed. Browse trending TikTok video hooks,
            slideshows, static ads, and AI creator clips — click any format to
            customize and generate for {brand.name}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ModuleIntroModal
            moduleKey="visual-studio"
            eyebrow="Visual studio"
            title="Welcome to Studio"
            description={`Browse proven viral formats — Text-over-Video B-roll, WhatsApp chats, iPhone Notes, Static Ads, and AI Creators — then customize any of them for ${brand.name} in seconds.`}
            steps={[
              {
                title: "Browse by look",
                detail:
                  "Scroll real visual previews across Video + Text clips, Slideshows, Static Ads, and AI Creators.",
              },
              {
                title: "Open editor",
                detail:
                  "Toggle business mention, length, style, and on-screen text with a live preview on the right.",
              },
              {
                title: "Generate & schedule",
                detail:
                  "BrandForge creates crisp TikTok & Instagram-ready posts in one click.",
              },
            ]}
            highlight={{
              title: "Built for business owners, not marketers",
              detail:
                "You never have to figure out hooks, layouts, or slide pacing — just pick what looks good to you.",
              tone: "tip",
            }}
            ctaLabel="Explore formats"
          />
        </div>
      </header>

      <Link
        href="/app/ai-studio?tab=ugc"
        className="inline-flex rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white"
      >
        Plan a UGC video →
      </Link>
      <Link href="/app/studio/director" className="inline-flex rounded-full bg-orange-600 px-5 py-2 text-sm font-medium text-white">Open Creative Director →</Link>
      <VisualStudioGallery
        workspaceId={membership.workspace_id}
        brandName={brand.name}
        templates={templates}
      />
    </div>
  );
}
