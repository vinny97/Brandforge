const unsupportedMessage =
  "Server-side Remotion rendering is unavailable in the Cloudflare web runtime.";

export async function bundle(): Promise<string> {
  throw new Error(unsupportedMessage);
}

export async function selectComposition(): Promise<never> {
  throw new Error(unsupportedMessage);
}

export async function renderMedia(): Promise<void> {
  throw new Error(unsupportedMessage);
}
