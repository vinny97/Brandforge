import type { Metadata } from "next";
import { LandingStagingPage } from "@/components/marketing/landing-staging-page";

export const metadata: Metadata = {
  title: "Landing page staging",
  description:
    "A staging preview of the new BrandForge landing page experience.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LandingStagingRoute() {
  return <LandingStagingPage />;
}
