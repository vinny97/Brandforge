import Link from "next/link";

import { updateInstagramDerivedTemplateStatus } from "@/app/actions/instagram-derived-templates";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type TemplateRow = {
  id: string;
  workspace_id: string;
  brand_id: string;
  source_post_id: string | null;
  template_key: string;
  name: string;
  family: string;
  description: string | null;
  status: "DRAFT" | "APPROVED" | "ARCHIVED";
  recommended_mode: "EDITABLE_JSON" | "AI_RECREATE";
  quality_score: number;
  reusability_score: number;
  sample_copy: unknown;
  render_schema: unknown;
  analysis: unknown;
  created_at: string;
  updated_at: string;
};

type WorkspaceOption = { id: string; name: string };
type BrandOption = { id: string; name: string; workspace_id: string };
type SourcePost = {
  id: string;
  shortcode: string;
  permalink: string | null;
  caption: string | null;
  taken_at: string | null;
  media_storage_path: string | null;
};

const statuses = ["DRAFT", "APPROVED", "ARCHIVED"] as const;
const statusStyles: Record<string, string> = {
  APPROVED: "bg-[#e7f4ea] text-[#2f6b43]",
  DRAFT: "bg-[#fff5df] text-[#8a6417]",
  ARCHIVED: "bg-[#eeeae3] text-[#6b655c]",
};
const resultLimit = 200;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/London",
  }).format(date);
}

