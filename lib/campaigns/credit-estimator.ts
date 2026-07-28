import { creditCost, type CreditAction } from "@/lib/billing/credit-costs";
import {
  getFormatCapability,
  type CampaignFormat,
  type SocialProvider,
} from "@/lib/social/capabilities";

const WEEKS_PER_MONTH = 4.345;

export type CampaignCreditChannel = {
  provider: SocialProvider;
  format: CampaignFormat;
  postsPerWeek: number;
};

function creditActionFor(
  provider: SocialProvider,
  format: CampaignFormat,
): CreditAction | null {
  return getFormatCapability(provider, format).generationCreditAction ?? null;
}

export function estimateCampaignCredits(input: {
  channels: CampaignCreditChannel[];
  currentBalance: number;
  monthlyCreditCap?: number | null;
}) {
  const channels = input.channels.map((channel) => {
    const action = creditActionFor(channel.provider, channel.format);
    const creditsPerItem = action ? creditCost(action) : 0;
    const weeklyCredits = creditsPerItem * channel.postsPerWeek;
    return {
      ...channel,
      action,
      creditsPerItem,
      weeklyCredits,
      monthlyCredits: Math.ceil(weeklyCredits * WEEKS_PER_MONTH),
      isPriced: Boolean(action),
    };
  });
  const weeklyCredits = channels.reduce(
    (total, channel) => total + channel.weeklyCredits,
    0,
  );
  const monthlyCredits = channels.reduce(
    (total, channel) => total + channel.monthlyCredits,
    0,
  );
  const cap = input.monthlyCreditCap ?? null;
  return {
    channels,
    weeklyCredits,
    monthlyCredits,
    currentBalance: input.currentBalance,
    remainingAfterEstimate: input.currentBalance - monthlyCredits,
    monthlyCreditCap: cap,
    fitsBalance: monthlyCredits <= input.currentBalance,
    fitsCampaignCap: cap === null || monthlyCredits <= cap,
    unpricedChannels: channels.filter((channel) => !channel.isPriced),
  };
}
