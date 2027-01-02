export function shortlist<
  T extends { id: string; family?: string | null; status: string },
>(
  rows: T[],
  prefs: { blockedPatternIds: string[]; blockedFamilies: string[] },
) {
  const seen = new Set<string>();
  return rows
    .filter((p) => {
      if (
        p.status !== "APPROVED" ||
        seen.has(p.id) ||
        prefs.blockedPatternIds.includes(p.id) ||
        (p.family && prefs.blockedFamilies.includes(p.family))
      )
        return false;
      seen.add(p.id);
      return true;
    })
    .slice(0, 3);
}

export function trackedLink(
  raw: string,
  platform: string,
  campaign: string,
  post: string,
) {
  const url = new URL(raw);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !campaign.trim()
  )
    throw Error("Enter a public website and campaign.");
  for (const [key, value] of Object.entries({
    source: platform.toLowerCase(),
    medium: "social",
    campaign: campaign.trim(),
    content: post,
  })) {
    url.searchParams.set("utm_" + key, value);
  }
  return url.href;
}

export type Signal = {
  source: string;
  title: string;
  detail: string;
  brief: string;
};
export function campaignSignals(
  rows: { name: string; sessions: number; events: number }[],
): Signal[] {
  return rows
    .filter(
      (r) =>
        r.name && !r.name.startsWith("(") && r.sessions >= 30 && r.events > 0,
    )
    .sort((a, b) => b.events / b.sessions - a.events / a.sessions)
    .slice(0, 3)
    .map((r) => ({
      source: "Google Analytics",
      title: r.name,
      detail:
        r.events +
        " key events across " +
        r.sessions +
        " sessions. Test another angle for this campaign.",
      brief:
        "Try a fresh hook for the campaign " +
        r.name +
        ". Use only confirmed brand facts.",
    }));
}
