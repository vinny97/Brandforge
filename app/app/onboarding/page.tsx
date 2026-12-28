import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  LockKeyhole,
  Zap,
} from "lucide-react";
import { FaLinkedinIn } from "react-icons/fa6";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  analyseBrandWebsite,
  confirmBrand,
  createStarterPosts,
  createWorkspaceAndBrand,
  saveBrandProfile,
} from "@/app/actions/onboarding";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { WebsiteAnalysisProgress } from "@/components/onboarding/website-analysis-progress";
import { FastScanProgress } from "@/components/onboarding/fast-scan-progress";
import { CoreBusinessReview } from "@/components/onboarding/core-business-review";
import {
  isConversionOnboardingV1Enabled,
  isFastDeepBusinessScanEnabled,
  isFirecrawlBusinessScanEnabled,
  isOnboardingVisualScanEnabled,
  isPostRegistrationOnboardingEnabled,
} from "@/lib/config/features";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";
import { ConnectChannelButton } from "@/components/onboarding/connect-channel-button";
import {
  StarterContentProgress,
  type StarterPreview,
} from "@/components/onboarding/starter-content-progress";
import {
  listWorkspacePosts,
  type WorkspacePost,
} from "@/lib/content/post-query";
import { GenerationRefresh } from "@/components/brandforge/generation-refresh";
import { publicProfileFields } from "@/lib/onboarding/public-profiles";
import {
  deterministicBusinessDescription,
  meaningfulOfferingCandidates,
  normalizeBusinessCopy,
  validateBusinessDescription,
} from "@/lib/business-research/synthesis";
import { rankHospitalityOfferings } from "@/lib/business-research/extraction";
import { ConnectedAccountAvatar } from "@/components/social/connected-account-avatar";
import { ContentPreview } from "@/components/onboarding/content-preview";
import { OnboardingClaimField } from "@/components/onboarding/onboarding-claim-field";
import { PersonalisationPreferences } from "@/components/onboarding/personalisation-preferences";
import { ProgressiveDiscoveries } from "@/components/onboarding/progressive-discoveries";
import { OnboardingPhotosStep } from "@/components/onboarding/onboarding-photos-step";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { BrandIntelligenceReveal } from "@/components/onboarding/brand-intelligence-reveal";
import { listOnboardingPreview } from "@/lib/onboarding/preview-service";
import { countPlannedOnboardingIdeas } from "@/lib/onboarding/conversion/activation";

export const metadata: Metadata = { title: "Set up BrandForge" };

const voices = [
  "Friendly",
  "Professional",
  "Playful",
  "Premium",
  "Bold",
  "Educational",
  "Minimal",
];

const styles = [
  "Clean and minimal",
  "Bold and colourful",
  "Premium editorial",
  "Friendly and approachable",
  "Modern technology",
  "Local and community-led",
];

const channelOptions = [
  {
    provider: "INSTAGRAM",
    slug: "instagram",
    query: "instagram",
    label: "Instagram",
    detail: "Images, carousels and approved publishing",
    Icon: SiInstagram,
  },
  {
    provider: "TIKTOK",
    slug: "tiktok",
    query: "tiktok",
    label: "TikTok",
    detail: "Short-form content and account connection",
    Icon: SiTiktok,
  },
  {
    provider: "TWITTER",
    slug: "twitter",
    query: "twitter",
    label: "X",
    detail: "Posts and connected account access",
    Icon: SiX,
  },
  {
    provider: "YOUTUBE",
    slug: "youtube",
    query: "youtube",
    label: "YouTube",
    detail: "Video channel connection",
    Icon: SiYoutube,
  },
  {
    provider: "LINKEDIN",
    slug: "linkedin",
    query: "linkedin",
    label: "LinkedIn",
    detail: "Professional posts and company content",
    Icon: FaLinkedinIn,
  },
  {
    provider: "FACEBOOK",
    slug: "facebook",
    query: "facebook",
    label: "Facebook",
    detail: "Page posts and account connection",
    Icon: SiFacebook,
  },
] as const;

