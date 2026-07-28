export type ChannelPlan = {
  strategy: string;
  examples: string[];
  footer: string;
  /** Local asset paths relative to public/, created before the video render. */
  assets?: string[];
};

export type BrandForgeLaunchProps = {
  businessGoal: string;
  companyName: string;
  website: string;
  headline: string;
  subheadline: string;
  cta: string;
  primaryColor: string;
  backgroundColor: string;
  tiktok: ChannelPlan;
  instagram: ChannelPlan;
  x: ChannelPlan;
  musicUrl?: string | null;
  voiceoverUrl?: string | null;
  musicVolume?: number;
  voiceoverVolume?: number;
};
