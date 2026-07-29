import type { Metadata } from "next";
import { LandingStagingPage } from "@/components/marketing/landing-staging-page";

export const metadata: Metadata = {
  title: "Social media content on autopilot",
  description:
    "BrandForge creates, plans and keeps your social content moving so you can focus on running your business.",
};

export default function Home() {
  return <LandingStagingPage />;
}
