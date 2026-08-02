export const TEMPLATE_FAMILIES = [
  "before_after",
  "product_showcase",
  "product_benefits",
  "comparison",
  "testimonial_review",
  "offer_sale",
  "educational_checklist",
  "service_spotlight",
  "completed_job",
  "screenshot_walkthrough",
  "typography_insight",
  "team_founder",
  "announcement_update",
  "menu_or_product_feature",
  "transformation",
] as const;

export type TemplateFamilyKey = (typeof TEMPLATE_FAMILIES)[number];

export const templateFamilyLabels: Record<TemplateFamilyKey, string> = {
  before_after: "Before and after",
  product_showcase: "Product showcase",
  product_benefits: "Product benefits",
  comparison: "Comparison",
  testimonial_review: "Testimonial or review",
  offer_sale: "Offer or sale",
  educational_checklist: "Educational checklist",
  service_spotlight: "Service spotlight",
  completed_job: "Completed job",
  screenshot_walkthrough: "Screenshot walkthrough",
  typography_insight: "Typography insight",
  team_founder: "Team or founder",
  announcement_update: "Announcement or update",
  menu_or_product_feature: "Menu or product feature",
  transformation: "Transformation",
};
