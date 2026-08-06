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
};

const stepMeta: Record<string, OnboardingStepMeta> = {
  workspace: {
    phase: "prepay",
    progressIndex: 0,
    stepLabel: "Step 1 of 6",
    title: "Let BrandForge learn your business",
    description:
      "Enter your website and we’ll create your first social content from your products, services and brand.",
    width: "form",
  },
  analyse: {
    phase: "prepay",
    progressIndex: 0,
    stepLabel: "Step 1 of 6",
    title: "We’re learning about your business",
    description:
      "Reading your public website to build a useful brand profile.",
    width: "form",
    hideHeader: true,
  },
  scan: {
    phase: "prepay",
    progressIndex: 0,
    stepLabel: "Step 1 of 6",
    title: "We’re learning about your business",
    description:
      "Reading your public website to build a useful brand profile.",
    width: "form",
    hideHeader: true,
  },
  review: {
    phase: "prepay",
    progressIndex: 1,
    stepLabel: "Step 2 of 6",
    title: "Review what we found",
    description:
      "Confirm the key details below. We’ll use them to create your first content.",
    width: "review",
  },
  photos: {
    phase: "prepay",
    progressIndex: 2,
    stepLabel: "Step 3 of 6",
    title: "Choose images that represent you",
    description:
      "Pick the photos that best show your business. We’ll use them in your preview posts.",
    width: "review",
  },
  preferences: {
    phase: "prepay",
    progressIndex: 3,
    stepLabel: "Step 4 of 6",
    title: "What should your content focus on?",
    description:
      "A few choices help BrandForge write posts that feel right for you.",
    width: "form",
  },
  creating: {
    phase: "prepay",
    progressIndex: 4,
    stepLabel: "Step 5 of 6",
    title: "We’re creating your first posts",
    description:
      "Using your business details, selected images and visual style.",
    width: "preview",
    hideHeader: true,
  },
  generate: {
    phase: "prepay",
    progressIndex: 4,
    stepLabel: "Step 5 of 6",
    title: "We’re creating your first posts",
    description: "Preparing your free previews.",
    width: "preview",
    hideHeader: true,
  },
  preview: {
    phase: "prepay",
    progressIndex: 5,
    stepLabel: "Step 6 of 6",
    title: "Your first posts are ready",
    description:
      "Created from your website, business details and visual style.",
    width: "preview",
    hideHeader: true,
  },
  channels: {
    phase: "postpay",
    progressIndex: 0,
    stepLabel: "Connect channels",
    title: "Where should your content go?",
    description:
      "Connect once, then approve and schedule from BrandForge. You can change this later.",
    width: "review",
  },
  mode: {
    phase: "postpay",
    progressIndex: 1,
    stepLabel: "Automation",
    title: "How hands-off should BrandForge be?",
    description:
      "Start safely with review, or let Autopilot keep the calendar filled. Change this anytime.",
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
      return "max-w-[40rem]"; // 640px
    case "review":
      return "max-w-[47.5rem]"; // 760px
    case "preview":
      return "max-w-[70rem]"; // 1120px
    case "wide":
      return "max-w-5xl";
    default:
      return "max-w-[40rem]";
  }
}
