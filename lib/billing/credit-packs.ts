export const CREDIT_PACKS = {
  CREDITS_50: {
    name: "50 Credit Pack",
    credits: 50,
    pricePence: 499,
    priceDisplay: "£4.99",
  },
  CREDITS_200: {
    name: "200 Credit Pack",
    credits: 200,
    pricePence: 1_499,
    priceDisplay: "£14.99",
  },
  CREDITS_500: {
    name: "500 Credit Pack",
    credits: 500,
    pricePence: 2_999,
    priceDisplay: "£29.99",
  },
} as const;

export type CreditPackKey = keyof typeof CREDIT_PACKS;

export function isCreditPackKey(value: unknown): value is CreditPackKey {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(CREDIT_PACKS, value)
  );
}
