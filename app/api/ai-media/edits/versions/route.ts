import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { listImageEditVersions } from "@/lib/ai-media/image-edit-service";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const rootAssetId = request.nextUrl.searchParams.get("rootAssetId");
  if (!rootAssetId) {
    return NextResponse.json(
      { error: "rootAssetId query parameter is required." },
      { status: 400 },
    );
  }

  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = requestedWorkspaceId
    ? await requireWorkspaceAccess(user.id, requestedWorkspaceId)
    : await getCurrentWorkspace(user.id);
  if (!membership) {
    return NextResponse.json(
      { error: "Workspace not found." },
      { status: 404 },
    );
  }

  const versions = await listImageEditVersions({
    workspaceId: membership.workspace_id,
    rootAssetId,
  });

  return NextResponse.json({ versions });
}
