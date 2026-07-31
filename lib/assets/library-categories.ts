export const brandAssetLibraryCategories = [
  {
    value: "PRODUCTS",
    label: "Products",
    description:
      "Show BrandForge what you sell so promotions can feature the real thing.",
  },
  {
    value: "PEOPLE",
    label: "People",
    description:
      "Add founder and team photos that help customers recognise the people behind the brand.",
  },
  {
    value: "LIFESTYLE",
    label: "Lifestyle",
    description:
      "Share customers, locations and real-world moments that capture your brand in action.",
  },
  {
    value: "CULTURE",
    label: "Culture",
    description:
      "Keep useful behind-the-scenes moments and workplace imagery in your creative toolkit.",
  },
  {
    value: "ADDITIONAL",
    label: "Additional",
    description:
      "Add any other approved visuals that help BrandForge understand and represent your business.",
  },
] as const;

export type BrandAssetLibraryCategory =
  (typeof brandAssetLibraryCategories)[number]["value"];

const categoryValues = new Set<string>(
  brandAssetLibraryCategories.map((category) => category.value),
);

export function isBrandAssetLibraryCategory(
  value: string,
): value is BrandAssetLibraryCategory {
  return categoryValues.has(value);
}

export function brandAssetLibraryCategoryFromAsset(asset: {
  type: string;
  subject_tags?: string[] | null;
  metadata?: unknown;
}): BrandAssetLibraryCategory {
  const metadata =
    asset.metadata && typeof asset.metadata === "object"
      ? (asset.metadata as Record<string, unknown>)
      : {};
  const storedCategory = String(metadata.libraryCategory ?? "").toUpperCase();
  if (isBrandAssetLibraryCategory(storedCategory)) return storedCategory;
  if (asset.type === "PRODUCT_IMAGE") return "PRODUCTS";
  const tags = new Set(
    (asset.subject_tags ?? []).map((tag) => tag.trim().toUpperCase()),
  );
  for (const category of brandAssetLibraryCategories)
    if (tags.has(category.value) || tags.has(category.value.replace(/S$/, "")))
      return category.value;
  return "ADDITIONAL";
}
