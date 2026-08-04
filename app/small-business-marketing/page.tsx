import type { Metadata } from "next";
import { SolutionPageView } from "@/components/marketing/public/solution-page-view";
import { getSolution } from "@/lib/marketing/content/solutions";

const solution = getSolution("small-business-marketing");

export const metadata: Metadata = {
  title: solution.metaTitle,
  description: solution.metaDescription,
  openGraph: {
    title: solution.metaTitle,
    description: solution.metaDescription,
  },
  twitter: {
    title: solution.metaTitle,
    description: solution.metaDescription,
  },
  alternates: {
    canonical: solution.href,
  },
};

export default function SmallBusinessMarketingPage() {
  return <SolutionPageView solution={solution} />;
}
