import type { ReactNode } from "react";

function profileImageUrl(metadata: unknown) {
  if (!metadata || typeof metadata !== "object") return undefined;
  const value = (metadata as Record<string, unknown>).profileImageUrl;
  if (typeof value !== "string") return undefined;

  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export function ConnectedAccountAvatar({
  accountName,
  metadata,
  fallback,
  className,
}: {
  accountName?: string | null;
  metadata?: unknown;
  fallback: ReactNode;
  className: string;
}) {
  const imageUrl = profileImageUrl(metadata);
  if (!imageUrl) return <span className={className}>{fallback}</span>;

  return (
    // Provider-hosted image domains are dynamic, so Next's image optimizer
    // cannot be configured with a fixed allowlist.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl}
      alt={
        accountName
          ? `${accountName} profile picture`
          : "Connected account profile picture"
      }
      className={`${className} object-cover`}
      referrerPolicy="no-referrer"
    />
  );
}
