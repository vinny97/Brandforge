import { listGpuJobs } from "@/lib/gpu/service";
import { getServerEnvironment } from "@/lib/config/env";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { listWorkspaceVideoGenerations } from "@/lib/ai-media/video-service";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const requestedWorkspaceId = request.nextUrl.searchParams.get("workspaceId");
  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? 20);
  const limit = Number.isFinite(limitParam)
    ? Math.max(1, Math.min(100, Math.floor(limitParam)))
    : 20;

  const membership = requestedWorkspaceId
    ? await requireWorkspaceAccess(user.id, requestedWorkspaceId)
    : await getCurrentWorkspace(user.id);
  if (!membership) {
    return NextResponse.json(
      { error: "Workspace not found." },
      { status: 404 },
    );
  }

  const generations = await listWorkspaceVideoGenerations({
    workspaceId: membership.workspace_id,
    limit,
  });

  const gpu = getServerEnvironment().MODAL_ENABLED === "true" ? await listGpuJobs(membership.workspace_id, "video") : [];
  return NextResponse.json({ generations: [...generations, ...gpu].sort((a,b) => b.created_at.localeCompare(a.created_at)).slice(0, limit) });
}
