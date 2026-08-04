import type { Metadata } from "next";
import { PublicHomepage } from "@/components/marketing/public/homepage";
import { homepageContent } from "@/lib/marketing/content/homepage";

export const metadata: Metadata = {
  title: {
    absolute: homepageContent.meta.title,
  },
  description: homepageContent.meta.description,
  openGraph: {
    title: homepageContent.meta.title,
    description: homepageContent.meta.description,
  },
  twitter: {
    title: homepageContent.meta.title,
    description: homepageContent.meta.description,
  },
  alternates: {
    canonical: "/",
  },
};

export default function Home() {
  return <PublicHomepage />;
}
