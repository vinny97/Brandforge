export const launchConfig = {
  /** Toggle to show/hide the top announcement banner. */
  enabled: true,
  /** Target public launch timestamp (kept for countdown helper compatibility). */
  launchDateIso: "2026-12-16T09:00:00Z",
  launchDateLabel: "Live now",
  launchWindowLabel: "Founding rate live now",
  waitlistPath: "/signup?plan=STARTER&billing=monthly",
  banner: {
    eyebrow: "Founding Rate",
    message:
      "Starter locked at £11.99/mo for life for early customers — preview your brand free.",
    shortMessage: "Starter locked at £11.99/mo for life.",
    ctaLabel: "Claim £11.99/mo",
  },
  foundingOffer: {
    badge: "Founding Rate · Live Now",
    headline: "Starter locked at £11.99/mo for life",
    spotsTotal: 50,
    perks: [
      {
        title: "Starter locked at £11.99/mo for life",
        description:
          "Early customers who subscribe to Starter keep the £11.99/month (or £115.10/year) rate for as long as their subscription stays active.",
      },
      {
        title: "Instant website preview",
        description:
          "Enter your website to see your brand profile and 2 sample posts before you pay.",
      },
      {
        title: "100 AI credits every month",
        description:
          "Create, edit, schedule and publish across Instagram and TikTok with full approval controls.",
      },
      {
        title: "Direct founder support",
        description:
          "Get hands-on onboarding help and shape the workflows we ship next for independent businesses.",
      },
    ],
  },
} as const;

export type LaunchCountdown = {
  days: number;
  hours: number;
  minutes: number;
  isLaunched: boolean;
};

export function getLaunchCountdown(now: Date = new Date()): LaunchCountdown {
  const targetMs = Date.parse(launchConfig.launchDateIso);
  const diffMs = targetMs - now.getTime();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return { days: 0, hours: 0, minutes: 0, isLaunched: true };
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return { days, hours, minutes, isLaunched: false };
}
