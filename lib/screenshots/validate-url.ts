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
    address === "100.100.100.200" ||
    address === "168.63.129.16" ||
    a >= 224
  );
};

const blockedIpv6 = (address: string) => {
  const normalized = address.toLowerCase();
  return (
    normalized === "::" ||
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith("ff") ||
    normalized.startsWith("::ffff:127.") ||
    normalized.startsWith("::ffff:10.") ||
    normalized.startsWith("::ffff:192.168.")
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
    hostname === "metadata.google.internal" ||
    hostname === "metadata" ||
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
    addresses.some(({ address }) => {
      const version = isIP(address);
      return (
        !version ||
        (version === 4 ? blockedIpv4(address) : blockedIpv6(address))
      );
    })
  )
    throw new Error("The screenshot URL does not resolve to a public address.");
  url.hash = "";
  return url.toString();
}
