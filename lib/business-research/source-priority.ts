export const sourcePriorities = {
  CUSTOMER_CONFIRMED: 1,
  CONNECTED_OFFICIAL_API: 2,
  WEBSITE: 3,
  GOOGLE_BUSINESS_PROFILE: 4,
  CONFIRMED_PUBLIC_SOCIAL: 5,
  SEARCH_RESULT: 6,
  AI_INFERENCE: 7,
} as const;

export type BusinessFactSourceType = keyof typeof sourcePriorities;

export function shouldReplaceBusinessFact(input: {
  current: BusinessFactSourceType;
  proposed: BusinessFactSourceType;
}) {
  return sourcePriorities[input.proposed] < sourcePriorities[input.current];
}
