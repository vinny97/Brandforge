import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Instrument_Serif, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppToaster } from "@/components/ui/toaster";
import { productConfig } from "@/lib/config/product";
import { getUmamiBrowserConfig } from "@/lib/marketing/umami-config";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-dm-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const host = forwardedHost ?? requestHeaders.get("host");
  const forwardedProtocol = requestHeaders.get("x-forwarded-proto");
  const protocol =
    forwardedProtocol ?? (host?.includes("localhost") ? "http" : "https");
  const fallbackOrigin =
    process.env.NEXT_PUBLIC_APP_URL ??
    "https://brand-forge.co.uk";
  const origin = host ? `${protocol}://${host}` : fallbackOrigin;
  const previewImage = new URL("/og-brandforge-social.png", origin).toString();

  return {
    metadataBase: new URL(origin),
    title: {
      default: "BrandForge · Social content, handled",
      template: `%s · ${productConfig.name}`,
    },
    description: productConfig.description,
    icons: {
      icon: [
        {
          url: "/brand/brandforge-app-icon-64.webp",
          type: "image/webp",
          sizes: "64x64",
        },
        {
          url: "/brand/brandforge-app-icon-128.webp",
          type: "image/webp",
          sizes: "128x128",
        },
      ],
      shortcut: "/brand/brandforge-app-icon-64.webp",
      apple: "/brand/brandforge-app-icon-128.webp",
    },
    openGraph: {
      type: "website",
      siteName: productConfig.name,
      title: "Social content, handled",
      description: productConfig.description,
      url: origin,
      images: [
        {
          url: previewImage,
          width: 1200,
          height: 630,
          alt: "BrandForge social content calendar ready for the week",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Social content, handled",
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
  const umami = getUmamiBrowserConfig();

  return (
    <html lang="en">
      <head>
        {umami ? (
          <script
            defer
            src={umami.scriptUrl}
            data-website-id={umami.websiteId}
          />
        ) : null}
      </head>
      <body
        className={`${plusJakartaSans.variable} ${instrumentSerif.variable} antialiased`}
      >
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
