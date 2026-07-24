import type { NextRequest } from "next/server";

export function assertSameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const requestOrigin = new URL(request.url).origin;
  if (new URL(origin).origin !== requestOrigin) {
    throw new Error("Cross-origin billing request rejected.");
  }
}
