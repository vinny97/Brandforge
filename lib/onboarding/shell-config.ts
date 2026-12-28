/**
 * Customer-facing onboarding progress (not every internal technical step).
 */

export type OnboardingShellWidth = "form" | "review" | "preview" | "wide";

export type OnboardingPhase = "prepay" | "postpay";

export const PREPAY_PROGRESS = [
  { id: "business", label: "Business" },
  { id: "review", label: "Review" },
  { id: "photos", label: "Photos" },
  { id: "preferences", label: "Preferences" },
  { id: "creating", label: "Creating" },
  { id: "preview", label: "Preview" },
] as const;

export const POSTPAY_PROGRESS = [
  { id: "connect", label: "Connect" },
  { id: "automation", label: "Automation" },
  { id: "done", label: "Done" },
] as const;

export type OnboardingStepMeta = {
  phase: OnboardingPhase;
  /** Index into PREPAY_PROGRESS or POSTPAY_PROGRESS (0-based). */
  progressIndex: number;
  stepLabel: string;
  title: string;
  description: string;
  width: OnboardingShellWidth;
  /** Hide the default header when the step renders its own (e.g. creating). */
  hideHeader?: boolean;
  /** Use compact chrome + vertical centring (scan / creating). */
  loadingStep?: boolean;
};

const stepMeta: Record<string, OnboardingStepMeta> = {
  workspace: {
    phase: "prepay",
    progressIndex: 0,
    stepLabel: "Business",
    title: "Let BrandForge learn your business",
    description:
      "Add your website and we’ll prepare content from your products, services and brand.",
    width: "form",
  },
  analyse: {
    phase: "prepay",
    progressIndex: 0,
    stepLabel: "Business",
    title: "Learning your business",
    description: "Finding the details needed to create useful content.",
    width: "form",
    hideHeader: true,
    loadingStep: true,
  },
  scan: {
    phase: "prepay",
    progressIndex: 0,
    stepLabel: "Business",
    title: "Learning your business",
    description: "Finding the details needed to create useful content.",
    width: "form",
    hideHeader: true,
    loadingStep: true,
  },
  review: {
    phase: "prepay",
    progressIndex: 1,
    stepLabel: "Review",
    title: "Review what we found",
    description: "Confirm the details we’ll use for your first content.",
    width: "review",
  },
  intelligence: {
    phase: "prepay",
    progressIndex: 1,
    stepLabel: "Review",
    title: "We’re already building your marketing brain",
    description: "Here’s what we found before you add your visuals.",
    width: "review",
    hideHeader: true,
  },
  photos: {
    phase: "prepay",
    progressIndex: 2,
    stepLabel: "Photos",
    title: "Choose images that represent you",
    description: "We’ll use these in your preview posts.",
    width: "review",
  },
  preferences: {
    phase: "prepay",
    progressIndex: 3,
    stepLabel: "Preferences",
    title: "What should your content focus on?",
    description: "A few choices help posts feel right for your brand.",
    width: "review",
  },
  creating: {
    phase: "prepay",
    progressIndex: 4,
    stepLabel: "Creating",
    title: "Creating your first posts",
    description: "Using your website, brand and content goals.",
    width: "preview",
    hideHeader: true,
    loadingStep: true,
  },
  generate: {
    phase: "prepay",
    progressIndex: 4,
    stepLabel: "Creating",
    title: "Creating your first posts",
    description: "Preparing your free previews.",
    width: "preview",
    hideHeader: true,
    loadingStep: true,
  },
  preview: {
    phase: "prepay",
    progressIndex: 5,
    stepLabel: "Preview",
    title: "Your first posts are ready",
    description: "Created from your website, brand and content goals.",
    width: "preview",
    hideHeader: true,
  },
  channels: {
    phase: "postpay",
    progressIndex: 0,
    stepLabel: "Connect",
    title: "Where should your content go?",
    description:
      "Connect once, then approve and schedule from BrandForge.",
    width: "review",
  },
  mode: {
    phase: "postpay",
    progressIndex: 1,
    stepLabel: "Automation",
    title: "How hands-off should BrandForge be?",
    description:
      "Start with review, or let Autopilot keep the calendar filled.",
    width: "form",
  },
  competitors: {
    phase: "prepay",
    progressIndex: 3,
    stepLabel: "Optional",
    title: "Competitors",
    description: "Optional competitive context for your plan.",
    width: "review",
  },
};

export function getOnboardingStepMeta(step: string): OnboardingStepMeta {
  return (
    stepMeta[step] ?? {
      phase: "prepay",
      progressIndex: 0,
      stepLabel: "Onboarding",
      title: "Set up BrandForge",
      description: "A few steps and you’ll see content made for your brand.",
      width: "form",
    }
  );
}

export function shellMaxWidthClass(width: OnboardingShellWidth): string {
  switch (width) {
    case "form":
      return "max-w-[42rem]"; // 672px
    case "review":
      return "max-w-5xl"; // 1024px — fits 2-column layouts above the fold on desktop
    case "preview":
      return "max-w-[70rem]"; // 1120px
    case "wide":
      return "max-w-5xl";
    default:
      return "max-w-[42rem]";
  }
}
