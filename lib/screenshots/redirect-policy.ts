import { validateScreenshotCaptureUrl } from "./validate-url";

type RedirectResponse = {
  status: number;
  headers: { get(name: string): string | null };
};

export async function resolveSafeScreenshotRedirects(input: {
  url: string;
  allowedHostnames: string[];
  maxRedirects?: number;
  timeoutMs?: number;
  resolve?: (hostname: string) => Promise<Array<{ address: string }>>;
  fetcher?: (
    url: string,
    init: { method: string; redirect: "manual"; signal: AbortSignal },
  ) => Promise<RedirectResponse>;
}) {
  const maxRedirects = Math.min(8, Math.max(0, input.maxRedirects ?? 5));
  const fetcher = input.fetcher ?? fetch;
  let current = input.url;
  const visited = new Set<string>();
  const chain: string[] = [];
  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    current = await validateScreenshotCaptureUrl({
      url: current,
      allowedHostnames: input.allowedHostnames,
      resolve: input.resolve,
    });
    if (visited.has(current))
      throw new Error("Screenshot redirect loop detected.");
    visited.add(current);
    chain.push(current);
    const response = await fetcher(current, {
      method: "GET",
      redirect: "manual",
      signal: AbortSignal.timeout(
        Math.min(30_000, Math.max(1_000, input.timeoutMs ?? 10_000)),
      ),
    });
    if (response.status < 300 || response.status >= 400)
      return { finalUrl: current, redirectChain: chain };
    const location = response.headers.get("location");
    if (!location)
      throw new Error("Screenshot redirect did not include a target.");
    if (redirects === maxRedirects)
      throw new Error("Screenshot capture exceeded the redirect limit.");
    current = new URL(location, current).toString();
  }
  throw new Error("Screenshot capture exceeded the redirect limit.");
}