export default async function InstagramTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    workspace?: string;
    q?: string;
  }>;
}) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const query = await searchParams;
  const database = createSupabaseAdminClient();

  let request = database
    .from("instagram_derived_templates")
    .select(
      "id,workspace_id,brand_id,source_post_id,template_key,name,family,description,status,recommended_mode,quality_score,reusability_score,sample_copy,render_schema,analysis,created_at,updated_at",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .limit(resultLimit);
  if (
    query.status &&
    statuses.includes(query.status as (typeof statuses)[number])
  ) {
    request = request.eq("status", query.status);
  }
  if (query.workspace && /^[0-9a-f-]{36}$/i.test(query.workspace)) {
    request = request.eq("workspace_id", query.workspace);
  }
  if (query.q?.trim()) {
    const safeQuery = query.q.trim().replace(/[%_,()]/g, " ").slice(0, 80);
    if (safeQuery) {
      request = request.or(
        `name.ilike.%${safeQuery}%,template_key.ilike.%${safeQuery}%,family.ilike.%${safeQuery}%`,
      );
    }
  }

  const [
    { data: templateRows, error: templateError, count },
    { data: workspaceRows },
    { data: brandRows },
    ...statusCountResults
  ] = await Promise.all([
    request,
    database
      .from("workspaces")
      .select("id,name")
      .order("name", { ascending: true })
      .limit(500),
    database
      .from("brands")
      .select("id,name,workspace_id")
      .order("name", { ascending: true })
      .limit(1_000),
    ...statuses.map((status) =>
      database
        .from("instagram_derived_templates")
        .select("id", { count: "exact", head: true })
        .eq("status", status),
    ),
  ]);
  if (templateError) throw templateError;
  const templates = (templateRows ?? []) as TemplateRow[];
  const workspaces = (workspaceRows ?? []) as WorkspaceOption[];
  const brands = (brandRows ?? []) as BrandOption[];
  const workspaceById = new Map(workspaces.map((item) => [item.id, item]));
  const brandById = new Map(brands.map((item) => [item.id, item]));
  const counts = Object.fromEntries(
    statuses.map((status, index) => [
      status,
      statusCountResults[index]?.count ?? 0,
    ]),
  ) as Record<(typeof statuses)[number], number>;

  const sourcePostIds = [
    ...new Set(
      templates
        .map((template) => template.source_post_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const { data: sourcePostRows } = sourcePostIds.length
    ? await database
        .from("instagram_posts")
        .select("id,shortcode,permalink,caption,taken_at,media_storage_path")
        .in("id", sourcePostIds)
    : { data: [] };
  const sourcePosts = new Map(
    ((sourcePostRows ?? []) as SourcePost[]).map((post) => [post.id, post]),
  );

  return (
    <div className="pb-10">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Internal only
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            Instagram-derived templates
          </h1>
          <p className="mt-3 max-w-3xl text-[#67625a]">
            Workspace-scoped <code>stored_layered</code> templates derived from
            analysed customer Instagram posts. Preview the renderer output,
            inspect the schema, and manage template availability.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/app/admin/template-references"
            className="rounded-full border border-[#dcd7cf] bg-white px-3 py-1.5 text-sm font-semibold"
          >
            Template library
          </Link>
          <span className="rounded-full bg-[#fff0eb] px-3 py-1.5 text-sm font-semibold text-[#a8422b]">
            {count ?? templates.length} shown
          </span>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {statuses.map((status) => (
          <Card key={status} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#777167]">
              {status}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">
              {counts[status]}
            </p>
          </Card>
        ))}
      </div>

      <form className="mt-5 flex flex-wrap gap-2 rounded-2xl border border-[#ded8cf] bg-white p-3">
        <input
          name="q"
          defaultValue={query.q}
          placeholder="Search name, key or family"
          className="min-w-52 flex-1 rounded-xl border border-[#ded8cf] px-3 py-2 text-sm"
        />
        <select
          name="status"
          defaultValue={query.status ?? ""}
          className="rounded-xl border border-[#ded8cf] px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
        <select
          name="workspace"
          defaultValue={query.workspace ?? ""}
          className="max-w-64 rounded-xl border border-[#ded8cf] px-3 py-2 text-sm"
        >
          <option value="">All workspaces</option>
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
            </option>
          ))}
        </select>
        <button className="rounded-xl bg-[#1e1d19] px-4 py-2 text-sm font-semibold text-white">
          Filter
        </button>
        <Link
          href="/app/admin/instagram-templates"
          className="rounded-xl px-3 py-2 text-sm font-semibold text-[#6a655c]"
        >
          Clear
        </Link>
      </form>

      {templates.length ? (
        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          {templates.map((template) => {
            const workspace = workspaceById.get(template.workspace_id);
            const brand = brandById.get(template.brand_id);
            const sourcePost = template.source_post_id
              ? sourcePosts.get(template.source_post_id)
              : undefined;
            const analysis = record(template.analysis);
            const schema = record(template.render_schema);
            const layers = Array.isArray(schema.layers) ? schema.layers : [];
            const handle =
              typeof analysis.handle === "string"
                ? analysis.handle
                : typeof template.template_key === "string"
                  ? template.template_key.split("-")[1] ?? null
                  : null;
            return (
              <Card key={template.id} className="overflow-hidden p-0">
                <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
                  <a
                    href={`/api/admin/instagram-templates/${template.id}/preview`}
                    target="_blank"
                    rel="noreferrer"
                    className="block h-56 w-full shrink-0 overflow-hidden rounded-xl border border-[#eee9e0] bg-[#eee9e0] sm:h-48 sm:w-40"
                    title="Open full-size template preview"
                  >
                    {/* Preview images are authenticated, so Next Image optimisation is intentionally not used. */}
                    <img
                      src={`/api/admin/instagram-templates/${template.id}/preview?v=${encodeURIComponent(template.updated_at)}`}
                      alt={`Preview of ${template.name}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </a>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-1 text-[11px] font-semibold ${
                          statusStyles[template.status] ??
                          "bg-[#eeeae3] text-[#6b655c]"
                        }`}
                      >
                        {template.status}
                      </span>
                      <span className="rounded-full bg-[#f4f1ec] px-2 py-1 text-[11px] font-semibold text-[#5e5951]">
                        {template.recommended_mode.replaceAll("_", " ")}
                      </span>
                      <span className="text-xs text-[#777167]">
                        Q {template.quality_score} · R{" "}
                        {template.reusability_score}
                      </span>
                    </div>
                    <h2 className="mt-2 truncate font-semibold">
                      {template.name}
                    </h2>
                    <p className="mt-1 truncate font-mono text-xs text-[#777167]">
                      {template.template_key}
                    </p>
                    <p className="mt-3 text-sm text-[#625d55]">
                      {template.family.replaceAll("_", " ")}
                      {handle ? ` · @${handle}` : ""}
                      {` · ${layers.length} layers`}
                    </p>
                    {template.description ? (
                      <p className="mt-1 line-clamp-2 text-xs text-[#777167]">
                        {template.description}
                      </p>
                    ) : null}
                    <div className="mt-3 grid gap-1 text-xs text-[#777167]">
                      <span>
                        Workspace:{" "}
                        <strong className="font-medium text-[#4e4a43]">
                          {workspace?.name ?? template.workspace_id}
                        </strong>
                      </span>
                      <span>
                        Brand:{" "}
                        <strong className="font-medium text-[#4e4a43]">
                          {brand?.name ?? template.brand_id}
                        </strong>
                      </span>
                      <span>Created: {formatDate(template.created_at)}</span>
                    </div>
                    {sourcePost ? (
                      <p className="mt-2 truncate text-xs text-[#777167]">
                        Source post:{" "}
                        {sourcePost.permalink ? (
                          <a
                            href={sourcePost.permalink}
                            target="_blank"
                            rel="noreferrer"
                            className="font-semibold text-[#9c3f2c] underline underline-offset-2"
                          >
                            {sourcePost.shortcode}
                          </a>
                        ) : (
                          sourcePost.shortcode
                        )}
                        {sourcePost.caption
                          ? ` — ${sourcePost.caption.slice(0, 70)}`
                          : ""}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t border-[#eee9e0] px-4 py-3 sm:px-5">
                  <a
                    href={`/api/admin/instagram-templates/${template.id}/preview?format=INSTAGRAM_SQUARE`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-[#9c3f2c] underline underline-offset-2"
                  >
                    Square preview
                  </a>
                  <form
                    action={updateInstagramDerivedTemplateStatus}
                    className="ml-auto flex items-center gap-2"
                  >
                    <input type="hidden" name="id" value={template.id} />
                    <select
                      name="status"
                      defaultValue={template.status}
                      aria-label={`Status for ${template.name}`}
                      className="rounded-lg border border-[#ded8cf] bg-white px-2 py-1.5 text-xs"
                    >
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                    <button className="rounded-lg bg-[#1e1d19] px-3 py-1.5 text-xs font-semibold text-white">
                      Save status
                    </button>
                  </form>
                </div>
                <details className="border-t border-[#eee9e0] px-4 py-3 sm:px-5">
                  <summary className="cursor-pointer text-sm font-semibold text-[#9c3f2c]">
                    Inspect template JSON
                  </summary>
                  <div className="mt-3 grid gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#777167]">
                        Sample copy
                      </p>
                      <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-[#f7f5f0] p-3 text-[11px] leading-5 text-[#4e4a43]">
                        {JSON.stringify(template.sample_copy, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#777167]">
                        Render schema
                      </p>
                      <pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-[#f7f5f0] p-3 text-[11px] leading-5 text-[#4e4a43]">
                        {JSON.stringify(template.render_schema, null, 2)}
                      </pre>
                    </div>
                  </div>
                </details>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="mt-6 p-8 text-center">
          <h2 className="text-lg font-semibold">
            No Instagram-derived templates yet
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[#67625a]">
            Templates appear here after an onboarding or daily Instaloader run
            downloads and analyses a brand&apos;s recent Instagram posts. Filters
            above are applied to the current view.
          </p>
        </Card>
      )}
    </div>
  );
}
