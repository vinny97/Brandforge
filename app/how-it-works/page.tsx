import type { Metadata } from "next";
import { HowItWorksView } from "@/components/marketing/public/how-it-works-view";
import { howItWorksContent } from "@/lib/marketing/content/how-it-works";

export const metadata: Metadata = {
  title: howItWorksContent.meta.title,
  description: howItWorksContent.meta.description,
  openGraph: {
    title: howItWorksContent.meta.title,
    description: howItWorksContent.meta.description,
  },
  twitter: {
    title: howItWorksContent.meta.title,
    description: howItWorksContent.meta.description,
  },
  alternates: {
    canonical: "/how-it-works",
  },
};

export default function HowItWorksPage() {
  return <HowItWorksView />;
}
