import Link from "next/link";
import { notFound } from "next/navigation";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { TIKTOK_SLIDESHOW_TEMPLATES } from "@/lib/creatives/tiktok-slideshow/templates";
import { Card } from "@/components/ui/card";
import { StudioTemplateEditor } from "@/components/studio/studio-template-editor";

export default async function StudioTemplateEditorPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const { templateId } = await params;
  const matchedTemplate = TIKTOK_SLIDESHOW_TEMPLATES.find(
    (item) => item.id === templateId,
  );
  if (!matchedTemplate) {
    notFound();
  }

  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) {
    return (
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[#18181B]">
          Set up your brand first
        </h1>
        <p className="mt-2 text-sm text-[#52525B]">
          Add your business profile so Studio can tailor this format to your
          brand.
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
          Complete your brand profile so Studio can personalize this format.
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

  return (
    <StudioTemplateEditor
      workspaceId={membership.workspace_id}
      brandName={brand.name}
      templateId={matchedTemplate.id}
    />
  );
}
