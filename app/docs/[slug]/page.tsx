import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocsLayout } from "@/components/docs/docs-layout";
import { docs, getDoc } from "@/lib/docs/content";

type DocsArticlePageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return docs.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({
  params,
}: DocsArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = getDoc(slug);
  return article
    ? {
        title: article.title,
        description: article.description,
        alternates: { canonical: `/docs/${article.slug}` },
      }
    : {};
}

export default async function DocsArticlePage({
  params,
}: DocsArticlePageProps) {
  const { slug } = await params;
  const article = getDoc(slug);
  if (!article) notFound();
  return <DocsLayout article={article} />;
}
