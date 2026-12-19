import type {
  Brand,
  GeneratedCreativeBrief,
  GeneratedCreativeImage,
  RenderedCreative,
  WorkspaceMembership,
  WorkspaceRole,
} from "./types";
import type { BrandKnowledge } from "@/lib/brand-knowledge/types";

export interface AuthService {
  getUser(): Promise<{ id: string; email?: string } | null>;
  signOut(): Promise<void>;
}

export interface BrandRepository {
  findById(brandId: string): Promise<Brand | null>;
  listForWorkspace(workspaceId: string): Promise<Brand[]>;
  update(brandId: string, values: Partial<Brand>): Promise<Brand>;
}

export interface CreativeRepository {
  nextVersionNumber(projectId: string): Promise<number>;
  listForWorkspace(workspaceId: string): Promise<Record<string, unknown>[]>;
}

export interface AssetStorage {
  upload(input: {
    workspaceId: string;
    brandId?: string;
    projectId?: string;
    assetId: string;
    kind: "uploads" | "generated" | "final";
    bytes: Buffer;
    mimeType: string;
    fileName?: string;
  }): Promise<{ bucket: string; path: string }>;
  createSignedUrl(input: { path: string; expiresIn?: number }): Promise<string>;
  delete(input: { path: string }): Promise<void>;
}

export type WebsiteAnalysisResult = {
  name?: string;
  description?: string;
  industryClues: string[];
  products: Array<{ name: string; description?: string }>;
  services: Array<{ name: string; description?: string }>;
  audienceClues: string[];
  socialLinks: string[];
  logoUrl?: string;
  prominentColours: string[];
  fonts: string[];
  headingFont?: string;
  bodyFont?: string;
  callsToAction: string[];
  contentHash: string;
  pages: Array<{
    url: string;
    title?: string;
    description?: string;
    pageType: string;
    headings: string[];
    bodyText: string;
    contentHash: string;
    metadata: Record<string, unknown>;
  }>;
  warnings: string[];
};

export interface WebsiteAnalyzer {
  analyze(input: {
    workspaceId: string;
    brandId: string;
    url: string;
  }): Promise<WebsiteAnalysisResult>;
}

export interface CreativeIntelligenceProvider {
  generateBrandProfile(input: {
    websiteText: string;
    currentBrand: Brand;
  }): Promise<Record<string, unknown>>;
  generateCreativeBrief(input: {
    brand: Brand;
    brandKnowledge?: BrandKnowledge;
    objective: string;
    offer: string;
    audience?: string;
    additionalInstructions?: string;
  }): Promise<GeneratedCreativeBrief>;
  regenerateCopy(input: {
    brand: Brand;
    brandKnowledge?: BrandKnowledge;
    previous: GeneratedCreativeBrief;
    instructions?: string;
  }): Promise<GeneratedCreativeBrief>;
}

export interface CreativeImageProvider {
  generateImage(input: {
    gpuContext?: { workspaceId: string; brandId: string; userId?: string };
    idempotencyKey?: string;
    brief: GeneratedCreativeBrief;
    format: string;
    colours: string[];
  }): Promise<GeneratedCreativeImage>;
}

export interface StaticCreativeRenderer {
  render(input: {
    brand: Brand;
    brief: GeneratedCreativeBrief;
    sourceImage: Buffer;
    outputFormat:
      | "INSTAGRAM_SQUARE"
      | "INSTAGRAM_PORTRAIT"
      | "INSTAGRAM_STORY"
      | "FACEBOOK_LANDSCAPE";
    logo?: Buffer;
    options?: {
      templateKey?: string;
      logoVisible?: boolean;
      textAlignment?: "left" | "center";
      focalPosition?: "left" | "center" | "right";
    };
  }): Promise<RenderedCreative>;
}

export interface SocialConnectionService {
  createInstagramConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }): Promise<{ connectedAccountId: string; redirectUrl: string }>;
  verifyInstagramConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<{
    status: "ACTIVE" | "PENDING" | "FAILED" | "EXPIRED" | "DISABLED";
    accountExternalId?: string;
    accountName?: string;
    metadata?: Record<string, unknown>;
  }>;
  createTikTokConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }): Promise<{ connectedAccountId: string; redirectUrl: string }>;
  verifyTikTokConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<{
    status: "ACTIVE" | "PENDING" | "FAILED" | "EXPIRED" | "DISABLED";
    accountExternalId?: string;
    accountName?: string;
    metadata?: Record<string, unknown>;
  }>;
  createTwitterConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }): Promise<{ connectedAccountId: string; redirectUrl: string }>;
  verifyTwitterConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<{
    status: "ACTIVE" | "PENDING" | "FAILED" | "EXPIRED" | "DISABLED";
    accountExternalId?: string;
    accountName?: string;
    metadata?: Record<string, unknown>;
  }>;
  createYouTubeConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }): Promise<{ connectedAccountId: string; redirectUrl: string }>;
  verifyYouTubeConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<{
    status: "ACTIVE" | "PENDING" | "FAILED" | "EXPIRED" | "DISABLED";
    accountExternalId?: string;
    accountName?: string;
    metadata?: Record<string, unknown>;
  }>;
  createLinkedInConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }): Promise<{ connectedAccountId: string; redirectUrl: string }>;
  verifyLinkedInConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<{
    status: "ACTIVE" | "PENDING" | "FAILED" | "EXPIRED" | "DISABLED";
    accountExternalId?: string;
    accountName?: string;
    metadata?: Record<string, unknown>;
  }>;
  createFacebookConnectionLink(input: {
    workspaceId: string;
    callbackUrl: string;
  }): Promise<{ connectedAccountId: string; redirectUrl: string }>;
  verifyFacebookConnection(input: {
    workspaceId: string;
    connectedAccountId: string;
  }): Promise<{
    status: "ACTIVE" | "PENDING" | "FAILED" | "EXPIRED" | "DISABLED";
    accountExternalId?: string;
    accountName?: string;
    metadata?: Record<string, unknown>;
  }>;
}

export interface MotionCreativeRenderer {
  compositionId: string;
  fps: number;
  durationInFrames: number;
}

export type RequireWorkspaceAccess = (
  userId: string,
  workspaceId: string,
  allowedRoles?: WorkspaceRole[],
) => Promise<WorkspaceMembership>;
