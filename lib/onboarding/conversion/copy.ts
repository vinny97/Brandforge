/** Customer-facing copy helpers (safe for client components). */

export function customerCopyForPlannedIdeas(
  count: number,
  renderedCount: number,
) {
  if (count >= 20 && renderedCount >= 20)
    return `${count} more posts ready to go`;
  if (count >= 1)
    return `We have planned ${count} more post ideas for your business.`;
  return "We are planning more post ideas for your business.";
}
