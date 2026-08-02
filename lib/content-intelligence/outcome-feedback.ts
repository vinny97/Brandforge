import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CREATIVE_FORMATS,
  type CreativeFormat,
} from "@/lib/creatives/strategy";

export const CONTENT_OUTCOMES = [
  "OUTPERFORMED",
  "ON_TARGET",
  "UNDERPERFORMED",
] as const;
export type ContentOutcome = (typeof CONTENT_OUTCOMES)[number];

type OutcomeFeedbackRow = {
  outcome: ContentOutcome;
  creative_format: string | null;
  content_pillar: string | null;
};

export type OutcomeLearningSummary = {
  reportedCount: number;
  guidance: string[];
  preferredFormats: CreativeFormat[];
  preferredPillars: string[];
};

const outcomeScore: Record<ContentOutcome, number> = {
  OUTPERFORMED: 1,
  ON_TARGET: 0,
  UNDERPERFORMED: -1,
};

function isCreativeFormat(value: string): value is CreativeFormat {
  return (CREATIVE_FORMATS as readonly string[]).includes(value);
}

function consistentWinners(
  rows: OutcomeFeedbackRow[],
  valueFor: (row: OutcomeFeedbackRow) => string | null,
) {
  const grouped = new Map<string, { count: number; score: number }>();
  for (const row of rows) {
    const value = valueFor(row)?.trim();
    if (!value) continue;
    const current = grouped.get(value) ?? { count: 0, score: 0 };
    current.count += 1;
    current.score += outcomeScore[row.outcome];
    grouped.set(value, current);
  }
  return [...grouped.entries()]
    .filter(
      ([, signal]) => signal.count >= 2 && signal.score / signal.count >= 0.5,
    )
    .sort(
      (left, right) =>
        right[1].score - left[1].score || right[1].count - left[1].count,
    );
}

/** A single outcome never changes a plan; only repeated positive signals do. */
export function summarizeOutcomeFeedback(
  rows: OutcomeFeedbackRow[],
): OutcomeLearningSummary {
  const formatWinners = consistentWinners(rows, (row) => row.creative_format);
  const pillarWinners = consistentWinners(rows, (row) => row.content_pillar);
  const preferredFormats = formatWinners
    .map(([format]) => format)
    .filter(isCreativeFormat)
    .slice(0, 2);
  const preferredPillars = pillarWinners.map(([pillar]) => pillar).slice(0, 2);
  return {
    reportedCount: rows.length,
    guidance: [
      ...formatWinners
        .slice(0, 2)
        .map(
          ([format, signal]) =>
            `Customer-reported outcomes favour ${format.replaceAll("_", " ")} across ${signal.count} posts. Use it as a tested option while preserving variety.`,
        ),
      ...pillarWinners
        .slice(0, 2)
        .map(
          ([pillar, signal]) =>
            `Customer-reported outcomes favour the ${pillar} content pillar across ${signal.count} posts.`,
        ),
    ],
    preferredFormats,
    preferredPillars,
  };
}

export async function getOutcomeLearning(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
}) {
  const { data, error } = await input.database
    .from("content_outcome_feedback")
    .select("outcome,creative_format,content_pillar")
    .eq("workspace_id", input.workspaceId)
    .eq("brand_id", input.brandId)
    .order("created_at", { ascending: false })
    .limit(40);
  if (error) throw error;
  return summarizeOutcomeFeedback((data ?? []) as OutcomeFeedbackRow[]);
}

export async function recordContentOutcomeFeedback(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  socialPostId: string;
  projectId: string;
  creativeVersionId: string;
  outcome: ContentOutcome;
  metrics: Record<string, number>;
  notes: string | null;
  contentGoal: string | null;
  contentPillar: string | null;
  creativeFormat: string | null;
  templateKey: string | null;
  userId: string;
}) {
  const { error } = await input.database
    .from("content_outcome_feedback")
    .upsert(
      {
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        social_post_id: input.socialPostId,
        project_id: input.projectId,
        creative_version_id: input.creativeVersionId,
        outcome: input.outcome,
        metrics: input.metrics,
        notes: input.notes,
        content_goal: input.contentGoal,
        content_pillar: input.contentPillar,
        creative_format: input.creativeFormat,
        template_key: input.templateKey,
        recorded_by_user_id: input.userId,
      },
      { onConflict: "social_post_id" },
    );
  if (error) throw error;
}
