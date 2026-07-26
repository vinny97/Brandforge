import type { WebsiteAnalysisResult } from "@/lib/domain/services";

export type WebsitePageType =
  | "HOME"
  | "ABOUT"
  | "PRODUCTS"
  | "SERVICES"
  | "MENU"
  | "BLOG"
  | "FAQ"
  | "CONTACT"
  | "OTHER";

export type CrawledWebsite = WebsiteAnalysisResult;

export type ExtractedKnowledge = {
  businessType: string | null;
  description: string | null;
  products: Array<{
    name: string;
    description: string | null;
    category: string | null;
    imageUrl: string | null;
    sourceUrl: string;
  }>;
  services: Array<{
    name: string;
    description: string | null;
    sourceUrl: string;
  }>;
  audiences: string[];
  tone: string | null;
  callsToAction: string[];
};
