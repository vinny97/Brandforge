import type { WebsitePageType } from "../types";

export function classifyWebsitePage(
  url: string,
  existingType = "",
): WebsitePageType {
  const path = new URL(url).pathname.toLowerCase();
  const value = `${path} ${existingType}`.toLowerCase();
  if (path === "/" || existingType === "homepage") return "HOME";
  if (/(?:^|\/)about(?:\/|$)/.test(path)) return "ABOUT";
  if (/(product|shop|collection|store)/.test(value)) return "PRODUCTS";
  if (/(service|pricing)/.test(value)) return "SERVICES";
  if (/(menu)/.test(value)) return "MENU";
  if (/(blog|news|article)/.test(value)) return "BLOG";
  if (/(faq|frequently-asked)/.test(value)) return "FAQ";
  if (/(contact|location|find-us)/.test(value)) return "CONTACT";
  return "OTHER";
}

export function readablePageContent(input: {
  title?: string;
  description?: string;
  headings: string[];
  bodyText: string;
}) {
  return [input.title, input.description, ...input.headings, input.bodyText]
    .filter(Boolean)
    .join("\n")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, 100_000);
}
