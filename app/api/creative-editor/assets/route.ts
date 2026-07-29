import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import {
  isCreativeEditorDirectManipulationEnabled,
  isCreativeEditorEnabled,
} from "@/lib/config/features";
import { uploadBrandAssetForUser } from "@/lib/assets/upload-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const projectIdSchema = z.string().uuid();

export async function POST(request: Request) {
  if (
    !isCreativeEditorEnabled() ||
    !isCreativeEditorDirectManipulationEnabled()
  )
    return NextResponse.json(
      { error: "EDITOR_DIRECT_MANIPULATION_DISABLED" },
      { status: 404 },
    );
  try {
    const user = await requireUser();
    const formData = await request.formData();
    const projectId = projectIdSchema.parse(
      String(formData.get("projectId") ?? ""),
    );
    const file = formData.get("file");
    if (!(file instanceof File))
      return NextResponse.json(
        { error: "Choose an image to upload." },
        { status: 400 },
      );
    const database = createSupabaseAdminClient();
    const { data: project, error: projectError } = await database
      .from("creative_projects")
      .select("id,brand_id")
      .eq("id", projectId)
      .maybeSingle();
    if (projectError) throw projectError;
    if (!project)
      return NextResponse.json(
        { error: "This project is no longer available." },
        { status: 404 },
      );
    const uploaded = await uploadBrandAssetForUser({
      userId: user.id,
      brandId: project.brand_id,
      file,
    });
    const { data: signed, error: signedError } = await database.storage
      .from(uploaded.bucket)
      .createSignedUrl(uploaded.path, 900);
    if (signedError || !signed?.signedUrl)
      throw new Error("The uploaded image could not be previewed.");
    return NextResponse.json({
      asset: {
        id: uploaded.id,
        label: uploaded.fileName.replace(/\.[^.]+$/, "") || "Approved upload",
        url: signed.signedUrl,
        source: "UPLOAD",
        width: uploaded.width,
        height: uploaded.height,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error &&
      /^(Choose an image|Upload a PNG|The image dimensions|This image is too large)/.test(
        error.message,
      )
        ? error.message
        : "BrandForge could not upload that image. Try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
