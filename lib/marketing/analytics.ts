type TrackPayload = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    umami?: {
      track: (event: string, data?: TrackPayload) => void;
    };
  }
}

export function trackMarketingEvent(
  event: string,
  data?: TrackPayload,
): void {
  if (typeof window === "undefined") return;
  try {
    window.umami?.track(event, data);
  } catch {
    // Analytics must never break conversion flows.
  }
}

export const marketingEvents = {
  heroCtaClick: "marketing_hero_cta_click",
  websiteSubmit: "marketing_website_submit",
  websiteSubmitSuccess: "marketing_website_submit_success",
  websiteSubmitError: "marketing_website_submit_error",
  finalCtaClick: "marketing_final_cta_click",
  platformPageCta: "marketing_platform_page_cta",
  howItWorksCta: "marketing_how_it_works_cta",
  solutionPageCta: "marketing_solution_page_cta",
  navTrialClick: "marketing_nav_trial_click",
  navLoginClick: "marketing_nav_login_click",
  pricingClick: "marketing_pricing_click",
  platformCardClick: "marketing_platform_card_click",
  launchBannerClick: "marketing_launch_banner_click",
  waitlistSubmit: "marketing_waitlist_submit",
  waitlistSubmitSuccess: "marketing_waitlist_submit_success",
  waitlistSubmitError: "marketing_waitlist_submit_error",
} as const;
