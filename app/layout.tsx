import type { Metadata } from "next";
import { headers } from "next/headers";
import { DM_Sans } from "next/font/google";
import "./globals.css";
import { productConfig } from "@/lib/config/product";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const host = forwardedHost ?? requestHeaders.get("host");
  const forwardedProtocol = requestHeaders.get("x-forwarded-proto");
  const protocol =
    forwardedProtocol ?? (host?.includes("localhost") ? "http" : "https");
  const fallbackOrigin =
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.RENDER_EXTERNAL_URL ??
    "https://brand-forge.co.uk";
  const origin = host ? `${protocol}://${host}` : fallbackOrigin;
  const previewImage = new URL("/og-autopilot-v2.png", origin).toString();

  return {
    metadataBase: new URL(origin),
    title: {
      default: "BrandForge · Autopilot handles your marketing momentum",
      template: `%s · ${productConfig.name}`,
    },
    description: productConfig.description,
    icons: {
      icon: [
        {
          url: "/brand/brandforge-app-icon-1024.png",
          type: "image/png",
          sizes: "1024x1024",
        },
      ],
      shortcut: "/brand/brandforge-app-icon-1024.png",
      apple: "/brand/brandforge-app-icon-1024.png",
    },
    openGraph: {
      type: "website",
      siteName: productConfig.name,
      title: "Autopilot handles your marketing momentum",
      description: productConfig.description,
      url: origin,
      images: [
        {
          url: previewImage,
          width: 1200,
          height: 630,
          alt: "BrandForge Autopilot turning a weekly plan into connected social content",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Autopilot handles your marketing momentum",
      description: productConfig.description,
      images: [previewImage],
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={dmSans.variable}>{children}</body>
    </html>
  );
}
