/** Extract only product summaries, never provider response metadata. */
export function parseShopifyProducts(
  result: unknown,
): { id: string; title: string }[] {
  function search(value: unknown, depth: number): unknown[] | null {
    if (!value || typeof value !== "object" || depth > 6) return null;
    if (Array.isArray(value)) return null;
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.products)) return obj.products;
    if (obj.products && typeof obj.products === "object") {
      const products = obj.products as Record<string, unknown>;
      if (Array.isArray(products.nodes)) return products.nodes;
      if (Array.isArray(products.edges))
        return products.edges.map((e) => (e as Record<string, unknown>).node);
    }
    for (const key of ["data", "response_data", "result"]) {
      const found = search(obj[key], depth + 1);
      if (found) return found;
    }
    return null;
  }
  const products = search(result, 0);
  if (!products) throw new Error("Unsupported product response");
  return products.flatMap((p) => {
    if (!p || typeof p !== "object") return [];
    const product = p as Record<string, unknown>;
    if (
      typeof product.title !== "string" ||
      !["string", "number"].includes(typeof product.id)
    )
      return [];
    return [{ id: String(product.id), title: product.title }];
  });
}
