export const businessModels = [
  "saas",
  "ecommerce",
  "local_service",
  "professional_service",
  "hospitality",
  "health_wellness",
  "agency",
  "creator",
  "retail",
  "marketplace",
  "subscription",
  "other",
] as const;

export type BusinessModel = (typeof businessModels)[number];

export const businessCharacteristics = [
  "local",
  "online",
  "physical_location",
  "mobile_service",
  "appointment_based",
  "emergency_service",
  "subscription",
  "one_time_purchase",
  "repeat_purchase",
  "high_consideration",
  "low_consideration",
  "visual_product",
  "visual_transformation",
  "expertise_led",
  "founder_led",
  "team_led",
  "seasonal",
  "event_driven",
  "inventory_driven",
  "promotion_sensitive",
  "trust_sensitive",
  "location_sensitive",
  "regulated",
  "business_to_business",
  "business_to_consumer",
] as const;

export type BusinessCharacteristic = (typeof businessCharacteristics)[number];

export const classificationSources = [
  "WEBSITE_SCAN",
  "ONBOARDING_INPUT",
  "CUSTOMER_CONFIRMED",
  "ADMIN_OVERRIDE",
  "MANUAL",
] as const;
export type ClassificationSource = (typeof classificationSources)[number];

export type ClassificationEvidence = {
  url: string;
  label: string;
};

export type BusinessClassification = {
  id?: string;
  workspaceId: string;
  brandId: string;
  businessModel: BusinessModel;
  businessModelConfidence: number;
  industry: string | null;
  industryConfidence: number | null;
  characteristics: BusinessCharacteristic[];
  classificationSource: ClassificationSource;
  reasoningSummary: string;
  sourceEvidence: ClassificationEvidence[];
  customerConfirmed: boolean;
  confirmedAt: string | null;
  confirmedByUserId: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ClassificationInput = Pick<
  BusinessClassification,
  | "businessModel"
  | "businessModelConfidence"
  | "industry"
  | "industryConfidence"
  | "characteristics"
  | "classificationSource"
  | "reasoningSummary"
  | "sourceEvidence"
>;
