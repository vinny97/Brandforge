/**
 * Converts technical errors into short, safe guidance for customers.
 *
 * Keep provider messages out of the interface: they can expose implementation
 * details and are usually not actionable for someone using BrandForge.
 */
export function getUserErrorMessage(error: unknown): string {
  const message = getErrorText(error);

  if (
    includesAny(message, [
      "network",
      "failed to fetch",
      "fetch failed",
      "offline",
      "connection refused",
      "connection reset",
      "connection timed out",
    ])
  )
    return "We couldn't connect. Check your connection and try again.";

  if (
    includesAny(message, [
      "unauthorized",
      "authentication",
      "session expired",
      "401",
      "jwt",
      "token expired",
    ])
  )
    return "Your session has expired. Please sign in again.";

  if (
    includesAny(message, [
      "forbidden",
      "permission",
      "not allowed",
      "403",
      "access denied",
    ])
  )
    return "You don't have permission to do that.";

  if (
    includesAny(message, ["rate limit", "too many requests", "429", "throttl"])
  )
    return "Things are busy right now. Please wait a moment and try again.";

  if (
    includesAny(message, [
      "insufficient credits",
      "not enough credits",
      "credit balance",
      "credits required",
    ])
  )
    return "You don't have enough credits to complete this action.";

  if (
    includesAny(message, [
      "file too large",
      "payload too large",
      "413",
      "maximum file size",
      "file size",
    ])
  )
    return "This file is too large. Please choose a smaller one.";

  if (
    includesAny(message, [
      "invalid file",
      "unsupported file",
      "invalid type",
      "file type",
      "mime type",
    ])
  )
    return "This file type isn't supported. Choose a PNG, JPG, or WebP image.";

  if (includesAny(message, ["publish", "publishing"]))
    return "We couldn't publish this post. Your work is still saved—please try again.";

  if (includesAny(message, ["generate", "generation", "render", "creative"]))
    return "We couldn't create that content. Your input is still here—please try again.";

  if (
    includesAny(message, [
      "social account",
      "social connection",
      "disconnected",
      "oauth",
      "connection expired",
    ])
  )
    return "Your social connection needs attention. Reconnect it and try again.";

  return "Something went wrong. Please try again.";
}

function getErrorText(error: unknown): string {
  if (error instanceof Error) return error.message.toLowerCase();
  if (typeof error === "string") return error.toLowerCase();
  if (error && typeof error === "object" && "message" in error) {
    const value = (error as { message?: unknown }).message;
    if (typeof value === "string") return value.toLowerCase();
  }
  return "";
}

function includesAny(message: string, terms: string[]) {
  return terms.some((term) => message.includes(term));
}
