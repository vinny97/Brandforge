import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import { revertImageEditVersion } from "@/lib/ai-media/image-edit-service";

const revertSchema = z.object({
  workspaceId: z.string().uuid().optional(),
  rootAssetId: z.string().uuid(),
  versionId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const parsed = revertSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid revert request.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const membership = parsed.data.workspaceId
      ? await requireWorkspaceAccess(user.id, parsed.data.workspaceId)
      : await getCurrentWorkspace(user.id);
    if (!membership) {
      return NextResponse.json(
        { error: "Workspace not found." },
        { status: 404 },
      );
    }

    const version = await revertImageEditVersion({
      workspaceId: membership.workspace_id,
      rootAssetId: parsed.data.rootAssetId,
      versionId: parsed.data.versionId,
    });

    return NextResponse.json({ version });
  } catch (error) {
    if (error instanceof AiMediaProviderError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Revert failed." },
      { status: 500 },
    );
  }
}
