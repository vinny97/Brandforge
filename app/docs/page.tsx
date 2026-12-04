import type { Metadata } from "next";

import { DocsLayout } from "@/components/docs/docs-layout";
import { overviewArticle } from "@/lib/docs/content";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Practical guides for getting the most from BrandForge.",
  alternates: { canonical: "/docs" },
};

export default function DocsPage() {
  return <DocsLayout article={overviewArticle} />;
}
