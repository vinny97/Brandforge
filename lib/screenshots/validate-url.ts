import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const blockedIpv4 = (address: string) => {
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
};

export async function validateScreenshotCaptureUrl(input: {
  url: string;
  allowedHostnames?: string[];
  resolve?: (hostname: string) => Promise<Array<{ address: string }>>;
}) {
  const url = new URL(input.url);
  if (url.protocol !== "https:" || url.username || url.password)
    throw new Error("Screenshot captures require a public HTTPS URL.");
  const hostname = url.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".localhost")
  )
    throw new Error("Screenshot captures cannot use local addresses.");
  if (
    input.allowedHostnames?.length &&
    !input.allowedHostnames.some(
      (allowed) => hostname === allowed || hostname.endsWith(`.${allowed}`),
    )
  )
    throw new Error("The screenshot URL is not on an approved brand domain.");
  const addresses = await (
    input.resolve ?? ((host) => lookup(host, { all: true, verbatim: true }))
  )(hostname);
  if (
    !addresses.length ||
    addresses.some(
      ({ address }) =>
        !isIP(address) || address.includes(":") || blockedIpv4(address),
    )
  )
    throw new Error("The screenshot URL does not resolve to a public address.");
  url.hash = "";
  return url.toString();
}
