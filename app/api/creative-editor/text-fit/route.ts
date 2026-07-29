import { NextResponse } from "next/server";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import {
  isCreativeEditorDirectManipulationEnabled,
  isCreativeEditorEnabled,
} from "@/lib/config/features";
import { editableCreativeDocumentSchema } from "@/lib/creative-editor/contracts";
import { requireFontToken } from "@/lib/creative-editor/font-registry";
import { fitMeasuredText } from "@/lib/creative-editor/text-measurement";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const requestSchema = z
  .object({
    projectId: z.string().uuid(),
    creativeVersionId: z.string().uuid(),
    layerId: z.string().min(8).max(180),
    value: z.string().max(2_200),
    fontToken: z.string().min(2).max(64).optional(),
  })
  .strict();

export async function POST(request: Request) {
  if (
    !isCreativeEditorEnabled() ||
    !isCreativeEditorDirectManipulationEnabled()
  )
    return NextResponse.json(
      { error: "EDITOR_DIRECT_MANIPULATION_DISABLED" },
      { status: 404 },
    );
  const parsed = requestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return NextResponse.json(
      { error: "EDIT_OPERATION_NOT_ALLOWED" },
      { status: 400 },
    );
  const user = await requireUser();
  const database = createSupabaseAdminClient();
  const { data: project, error: projectError } = await database
    .from("creative_projects")
    .select("id,workspace_id,brand_id")
    .eq("id", parsed.data.projectId)
    .maybeSingle();
  if (projectError) throw projectError;
  if (!project)
    return NextResponse.json(
      { error: "EDITOR_NOT_AUTHORIZED" },
      { status: 404 },
    );
  await requireWorkspaceAccess(user.id, project.workspace_id);
  const { data: documentRow, error: documentError } = await database
    .from("editable_creative_documents")
    .select("document_json")
    .eq("project_id", project.id)
    .eq("workspace_id", project.workspace_id)
    .eq("brand_id", project.brand_id)
    .eq("saved_creative_version_id", parsed.data.creativeVersionId)
    .eq("status", "SAVED")
    .maybeSingle();
  if (documentError) throw documentError;
  const documentResult = editableCreativeDocumentSchema.safeParse(
    documentRow?.document_json,
  );
  if (!documentResult.success)
    return NextResponse.json(
      { error: "EDITOR_DOCUMENT_MISSING" },
      { status: 404 },
    );
  const layer = documentResult.data.layers.find(
    (candidate) => candidate.id === parsed.data.layerId,
  );
  if (
    !layer ||
    layer.type !== "TEXT" ||
    layer.constraints.permanentlyLocked ||
    layer.locked
  )
    return NextResponse.json(
      { error: "EDIT_OPERATION_NOT_ALLOWED" },
      { status: 422 },
    );
  const fontToken = parsed.data.fontToken ?? layer.text.fontToken;
  if (!layer.constraints.allowedFontTokens?.includes(fontToken))
    return NextResponse.json(
      { error: "EDIT_FONT_NOT_ALLOWED" },
      { status: 422 },
    );
  const font = requireFontToken(fontToken, {
    editor: true,
    weight: layer.text.weight,
  });
  const fit = await fitMeasuredText({
    value: parsed.data.value.trim(),
    font: font.serverFontIdentifier,
    weight: layer.text.weight,
    letterSpacing: layer.text.letterSpacing,
    maximumWidth:
      layer.semanticRole === "CTA"
        ? Math.round(layer.geometry.width * 0.82)
        : layer.geometry.width,
    maximumHeight: layer.geometry.height,
    maximumLines: layer.text.maximumLines,
    minimumFontSize: layer.text.minimumFontSize,
    maximumFontSize: layer.text.fontSize,
    lineHeight: layer.text.lineHeight,
    overflowStrategy:
      layer.text.overflowStrategy === "FIT_WITHIN_LIMITS"
        ? "FIT_WITHIN_LIMITS"
        : "FAIL",
  });
  if (fit.overflow)
    return NextResponse.json(
      {
        error: "EDIT_TEXT_CANNOT_FIT",
        message:
          layer.semanticRole === "HEADLINE"
            ? "This headline is too long for this layout."
            : "This text is too long for this layout.",
      },
      { status: 422 },
    );
  return NextResponse.json({
    fit: {
      lines: fit.lines,
      overflow: fit.overflow,
      fontSize: fit.fontSize,
      width: fit.width,
      height: fit.height,
    },
  });
}
