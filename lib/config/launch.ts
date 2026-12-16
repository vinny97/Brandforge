export const launchConfig = {
  /** Toggle to show/hide the top announcement banner. */
  enabled: true,
  ctaPath: "/signup?plan=STARTER&billing=monthly",
  banner: {
    eyebrow: "Founding Rate",
    message:
      "Starter locked at £11.99/mo for life for early customers — preview your brand free.",
    shortMessage: "Starter locked at £11.99/mo for life.",
    ctaLabel: "Claim £11.99/mo",
  },
} as const;
