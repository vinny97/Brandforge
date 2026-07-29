import { NextResponse } from "next/server";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isQuickCreateInlineMediaEnabled } from "@/lib/config/features";
import { isQuickCreateCapabilityAvailable } from "@/lib/quick-create/rollout";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const formData = await request.formData();
    const workspaceId = String(formData.get("workspaceId") ?? "");
    const file = formData.get("file");
    if (!(file instanceof File))
      return NextResponse.json(
        { error: "Choose an image to upload." },
        { status: 400 },
      );
    const membership = await getCurrentWorkspace(user.id);
    if (!membership || membership.workspace_id !== workspaceId)
      return NextResponse.json(
        { error: "This workspace is no longer available." },
        { status: 403 },
      );
    if (
      !(await isQuickCreateCapabilityAvailable(
        workspaceId,
        isQuickCreateInlineMediaEnabled(),
      ))
    )
      return NextResponse.json(
        { error: "Quick Create media is not enabled." },
        { status: 403 },
      );
    const database = createSupabaseAdminClient();
    const { data: brand, error: brandError } = await database
      .from("brands")
      .select("id")
      .eq("workspace_id", workspaceId)
      .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (brandError) throw brandError;
    if (!brand)
      return NextResponse.json(
        { error: "Finish setting up your brand before uploading media." },
        { status: 400 },
      );
    const uploaded = await uploadBrandAssetForUser({
      userId: user.id,
      brandId: brand.id,
      file,
    });
    const url = await database.storage
      .from(uploaded.bucket)
      .createSignedUrl(uploaded.path, 900);
    if (!url.data?.signedUrl)
      throw new Error("The uploaded image could not be previewed.");
    return NextResponse.json({
      asset: {
        id: uploaded.id,
        label: file.name.replace(/\.[^.]+$/, "") || "Uploaded image",
        url: url.data.signedUrl,
        source: "CUSTOMER_UPLOAD",
        width: uploaded.width,
        height: uploaded.height,
        isPreferred: false,
      },
    });
  } catch (error) {
    const safeMessages = [
      "Choose an image",
      "Upload a PNG",
      "The image dimensions",
      "This image is too large",
      "Finish setting up your brand",
      "This workspace is no longer available",
      "The uploaded image could not be previewed",
    ];
    const message =
      error instanceof Error &&
      safeMessages.some((prefix) => error.message.startsWith(prefix))
        ? error.message
        : "BrandForge could not upload that image. Try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