function previewState(post: WorkspacePost): StarterPreview["state"] {
  if (post.imageUrl) return "ready";
  if (post.generationStatus === "FAILED" || post.projectStatus === "FAILED")
    return "failed";
  if (
    ["QUEUED", "PROCESSING"].includes(post.generationStatus ?? "") ||
    ["QUEUED", "PLANNING", "GENERATING_IMAGE", "RENDERING"].includes(
      post.projectStatus,
    )
  )
    return "creating";
  return "waiting";
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{
    brandId?: string;
    step?: string;
    analysis?: string;
    reason?: string;
    profile?: string;
    generation?: string;
    instagram?: string;
    tiktok?: string;
    twitter?: string;
    youtube?: string;
    linkedin?: string;
    facebook?: string;
    runId?: string;
    returnTo?: string;
    onboardingClaim?: string;
    claimToken?: string;
    error?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  let step = params.step || "workspace";
  const admin = createSupabaseAdminClient();

  // Conversion path: competitors are post-pay background work — never block the wizard.
  // Always resume at review so customers cannot skip photos/preferences into creating.
  if (step === "competitors") {
    const brandId = params.brandId;
    if (brandId) {
      const { redirect } = await import("next/navigation");
      const nextParams = new URLSearchParams({
        brandId,
        step: "review",
      });
      if (params.runId) nextParams.set("runId", params.runId);
      if (params.returnTo) nextParams.set("returnTo", params.returnTo);
      redirect(`/app/onboarding?${nextParams.toString()}`);
    }
    step = "review";
  }
  let claimPrefill: {
    businessName?: string;
    websiteUrl?: string;
    category?: string;
    description?: string;
  } | null = null;
  const claimToken = (params.onboardingClaim ?? params.claimToken ?? "").trim();
  if (step === "workspace" && claimToken) {
    try {
      const { getAnonymousSessionByClaimToken } =
        await import("@/lib/onboarding/conversion/anonymous-session");
      const session = await getAnonymousSessionByClaimToken(admin, claimToken);
      if (session?.quick_scan_status === "COMPLETED") {
        const temp =
          session.temporary_data && typeof session.temporary_data === "object"
            ? (session.temporary_data as Record<string, unknown>)
            : {};
        claimPrefill = {
          businessName:
            session.detected_business_name ??
            (typeof temp.businessName === "string"
              ? temp.businessName
              : undefined),
          websiteUrl:
            session.website_url ??
            (typeof temp.websiteUrl === "string" ? temp.websiteUrl : undefined),
          category:
            session.detected_category ??
            (typeof temp.category === "string" ? temp.category : undefined),
          description:
            session.detected_description ??
            (typeof temp.description === "string"
              ? temp.description
              : undefined),
        };
      }
    } catch {
      claimPrefill = null;
    }
  }
  let brand: Record<string, unknown> | null = null;
  let connections: Array<{
    provider: string;
    status: string;
    account_name: string | null;
    metadata: unknown;
  }> = [];
  let starterPosts: WorkspacePost[] = [];
  let reviewOfferings: Array<{
    name: string;
    type: string;
    description: string | null;
  }> = [];
  let suggestedBusinessDescription: string | null = null;
  let reviewUnderstanding: {
    description?: string | null;
    offerings?: string[];
    audiences?: string[];
    category?: string | null;
    location?: string | null;
    confidenceLevel?: "HIGH" | "MEDIUM" | "LOW" | null;
    uncertaintyNotes?: string[];
  } | null = null;
  let contentPreview: Awaited<ReturnType<typeof listOnboardingPreview>> = null;
  let onboardingPrefs: {
    main_goal_preference?: string | null;
    posting_frequency_preference?: string | null;
    content_priority_preferences?: string[] | null;
    primary_offer_preference?: string | null;
    audience_focus_preference?: string | null;
    visual_preference?: string | null;
    notes_preference?: string | null;
  } | null = null;
  let uploadedPhotoCount = 0;
  let confirmedOfferings: string[] = [];
  let plannedIdeaCount = 0;
  let intelligence: {
    offerings: string[];
    websiteAssetCount: number;
    hasInstagram: boolean;
  } | null = null;

  if (params.brandId) {
    const result = await admin
      .from("brands")
      .select("*")
      .eq("id", params.brandId)
      .single();
    if (result.error) throw result.error;
    await requireWorkspaceAccess(user.id, result.data.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);
    brand = result.data;
    // `.single()` is typed as possibly null even after error throw; keep a
    // non-null local for review-step fields TypeScript cannot narrow on `brand`.
    const brandRow = result.data;

    // A scan is not merely a loading animation: its synthesis supplies the
    // products and description that the customer is about to confirm. Guard
    // the review route as well as the scan UI so a bookmarked/direct URL
    // cannot bypass work that is still in progress.
    if (step === "review" && isPostRegistrationOnboardingEnabled()) {
      const scanQuery = admin
        .from("business_research_runs")
        .select("id,status")
        .eq("workspace_id", brandRow.workspace_id)
        .eq("brand_id", brandRow.id)
        .eq("scan_type", "FAST_SCAN")
        .order("created_at", { ascending: false })
        .limit(1);
      const { data: latestFastScan, error: scanError } =
        await scanQuery.maybeSingle();
      if (scanError) throw scanError;

      if (latestFastScan && latestFastScan.status !== "FAILED") {
        const { data: synthesisJob, error: synthesisError } = await admin
          .from("generation_jobs")
          .select("status")
          .eq("workspace_id", brandRow.workspace_id)
          .eq("job_type", "BUSINESS_PROFILE_SYNTHESIS")
          .contains("input_payload", { runId: latestFastScan.id })
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (synthesisError) throw synthesisError;
        // A failed synthesis is recoverable: review remains available so the
        // customer can enter the details manually. Queued/running (or a job
        // not yet visible) must stay on the scan.
        if (
          synthesisJob?.status !== "COMPLETED" &&
          synthesisJob?.status !== "SUCCEEDED" &&
          synthesisJob?.status !== "FAILED"
        ) {
          const { redirect } = await import("next/navigation");
          const nextParams = new URLSearchParams({
            brandId: brandRow.id,
            step: "scan",
            runId: latestFastScan.id,
          });
          if (params.returnTo) nextParams.set("returnTo", params.returnTo);
          redirect(`/app/onboarding?${nextParams.toString()}`);
        }
      }
    }

    // Checkout-facing steps remain behind the preference sequence. Preview
    // rendering itself starts after the optional photo decision in the
    // background, so these questions occupy useful generation time.
    if (
      isConversionOnboardingV1Enabled() &&
      (step === "creating" || step === "preview" || step === "generate")
    ) {
      const { data: gateRow } = await admin
        .from("workspace_onboarding")
        .select("main_goal_preference,status")
        .eq("workspace_id", result.data.workspace_id)
        .maybeSingle();
      if (!gateRow?.main_goal_preference) {
        const { redirect } = await import("next/navigation");
        const nextParams = new URLSearchParams({
          brandId: result.data.id,
          // Preferences is the last pre-create step; photos remains reachable via back.
          step: "preferences",
        });
        if (params.returnTo) nextParams.set("returnTo", params.returnTo);
        if (params.runId) nextParams.set("runId", params.runId);
        redirect(`/app/onboarding?${nextParams.toString()}`);
      }
    }

    // Post-pay steps require an active subscription (no URL bypass).
    if (step === "channels" || step === "mode") {
      const { getWorkspaceBilling } = await import("@/lib/billing/stripe");
      const { billingStatusAllowsAccess } =
        await import("@/lib/billing/policies");
      const { getInternalTestWorkspaceForWorkspace } =
        await import("@/lib/internal-testing/access");
      const testWs = await getInternalTestWorkspaceForWorkspace(
        result.data.workspace_id,
      );
      if (!testWs) {
        const billing = await getWorkspaceBilling(result.data.workspace_id);
        if (!billingStatusAllowsAccess(billing?.status)) {
          const { redirect } = await import("next/navigation");
          const nextParams = new URLSearchParams({
            brandId: result.data.id,
            step: "preview",
          });
          if (params.returnTo) nextParams.set("returnTo", params.returnTo);
          redirect(`/app/onboarding?${nextParams.toString()}`);
        }
      }
    }

    if (step === "review" && isPostRegistrationOnboardingEnabled()) {
      const [offeringsResult, homepageSourceResult, evidenceResult, runResult] =
        await Promise.all([
          admin
            .from("products_services")
            .select("name,type,description")
            .eq("brand_id", brandRow.id)
            .eq("is_active", true)
            .order("created_at")
            .limit(20),
          admin
            .from("brand_sources")
            .select("source_title,metadata")
            .eq("brand_id", brandRow.id)
            .eq("source_url", brandRow.website_url)
            .limit(1)
            .maybeSingle(),
          admin
            .from("business_fact_evidence")
            .select("value_json,confidence")
            .eq("brand_id", brandRow.id)
            .eq("field_type", "BUSINESS_DESCRIPTION")
            .eq("confirmation_status", "PROPOSED")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
          admin
            .from("business_research_runs")
            .select("result_summary")
            .eq("brand_id", brandRow.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        ]);
      if (offeringsResult.error) throw offeringsResult.error;
      if (homepageSourceResult.error) throw homepageSourceResult.error;
      // ignore evidence/run errors — understanding is optional UX

      const evidenceJson =
        evidenceResult.data?.value_json &&
        typeof evidenceResult.data.value_json === "object"
          ? (evidenceResult.data.value_json as Record<string, unknown>)
          : null;
      const runSummary =
        runResult.data?.result_summary &&
        typeof runResult.data.result_summary === "object"
          ? (runResult.data.result_summary as Record<string, unknown>)
          : null;
      const synthesis =
        runSummary?.profileSynthesis &&
        typeof runSummary.profileSynthesis === "object"
          ? (runSummary.profileSynthesis as Record<string, unknown>)
          : evidenceJson;

      if (synthesis) {
        const levelRaw = String(
          synthesis.confidenceLevel ?? evidenceResult.data?.confidence ?? "",
        ).toUpperCase();
        const confidenceLevel =
          levelRaw === "HIGH" || levelRaw === "MEDIUM" || levelRaw === "LOW"
            ? levelRaw
            : null;
        reviewUnderstanding = {
          description:
            typeof synthesis.description === "string"
              ? synthesis.description
              : null,
          offerings: Array.isArray(synthesis.offerings)
            ? synthesis.offerings.map(String)
            : [],
          category:
            typeof synthesis.category === "string" ? synthesis.category : null,
          location:
            typeof synthesis.location === "string" ? synthesis.location : null,
          confidenceLevel,
          uncertaintyNotes: Array.isArray(synthesis.uncertaintyNotes)
            ? synthesis.uncertaintyNotes.map(String)
            : [],
        };
      }
      // Filter junk (www, slogans, section chrome) and rank coffee/food first.
      const rawOfferings = offeringsResult.data ?? [];
      const cleanedNames = rankHospitalityOfferings(
        meaningfulOfferingCandidates(
          rawOfferings.map((offering) => offering.name),
        ),
      );
      const offeringByNormalized = new Map(
        rawOfferings.map((offering) => [
          normalizeBusinessCopy(offering.name).toLowerCase(),
          offering,
        ]),
      );
      reviewOfferings = cleanedNames.map((name) => {
        const existing = offeringByNormalized.get(name.toLowerCase());
        return existing
          ? { ...existing, name }
          : { name, type: "PRODUCT", description: null };
      });

      const hasOfferingEvidence =
        reviewOfferings.length > 0 || Boolean(brandRow.industry);
      const existingDescription = String(
        brandRow.short_description ?? "",
      ).trim();
      const scanDescription =
        typeof synthesis?.description === "string"
          ? synthesis.description.trim()
          : "";
      // Before confirmation, the multi-page synthesis is the freshest and
      // most complete account of the business. A description already
      // confirmed by the customer always remains the first choice.
      const descriptionCandidates = brandRow.confirmed_at
        ? [existingDescription, scanDescription]
        : [scanDescription, existingDescription];
      let reviewDescription: string | null = null;
      for (const candidate of descriptionCandidates) {
        const check = validateBusinessDescription({
          description: candidate,
          hasOfferingEvidence,
        });
        if (check.valid && check.description) {
          reviewDescription = check.description;
          break;
        }
      }
      brand = {
        ...brandRow,
        short_description: reviewDescription,
      };

      if (!String(reviewDescription ?? "").trim()) {
        const draft = deterministicBusinessDescription({
          name: String(brandRow.name ?? ""),
          category: String(brandRow.industry ?? ""),
          products: reviewOfferings
            .filter((offering) => offering.type === "PRODUCT")
            .map((offering) => offering.name),
          services: reviewOfferings
            .filter((offering) => offering.type === "SERVICE")
            .map((offering) => offering.name),
          sourceTitle: homepageSourceResult.data?.source_title,
          sourceDescription:
            homepageSourceResult.data?.metadata &&
            typeof homepageSourceResult.data.metadata === "object" &&
            "description" in homepageSourceResult.data.metadata
              ? String(homepageSourceResult.data.metadata.description ?? "")
              : null,
        });
        // Only prefill when the sentence passes human-sounding checks.
        if (draft) {
          const check = validateBusinessDescription({
            description: draft,
            hasOfferingEvidence,
          });
          if (check.valid && check.description) {
            suggestedBusinessDescription = check.description;
          }
        }
      }
    }

    if (step === "channels") {
      const connectionResult = await admin
        .from("social_connections")
        .select("provider,status,account_name,metadata")
        .eq("workspace_id", result.data.workspace_id)
        .in("provider", [
          "INSTAGRAM",
          "TIKTOK",
          "TWITTER",
          "YOUTUBE",
          "LINKEDIN",
          "FACEBOOK",
        ])
        .order("updated_at", { ascending: false });
      if (connectionResult.error) throw connectionResult.error;
      connections = connectionResult.data ?? [];
    }

    if (step === "generate") {
      starterPosts = (await listWorkspacePosts(result.data.workspace_id))
        .filter(
          (post) =>
            post.brandId === result.data.id &&
            (post.is_autopilot ||
              post.title.startsWith("Meet ") ||
              post.title.startsWith("Made for ") ||
              post.title.startsWith("Why choose ")),
        )
        .slice(0, 3);
    }

    if (step === "preview" || step === "creating") {
      // Ensure a plan exists if an older or interrupted session reaches the
      // finishing gate without the normal core-confirmation queue step.
      if (step === "creating") {
        const { data: existingBatch } = await admin
          .from("onboarding_preview_batches")
          .select("id")
          .eq("brand_id", result.data.id)
          .eq("version", 1)
          .maybeSingle();
        if (!existingBatch) {
          let reviewRedirectUrl: string | null = null;
          try {
            const { OnboardingPreviewService } =
              await import("@/lib/onboarding/preview-service");
            const { data: latestRun } = await admin
              .from("business_research_runs")
              .select("id")
              .eq("brand_id", result.data.id)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();
            const preparation = await new OnboardingPreviewService(
              admin,
            ).prepare({
              runId: params.runId ?? latestRun?.id ?? result.data.id,
              workspaceId: result.data.workspace_id,
              brandId: result.data.id,
            });
            const waitingOnDeepScan =
              preparation.readinessReasons?.includes("DEEP_RESEARCH_PENDING") ??
              false;
            if (
              !preparation.brandReady &&
              preparation.deferred &&
              !waitingOnDeepScan &&
              (preparation.quickCheckFields?.length ?? 0) > 0
            ) {
              await admin
                .from("workspace_onboarding")
                .update({
                  status: "REVIEW_REQUIRED",
                  brand_id: result.data.id,
                })
                .eq("workspace_id", result.data.workspace_id);
              const reason = preparation.quickCheckFields?.includes(
                "description",
              )
                ? "Add a short description of what your business does (at least 10 characters) so we can create your first posts."
                : "Please confirm your business details so we can create your first posts.";
              const reviewParams = new URLSearchParams({
                brandId: String(result.data.id),
                step: "review",
                profile: "invalid",
                reason,
              });
              if (params.returnTo) reviewParams.set("returnTo", params.returnTo);
              if (params.runId) reviewParams.set("runId", params.runId);
              reviewRedirectUrl = `/app/onboarding?${reviewParams.toString()}`;
            }
          } catch {
            // best-effort; progressive UI still shows
          }
          if (reviewRedirectUrl) {
            const { redirect } = await import("next/navigation");
            redirect(reviewRedirectUrl);
          }
        }
      }
      if (step === "preview") {
        // Preview hydration is optional presentation data. A missing asset,
        // expired signed URL, or a transient database response must never
        // blank the whole route.
        try {
          contentPreview = await listOnboardingPreview(admin, result.data.id, {
            ensureReadyUserId: user.id,
            workspaceId: result.data.workspace_id,
          });
          plannedIdeaCount = await countPlannedOnboardingIdeas(
            admin,
            result.data.id,
          );
        } catch (error) {
          console.error("Onboarding preview hydration failed", {
            brandId: result.data.id,
            step,
            reason: error instanceof Error ? error.message : "UNKNOWN",
          });
          contentPreview = null;
          plannedIdeaCount = 0;
        }

        // Conversion onboarding reveals finished work beside the plan picker.
        // A direct/old preview URL must not expose loading cards or an empty
        // payment state while either creative is still unfinished.
        if (isConversionOnboardingV1Enabled()) {
          const { canShowUpgradeMoment } =
            await import("@/lib/onboarding/conversion/quality-gate");
          const { redirect } = await import("next/navigation");
          if (!canShowUpgradeMoment(contentPreview?.items ?? []).ready) {
            const waiting = new URLSearchParams({
              brandId: result.data.id,
              step: "creating",
            });
            if (params.returnTo) waiting.set("returnTo", params.returnTo);
            redirect(`/app/onboarding?${waiting.toString()}`);
          }
        }
      }
    }

    if (step === "intelligence") {
      const [offeringsResult, websiteAssetsResult, socialResult] =
        await Promise.all([
          admin
            .from("products_services")
            .select("name")
            .eq("brand_id", result.data.id)
            .eq("is_active", true)
            .order("created_at", { ascending: true })
            .limit(6),
          admin
            .from("assets")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", result.data.workspace_id)
            .eq("brand_id", result.data.id)
            .eq("source", "WEBSITE_IMPORT"),
          admin
            .from("brand_sources")
            .select("id", { count: "exact", head: true })
            .eq("brand_id", result.data.id)
            .eq("source_type", "SOCIAL_PROFILE")
            .ilike("source_url", "%instagram.com%"),
        ]);
      intelligence = {
        offerings: (offeringsResult.data ?? [])
          .map((offering) => offering.name?.trim())
          .filter((name): name is string => Boolean(name)),
        websiteAssetCount: websiteAssetsResult.count ?? 0,
        hasInstagram: (socialResult.count ?? 0) > 0,
      };
    }

    if (step === "photos") {
      const { count } = await admin
        .from("assets")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", result.data.workspace_id)
        .eq("brand_id", result.data.id)
        .eq("source", "UPLOAD")
        .in("type", ["REFERENCE_IMAGE", "PRODUCT_IMAGE"]);
      uploadedPhotoCount = count ?? 0;
    }

    if (step === "preferences") {
      const [onboardingResult, uploadedAssetsResult, offeringsResult] =
        await Promise.all([
          admin
            .from("workspace_onboarding")
            .select(
              "main_goal_preference,posting_frequency_preference,content_priority_preferences,primary_offer_preference,audience_focus_preference,visual_preference,notes_preference",
            )
            .eq("workspace_id", result.data.workspace_id)
            .maybeSingle(),
          admin
            .from("assets")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", result.data.workspace_id)
            .eq("brand_id", result.data.id)
            .eq("source", "UPLOAD")
            .in("type", ["REFERENCE_IMAGE", "PRODUCT_IMAGE"]),
          admin
            .from("products_services")
            .select("name")
            .eq("brand_id", result.data.id)
            .eq("is_active", true)
            .order("created_at", { ascending: true })
            .limit(8),
        ]);
      const { data: onboardingRow } = onboardingResult;
      onboardingPrefs = onboardingRow;
      // The interstitial describes only images the customer actually uploaded;
      // website imports and generated images must not be presented as theirs.
      uploadedPhotoCount = uploadedAssetsResult.count ?? 0;
      confirmedOfferings = (offeringsResult.data ?? [])
        .map((offering) => offering.name?.trim())
        .filter((name): name is string => Boolean(name));
    }

    if (step === "channels") {
      try {
        const { conversionFunnelEvents, recordConversionFunnelEvent } =
          await import("@/lib/onboarding/conversion/analytics");
        await recordConversionFunnelEvent(admin, {
          workspaceId: result.data.workspace_id,
          brandId: result.data.id,
          eventName: conversionFunnelEvents.CHANNELS_VIEWED,
        });
      } catch {
        // ignore
      }
    }
  }

  const starterPreviews: StarterPreview[] = starterPosts.map((post) => ({
    id: post.id,
    projectId: post.project_id,
    title: post.title,
    imageUrl: post.imageUrl,
    state: previewState(post),
  }));
  const generationActive =
    starterPreviews.some(
      (preview) => preview.state === "creating" || preview.state === "waiting",
    ) ||
    Boolean(
      contentPreview?.items.some(
        (item) =>
          item.access_state === "FREE_PREVIEW" &&
          item.project_status !== "READY" &&
          item.project_status !== "FAILED",
      ),
    );

  const brandDisplayName =
    brand && typeof brand.name === "string" ? brand.name : null;
  const shellBack =
    step === "intelligence" && brand
      ? `/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=review`
      : step === "photos" && brand
        ? `/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=intelligence`
        : step === "preferences" && brand
          ? `/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=photos`
          : step === "preview" && brand
            ? null
            : step === "mode" && brand
              ? `/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=channels`
              : null;

  return (
    <OnboardingShell
      step={step}
      businessName={brandDisplayName}
      backHref={shellBack}
      description={
        step === "workspace" && claimPrefill
          ? "We saved your website scan. Confirm the details below and continue."
          : undefined
      }
    >
      <GenerationRefresh active={generationActive} />

      {step === "workspace" && (
        <div className="text-center">
          <Card className="mt-1 p-5 text-left shadow-[0_12px_40px_rgba(35,31,49,.06)] sm:p-6">
            <form action={createWorkspaceAndBrand} className="grid gap-4">
              {params.returnTo && (
                <input type="hidden" name="returnTo" value={params.returnTo} />
              )}
              <OnboardingClaimField />
              {params.error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#C84B28]/25 bg-[#FFF3EF] px-4 py-3 text-sm font-medium text-[#B53D20]"
                >
                  {params.error}
                </div>
              )}
              {claimPrefill && (
                <div className="rounded-2xl border border-[#e5d9ee] bg-[#faf6ff] p-4 text-sm text-[#5a4a66]">
                  Website scan loaded
                  {claimPrefill.businessName
                    ? ` for ${claimPrefill.businessName}`
                    : ""}
                  . Confirm or edit anything that looks wrong.
                </div>
              )}
              <FormField label="Business name" htmlFor="businessName">
                <Input
                  id="businessName"
                  name="businessName"
                  required
                  autoFocus
                  defaultValue={claimPrefill?.businessName ?? ""}
                  placeholder="Canal Street Coffee"
                />
              </FormField>
              <FormField
                label="Website"
                htmlFor="websiteUrl"
                hint="We’ll use public information only"
              >
                <Input
                  id="websiteUrl"
                  name="websiteUrl"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  required
                  defaultValue={
                    claimPrefill?.websiteUrl?.replace(/^https?:\/\//, "") ?? ""
                  }
                  placeholder="example.com"
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label="Business category (optional)"
                  htmlFor="businessCategory"
                >
                  <Input
                    id="businessCategory"
                    name="businessCategory"
                    defaultValue={claimPrefill?.category ?? ""}
                    placeholder="Restaurant, SaaS, local service…"
                  />
                </FormField>
                <FormField label="Location (optional)" htmlFor="location">
                  <Input
                    id="location"
                    name="location"
                    placeholder="Manchester, UK"
                  />
                </FormField>
              </div>
              <details className="rounded-xl bg-[#f7f5f0] p-3.5 sm:p-4">
                <summary className="flex min-h-9 cursor-pointer items-center text-sm font-semibold sm:min-h-0">
                  Add public profiles (optional)
                </summary>
                <p className="mt-2 text-xs leading-5 text-[#777382]">
                  Just add your handle — we’ll build the profile link for you.
                </p>
                <div className="mt-3.5 grid gap-3 sm:mt-4 sm:grid-cols-2">
                  {publicProfileFields.map((profile) => (
                    <label key={profile.field} className="grid gap-1.5">
                      <span className="text-xs font-semibold text-[#5f5b55]">
                        {profile.label}
                      </span>
                      <div className="flex h-12 overflow-hidden rounded-xl border border-[#d9d7d0] bg-white focus-within:border-[#171716] focus-within:ring-2 focus-within:ring-[#171716]/10">
                        <span className="flex max-w-[46%] shrink-0 items-center truncate border-r border-[#e5e2da] bg-[#f7f5f0] px-2.5 text-[11px] text-[#77736b] sm:max-w-none sm:px-3 sm:text-xs">
                          {profile.prefix}
                        </span>
                        <Input
                          id={profile.field}
                          name={profile.field}
                          type="text"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          className="h-full min-w-0 rounded-none border-0 px-3 shadow-none focus:ring-0"
                          placeholder={profile.placeholder}
                        />
                      </div>
                    </label>
                  ))}
                </div>
              </details>
              <OnboardingSubmitButton
                label="Create my content"
                pendingLabel="Scanning your website…"
              />
            </form>
          </Card>
          <p className="mt-5 flex items-center justify-center gap-2 text-xs text-[#777382]">
            <LockKeyhole size={13} /> You review everything before anything is
            used.
          </p>
        </div>
      )}

      {step === "analyse" && brand && (
        <WebsiteAnalysisProgress
          action={analyseBrandWebsite.bind(null, String(brand.id))}
          brandId={String(brand.id)}
          failed={params.analysis === "failed"}
          reason={params.reason}
          returnTo={params.returnTo}
        />
      )}

      {step === "scan" &&
        brand &&
        params.runId &&
        isPostRegistrationOnboardingEnabled() &&
        (isFirecrawlBusinessScanEnabled() ||
          (isFastDeepBusinessScanEnabled() &&
            isOnboardingVisualScanEnabled())) && (
          <FastScanProgress
            runId={params.runId}
            brandId={String(brand.id)}
            returnTo={params.returnTo}
          />
        )}

      {step === "review" &&
        brand &&
        (isPostRegistrationOnboardingEnabled() ? (
          <CoreBusinessReview
            brand={brand}
            offerings={reviewOfferings}
            suggestedDescription={suggestedBusinessDescription}
            understanding={reviewUnderstanding}
            errorMessage={params.profile === "invalid" ? params.reason : null}
            returnTo={params.returnTo}
            runId={params.runId}
          />
        ) : (
          <div className="mx-auto max-w-3xl">
            <div className="text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#eaf7ee] text-[#2f7046]">
                <Check size={25} />
              </span>
              <p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
                Brand profile ready
              </p>
              <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
                Does this sound like your business?
              </h1>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
                Make any quick corrections. The deeper brand details remain
                saved in Brand settings for later.
              </p>
            </div>

            <Card className="mt-8 p-6 sm:p-8">
              {params.analysis === "partial" && (
                <p className="mb-6 rounded-xl bg-[#fff8e7] px-4 py-3 text-sm font-medium text-[#8a6417]">
                  We found useful website details, but a few fields still need
                  your confirmation.
                </p>
              )}
              {params.profile === "invalid" && (
                <p
                  role="alert"
                  className="mb-6 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
                >
                  {params.reason || "Review the highlighted brand details."}
                </p>
              )}
              <form action={saveBrandProfile} className="grid gap-6">
                <input type="hidden" name="brandId" value={String(brand.id)} />
                <input
                  type="hidden"
                  name="websiteUrl"
                  value={String(brand.website_url || "")}
                />
                <input
                  type="hidden"
                  name="industry"
                  value={String(brand.industry || "")}
                />
                <input
                  type="hidden"
                  name="detailedDescription"
                  value={String(brand.detailed_description || "")}
                />
                <input
                  type="hidden"
                  name="defaultCallToAction"
                  value={String(brand.default_call_to_action || "Learn more")}
                />
                <input
                  type="hidden"
                  name="brandGuidelines"
                  value={String(brand.brand_guidelines || "")}
                />
                <input type="hidden" name="requiredPhrases" value="" />
                <input type="hidden" name="prohibitedWords" value="" />

                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Business name" htmlFor="name">
                    <Input
                      id="name"
                      name="name"
                      required
                      defaultValue={String(brand.name || "")}
                    />
                  </FormField>
                  <FormField label="Brand voice" htmlFor="brandVoice">
                    <select
                      id="brandVoice"
                      name="brandVoice"
                      required
                      defaultValue={String(brand.brand_voice || "Friendly")}
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 text-base sm:text-[15px]"
                    >
                      {voices.map((voice) => (
                        <option key={voice}>{voice}</option>
                      ))}
                    </select>
                  </FormField>
                </div>

                <FormField
                  label="What the business does"
                  htmlFor="shortDescription"
                >
                  <Textarea
                    id="shortDescription"
                    name="shortDescription"
                    required
                    maxLength={240}
                    defaultValue={String(brand.short_description || "")}
                  />
                </FormField>

                <FormField label="Ideal customers" htmlFor="targetAudience">
                  <Textarea
                    id="targetAudience"
                    name="targetAudience"
                    required
                    maxLength={600}
                    defaultValue={String(brand.target_audience || "")}
                  />
                </FormField>

                <div className="grid gap-5 sm:grid-cols-[1fr_auto]">
                  <FormField label="Visual direction" htmlFor="visualStyle">
                    <select
                      id="visualStyle"
                      name="visualStyle"
                      required
                      defaultValue={String(
                        brand.visual_style || "Clean and minimal",
                      )}
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 text-base sm:text-[15px]"
                    >
                      {styles.map((style) => (
                        <option key={style}>{style}</option>
                      ))}
                    </select>
                  </FormField>
                  <div>
                    <p className="mb-2 text-sm font-semibold">Brand colours</p>
                    <div className="flex gap-2">
                      {[
                        [
                          "primaryColour",
                          String(brand.primary_colour || "#6F4E37"),
                        ],
                        [
                          "secondaryColour",
                          String(brand.secondary_colour || "#F4E7D3"),
                        ],
                        [
                          "accentColour",
                          String(brand.accent_colour || "#FF5C35"),
                        ],
                      ].map(([name, value]) => (
                        <input
                          key={name}
                          aria-label={name}
                          className="h-12 w-14 rounded-xl border border-[#d9d7d0] bg-white p-1"
                          type="color"
                          name={name}
                          defaultValue={value}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <OnboardingSubmitButton
                  label="Confirm and continue"
                  pendingLabel="Saving your business…"
                />
              </form>
            </Card>
          </div>
        ))}

      {step === "photos" && brand && (
        <OnboardingPhotosStep
          brandId={String(brand.id)}
          returnTo={params.returnTo}
          runId={params.runId}
          nextStep="preferences"
          existingCount={uploadedPhotoCount}
        />
      )}

      {step === "intelligence" && brand && intelligence && (
        <BrandIntelligenceReveal
          brandId={String(brand.id)}
          runId={params.runId}
          returnTo={params.returnTo}
          businessName={String(brand.name ?? "your business")}
          offerings={intelligence.offerings}
          websiteAssetCount={intelligence.websiteAssetCount}
          hasInstagram={intelligence.hasInstagram}
          visualStyle={
            typeof brand.visual_style === "string" ? brand.visual_style : null
          }
        />
      )}

      {step === "preferences" && brand && (
        <PersonalisationPreferences
          brandId={String(brand.id)}
          brand={{
            name: typeof brand.name === "string" ? brand.name : null,
            industry:
              typeof brand.industry === "string" ? brand.industry : null,
            primaryColour:
              typeof brand.primary_colour === "string"
                ? brand.primary_colour
                : null,
            secondaryColour:
              typeof brand.secondary_colour === "string"
                ? brand.secondary_colour
                : null,
            accentColour:
              typeof brand.accent_colour === "string"
                ? brand.accent_colour
                : null,
            headingFont:
              typeof brand.heading_font === "string"
                ? brand.heading_font
                : null,
            bodyFont:
              typeof brand.body_font === "string" ? brand.body_font : null,
            visualStyle:
              typeof brand.visual_style === "string"
                ? brand.visual_style
                : null,
          }}
          returnTo={params.returnTo}
          runId={params.runId}
          uploadedPhotoCount={uploadedPhotoCount}
          offerings={confirmedOfferings}
          errorMessage={params.reason ?? null}
          defaults={{
            mainGoal: onboardingPrefs?.main_goal_preference,
            primaryOffer: onboardingPrefs?.primary_offer_preference,
            audienceFocus: onboardingPrefs?.audience_focus_preference,
            visualPreference: onboardingPrefs?.visual_preference,
            brandVoice:
              typeof brand.brand_voice === "string" ? brand.brand_voice : null,
            notes: onboardingPrefs?.notes_preference,
          }}
        />
      )}

      {step === "creating" && brand && (
        <ProgressiveDiscoveries
          brandId={String(brand.id)}
          brand={{
            name: typeof brand.name === "string" ? brand.name : null,
            industry:
              typeof brand.industry === "string" ? brand.industry : null,
            primaryColour:
              typeof brand.primary_colour === "string"
                ? brand.primary_colour
                : null,
            secondaryColour:
              typeof brand.secondary_colour === "string"
                ? brand.secondary_colour
                : null,
            accentColour:
              typeof brand.accent_colour === "string"
                ? brand.accent_colour
                : null,
            headingFont:
              typeof brand.heading_font === "string"
                ? brand.heading_font
                : null,
            bodyFont:
              typeof brand.body_font === "string" ? brand.body_font : null,
            visualStyle:
              typeof brand.visual_style === "string"
                ? brand.visual_style
                : null,
          }}
          runId={params.runId}
          returnTo={params.returnTo}
          continueHref={`/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=preview${params.returnTo ? `&returnTo=${encodeURIComponent(params.returnTo)}` : ""}`}
        />
      )}

      {step === "generate" && brand && (
        <StarterContentProgress
          action={createStarterPosts.bind(null, String(brand.id))}
          brandId={String(brand.id)}
          previews={starterPreviews}
          started={
            params.generation === "started" || starterPreviews.length > 0
          }
        />
      )}

      {step === "preview" && brand && (
        <ContentPreview
          brandId={String(brand.id)}
          brandName={
            typeof brand.name === "string"
              ? brand.name
              : String(brand.name ?? "")
          }
          brandSummary={{
            industry:
              typeof brand.industry === "string" ? brand.industry : null,
            shortDescription:
              typeof brand.short_description === "string"
                ? brand.short_description
                : null,
            websiteUrl:
              typeof brand.website_url === "string" ? brand.website_url : null,
            primaryColour:
              typeof brand.primary_colour === "string"
                ? brand.primary_colour
                : null,
            accentColour:
              typeof brand.accent_colour === "string"
                ? brand.accent_colour
                : null,
            offerings: reviewOfferings.map((item) => item.name),
          }}
          preview={contentPreview}
          plannedIdeaCount={plannedIdeaCount}
        />
      )}

      {step === "channels" && brand && (
        <div>
          <div className="grid gap-3">
            {channelOptions.map(
              ({ provider, slug, query, label, detail, Icon }) => {
                const active = connections.find(
                  (connection) =>
                    connection.provider === provider &&
                    connection.status === "ACTIVE",
                );
                const result = params[query];
                return (
                  <div
                    key={provider}
                    className="flex flex-col gap-3.5 rounded-2xl border border-[#e4e0e7] bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:p-5"
                  >
                    <div className="flex items-center gap-3.5 sm:gap-4">
                      <ConnectedAccountAvatar
                        accountName={active?.account_name}
                        metadata={active?.metadata}
                        fallback={<Icon size={21} />}
                        className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f5f2f7] text-[#332e38]"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold">{label}</p>
                        <p className="mt-1 text-xs text-[#777382]">{detail}</p>
                        {result === "configuration" && (
                          <p className="mt-1 text-xs font-semibold text-[#a34831]">
                            Auth configuration required
                          </p>
                        )}
                        {result &&
                          !["active", "configuration"].includes(result) && (
                            <p className="mt-1 text-xs font-semibold text-[#a34831]">
                              Connection failed. Please try again.
                            </p>
                          )}
                      </div>
                    </div>
                    {active ? (
                      <span className="inline-flex items-center gap-2 self-start rounded-full bg-[#eaf7ee] px-3 py-2 text-xs font-bold text-[#2f7046] sm:self-auto">
                        <CheckCircle2 size={15} />
                        {active.account_name
                          ? `@${active.account_name.replace(/^@/, "")}`
                          : "Connected"}
                      </span>
                    ) : (
                      <form
                        action={`/app/settings/connections/${slug}/start?returnTo=onboarding&brandId=${encodeURIComponent(String(brand.id))}&workspaceId=${encodeURIComponent(String(brand.workspace_id))}`}
                        method="post"
                        className="w-full sm:w-auto"
                      >
                        <ConnectChannelButton
                          label={`Connect ${label}`}
                          loadingLabel={`Connecting ${label}…`}
                        />
                      </form>
                    )}
                  </div>
                );
              },
            )}
          </div>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
            <Link
              href={`/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=mode`}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#201f29] px-6 font-semibold text-white sm:w-auto"
            >
              Choose automation mode <ArrowRight size={17} />
            </Link>
            <span className="text-center text-xs text-[#777382]">
              You can add or change accounts later.
            </span>
          </div>
        </div>
      )}

      {step === "mode" && brand && (
        <div>
          <Card className="p-4 shadow-[0_12px_40px_rgba(35,31,49,.06)] sm:p-8">
            {params.reason ? (
              <p
                role="alert"
                className="mb-5 rounded-2xl border border-[#f4c5b8] bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
              >
                {params.reason}
              </p>
            ) : null}
            <form
              action={confirmBrand.bind(null, String(brand.id))}
              className="grid gap-5 sm:gap-6"
            >
              <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4">
                <label className="cursor-pointer rounded-2xl border border-[#d9d7d0] bg-white p-4 has-[:checked]:border-[#ff5c35] has-[:checked]:ring-2 has-[:checked]:ring-[#ff5c35]/15 sm:p-5">
                  <input
                    className="size-4 accent-[#ff5c35]"
                    type="radio"
                    name="autopilotEnabled"
                    value="false"
                    defaultChecked
                  />
                  <strong className="mt-3 block text-base sm:mt-4 sm:text-lg">
                    Review first
                  </strong>
                  <span className="mt-1.5 block text-sm leading-6 text-[#6c6962] sm:mt-2">
                    BrandForge creates the posts. You approve and schedule each
                    one.
                  </span>
                </label>
                <label className="cursor-pointer rounded-2xl border border-[#d9d7d0] bg-white p-4 has-[:checked]:border-[#ff5c35] has-[:checked]:ring-2 has-[:checked]:ring-[#ff5c35]/15 sm:p-5">
                  <input
                    className="size-4 accent-[#ff5c35]"
                    type="radio"
                    name="autopilotEnabled"
                    value="true"
                  />
                  <strong className="mt-3 flex items-center gap-2 text-base sm:mt-4 sm:text-lg">
                    <Zap size={18} className="text-[#ff5c35]" /> Autopilot
                  </strong>
                  <span className="mt-1.5 block text-sm leading-6 text-[#6c6962] sm:mt-2">
                    BrandForge keeps your content calendar filled automatically.
                  </span>
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
                <FormField label="Posts per week" htmlFor="postsPerWeek">
                  <select
                    id="postsPerWeek"
                    name="postsPerWeek"
                    defaultValue="3"
                    className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 text-base sm:text-[15px]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                      <option key={count} value={count}>
                        {count}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Preferred time" htmlFor="defaultPostTime">
                  <Input
                    id="defaultPostTime"
                    name="defaultPostTime"
                    type="time"
                    defaultValue="09:00"
                  />
                </FormField>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-[#f7f5f9] p-4 text-sm">
                <input
                  className="mt-0.5 size-4 shrink-0 accent-[#ff5c35]"
                  type="checkbox"
                  name="approvalRequired"
                  defaultChecked
                />
                <span>
                  <strong className="block">
                    Require approval before publishing
                  </strong>
                  <span className="mt-1 block text-[#6c6962]">
                    Recommended while BrandForge learns what performs best for
                    you.
                  </span>
                </span>
              </label>

              <OnboardingSubmitButton
                label="Finish setup"
                pendingLabel="Finishing your setup…"
              />
            </form>
          </Card>
        </div>
      )}

      {step !== "workspace" &&
        (!brand ||
          (step === "scan" &&
            (!params.runId ||
              !isPostRegistrationOnboardingEnabled() ||
              (!isFirecrawlBusinessScanEnabled() &&
                !(
                  isFastDeepBusinessScanEnabled() &&
                  isOnboardingVisualScanEnabled()
                )))) ||
          ![
            "analyse",
            "scan",
            "review",
            "photos",
            "intelligence",
            "preferences",
            "creating",
            "generate",
            "preview",
            "channels",
            "mode",
          ].includes(step)) && (
          <Card className="mx-auto max-w-lg p-6 text-center shadow-[0_12px_40px_rgba(35,31,49,.06)] sm:p-8">
            <h2 className="text-xl font-semibold tracking-[-.035em] text-[#171716]">
              Let&apos;s get you back on track
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#6c6962]">
              This setup link is missing some context. Continue from your saved
              business details below.
            </p>
            <div className="mt-6 flex justify-center">
              <Link
                href={
                  brand
                    ? `/app/onboarding?brandId=${encodeURIComponent(String(brand.id))}&step=review${params.returnTo ? `&returnTo=${encodeURIComponent(params.returnTo)}` : ""}`
                    : "/app/onboarding"
                }
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-6 text-sm font-semibold text-white"
              >
                {brand ? "Continue to review" : "Return to setup"}{" "}
                <ArrowRight size={16} />
              </Link>
            </div>
          </Card>
        )}
    </OnboardingShell>
  );
}
