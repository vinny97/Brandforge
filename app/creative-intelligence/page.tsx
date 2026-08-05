import type { Metadata } from "next";
import { FeaturePageView } from "@/components/marketing/public/feature-page-view";
import { getFeature } from "@/lib/marketing/content/features";

const feature = getFeature("creative-intelligence");

export const metadata: Metadata = {
  title: feature.metaTitle,
  description: feature.metaDescription,
  openGraph: {
    title: feature.metaTitle,
    description: feature.metaDescription,
  },
  twitter: {
    title: feature.metaTitle,
    description: feature.metaDescription,
  },
  alternates: {
    canonical: feature.href,
  },
};

export default function FeaturePage() {
  return <FeaturePageView feature={feature} />;
}
