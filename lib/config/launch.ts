export const launchConfig = {
  /** Toggle to hide the pre-launch banner once public launch is complete. */
  enabled: true,
  /** Target public launch timestamp (2 weeks from 15 Dec 2026, 09:00 UK/UTC). */
  launchDateIso: "2026-12-29T09:00:00Z",
  launchDateLabel: "29 December 2026",
  launchWindowLabel: "Launching in 2 weeks",
  waitlistPath: "/waitlist",
  banner: {
    eyebrow: "Launching in 2 weeks",
    message:
      "Join the waitlist for 24-hour early access & 40% off for life as a Founding Member.",
    shortMessage: "Early access & 40% off for life.",
    ctaLabel: "Join waitlist",
  },
  foundingOffer: {
    badge: "Founding Member Offer",
    headline: "40% off for life for our first 50 founders",
    spotsTotal: 50,
    perks: [
      {
        title: "24-hour early access",
        description:
          "Get invited a full day before public launch so you can claim a Founding Member spot first.",
      },
      {
        title: "40% off for life",
        description:
          "Lock in Founding Member pricing on Starter or Growth for as long as you keep your plan.",
      },
      {
        title: "2 free sample posts on launch day",
        description:
          "Share your website when you join and we'll have your first branded posts ready to review.",
      },
      {
        title: "Direct roadmap input",
        description:
          "Help shape the platforms, formats and workflows we ship next for independent businesses.",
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
