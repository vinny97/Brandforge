import { findGpuJobForWorkspace } from "@/lib/gpu/service";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { AiMediaProviderError } from "@/lib/ai-media/errors";
import { pollAiMediaVideoGeneration } from "@/lib/ai-media/video-service";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const requestedWorkspaceId =
      request.nextUrl.searchParams.get("workspaceId");
    const membership = requestedWorkspaceId
      ? await requireWorkspaceAccess(user.id, requestedWorkspaceId)
      : await getCurrentWorkspace(user.id);
    if (!membership) {
      return NextResponse.json(
        { error: "Workspace not found." },
        { status: 404 },
      );
    }

    if (process.env.MODAL_ENABLED === "true") {
      const generation = await findGpuJobForWorkspace(id, membership.workspace_id);
      if (generation) return NextResponse.json({ generation, signedUrl: generation.signedUrl });
    }
    const result = await pollAiMediaVideoGeneration({
      generationId: id,
      workspaceId: membership.workspace_id,
    });
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AiMediaProviderError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.code === "INVALID_REQUEST" ? 404 : 502 },
      );
    }
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to check video generation status.",
      },
      { status: 500 },
    );
  }
}
