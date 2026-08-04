import type { Metadata } from "next";
import { PlatformPageView } from "@/components/marketing/public/platform-page-view";
import { getPlatform } from "@/lib/marketing/content/platforms";

const platform = getPlatform("instagram");

export const metadata: Metadata = {
  title: platform.metaTitle,
  description: platform.metaDescription,
  openGraph: {
    title: platform.metaTitle,
    description: platform.metaDescription,
  },
  twitter: {
    title: platform.metaTitle,
    description: platform.metaDescription,
  },
  alternates: {
    canonical: platform.href,
  },
};

export default function InstagramPage() {
  return <PlatformPageView platform={platform} />;
}
