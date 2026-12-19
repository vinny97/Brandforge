import { listGpuJobs } from "@/lib/gpu/service";
import { getServerEnvironment } from "@/lib/config/env";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { listWorkspaceImageGenerations } from "@/lib/ai-media/image-generation-service";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? 30);
  const limit = Number.isFinite(limitParam)
    ? Math.max(1, Math.min(100, Math.floor(limitParam)))
    : 30;

  const membership = requestedWorkspaceId
    ? await requireWorkspaceAccess(user.id, requestedWorkspaceId)
    : await getCurrentWorkspace(user.id);
  if (!membership) {
    return NextResponse.json(
      { error: "Workspace not found." },
      { status: 404 },
    );
  }

  const generations = await listWorkspaceImageGenerations({
    workspaceId: membership.workspace_id,
    limit,
  });

  const gpu = getServerEnvironment().MODAL_ENABLED === "true" ? await listGpuJobs(membership.workspace_id, "image") : [];
  return NextResponse.json({ generations: [...generations, ...gpu].sort((a,b) => b.created_at.localeCompare(a.created_at)).slice(0, limit) });
}
