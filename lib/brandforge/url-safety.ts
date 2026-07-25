import { domainToASCII } from "node:url";
import ipaddr from "ipaddr.js";
import { BrandForgeError } from "./errors";

const trackingParameters = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "fbclid",
  "msclkid",
]);
const credentialParameters =
  /^(?:sid|session|sessionid|phpsessid|jsessionid|token)$/i;

export function normaliseWebsiteUrl(input: string) {
  const candidate = input.trim();
  const withProtocol =
    candidate && !/^[a-z][a-z\d+.-]*:\/\//i.test(candidate)
      ? `https://${candidate}`
      : candidate;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new BrandForgeError(
      "unsafe_url",
      "Invalid website URL.",
      false,
      "Enter a public website address, such as example.com.",
    );
  }
  if (!["http:", "https:"].includes(url.protocol))
    throw new BrandForgeError(
      "unsafe_url",
      "Unsupported website protocol.",
      false,
      "Only public HTTP and HTTPS websites can be studied.",
    );
  if (url.username || url.password)
    throw new BrandForgeError(
      "unsafe_url",
      "Embedded URL credentials are not allowed.",
      false,
      "Remove credentials from the website URL.",
    );
  const hostname = domainToASCII(url.hostname.toLowerCase());
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local")
  )
    throw new BrandForgeError(
      "unsafe_url",
      "Local hostnames are blocked.",
      false,
      "Enter a public website URL.",
    );
  if (ipaddr.isValid(hostname)) {
    const address = ipaddr.process(hostname);
    if (address.range() !== "unicast")
      throw new BrandForgeError(
        "unsafe_url",
        "Private or special-use addresses are blocked.",
        false,
        "Enter a public website URL.",
      );
  }
  url.hostname = hostname;
  url.hash = "";
  if (
    (url.protocol === "http:" && url.port === "80") ||
    (url.protocol === "https:" && url.port === "443")
  )
    url.port = "";
  for (const key of [...url.searchParams.keys()])
    if (
      trackingParameters.has(key.toLowerCase()) ||
      credentialParameters.test(key)
    )
      url.searchParams.delete(key);
  url.searchParams.sort();
  url.pathname = url.pathname.replace(/\/{2,}/g, "/");
  if (url.pathname !== "/" && url.pathname.endsWith("/"))
    url.pathname = url.pathname.slice(0, -1);
  return url.toString();
}
