import type { NextRequest } from "next/server";
import { getPublicOrigin } from "@/lib/http/public-origin";

export function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const requestOrigin = getPublicOrigin(request);
  if (new URL(origin).origin !== requestOrigin) {
    throw new Error("Cross-origin billing request rejected.");
  }
}
