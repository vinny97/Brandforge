import Link from "next/link";

import { updateTemplateReferenceReview } from "@/app/actions/template-references";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { REFERENCE_STATUSES } from "@/lib/templates/reference-library";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Reference = {
  id: string;
  source_label: string;
  source_path: string;
  thumbnail_path: string | null;
  reference_family: string | null;
  layout_type: string | null;
  industry_hint: string | null;
  business_model_hint: string | null;
  rebuild_priority: number;
  status: string;
  quality_score: number;
  reusability_score: number;
  risk_score: number;
  copyright_risk: number;
  notes: string | null;
};

type ReferenceTag = { reference_id: string; tag: string; tag_type: string };

const resultLimit = 96;

export default async function TemplateReferencesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; family?: string; q?: string }>;
}) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const query = await searchParams;
  const database = createSupabaseAdminClient();
  let request = database
    .from("template_references")
    .select(
      "id,source_label,source_path,thumbnail_path,reference_family,layout_type,industry_hint,business_model_hint,rebuild_priority,status,quality_score,reusability_score,risk_score,copyright_risk,notes",
    )
    .order("rebuild_priority", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(resultLimit);
  if (
    query.status &&
    REFERENCE_STATUSES.includes(
      query.status as (typeof REFERENCE_STATUSES)[number],
    )
  )
    request = request.eq("status", query.status);
  if (query.family) request = request.eq("reference_family", query.family);
  if (query.q)
    request = request.ilike(
      "source_label",
      `%${query.q.replace(/[%_]/g, "")}%`,
    );
  const { data, error } = await request;
  if (error) throw error;
  const references = (data ?? []) as Reference[];
  const ids = references.map((reference) => reference.id);
  const [
    { data: tagRows, error: tagError },
    { data: familyRows, error: familyError },
  ] = await Promise.all([
    ids.length
      ? database
          .from("template_reference_tags")
          .select("reference_id,tag,tag_type")
          .in("reference_id", ids)
      : Promise.resolve({ data: [], error: null }),
    database
      .from("template_references")
      .select("reference_family")
      .not("reference_family", "is", null)
      .limit(2_000),
  ]);
  if (tagError) throw tagError;
  if (familyError) throw familyError;
  const tagsByReference = new Map<string, ReferenceTag[]>();
  for (const tag of (tagRows ?? []) as ReferenceTag[])
    tagsByReference.set(tag.reference_id, [
      ...(tagsByReference.get(tag.reference_id) ?? []),
      tag,
    ]);
  const families = [
    ...new Set(
      (familyRows ?? [])
        .map((row) => row.reference_family)
        .filter((value): value is string => Boolean(value)),
    ),
  ].sort();
  const signedThumbnails = new Map<string, string>();
  await Promise.all(
    references
      .filter((reference) => reference.thumbnail_path)
      .map(async (reference) => {
        const { data: signed } = await database.storage
          .from("template-references")
          .createSignedUrl(reference.thumbnail_path!, 60 * 15);
        if (signed?.signedUrl)
          signedThumbnails.set(reference.id, signed.signedUrl);
      }),
  );

  return (
    <div className="pb-10">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Internal only
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            Template reference library
          </h1>
          <p className="mt-3 max-w-3xl text-[#67625a]">
            Reference art direction only. Review, classify and shortlist
            patterns before rebuilding them as structured BrandForge templates.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/app/admin/template-shortlist"
            className="rounded-full border border-[#dcd7cf] bg-white px-3 py-1.5 text-sm font-semibold"
          >
            Shortlist
          </Link>
          <span className="rounded-full bg-[#fff0eb] px-3 py-1.5 text-sm font-semibold text-[#a8422b]">
            {references.length} shown
          </span>
        </div>
      </div>

      <form className="mt-7 flex flex-wrap gap-2 rounded-2xl border border-[#ded8cf] bg-white p-3">
        <input
          name="q"
          defaultValue={query.q}
          placeholder="Search file name"
          className="min-w-48 flex-1 rounded-xl border border-[#ded8cf] px-3 py-2 text-sm"
        />
        <select
          name="status"
          defaultValue={query.status ?? ""}
          className="rounded-xl border border-[#ded8cf] px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {REFERENCE_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <select
          name="family"
          defaultValue={query.family ?? ""}
          className="rounded-xl border border-[#ded8cf] px-3 py-2 text-sm"
        >
          <option value="">All families</option>
          {families.map((family) => (
            <option key={family} value={family}>
              {family.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <button className="rounded-xl bg-[#1e1d19] px-4 py-2 text-sm font-semibold text-white">
          Filter
        </button>
        <Link
          href="/app/admin/template-references"
          className="rounded-xl px-3 py-2 text-sm font-semibold text-[#6a655c]"
        >
          Clear
        </Link>
      </form>

      {references.length ? (
        <div className="mt-6 grid gap-4 xl:grid-cols-2">
          {references.map((reference) => {
            const tags = tagsByReference.get(reference.id) ?? [];
            return (
              <Card key={reference.id} className="overflow-hidden p-0">
                <div className="flex min-h-48 gap-4 p-4 sm:p-5">
                  <div className="grid h-28 w-28 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#eee9e0] text-center text-xs text-[#746e65]">
                    {signedThumbnails.get(reference.id) ? (
                      // Reference images are private signed URLs, so Next's image optimizer is intentionally not used.
                      <img
                        src={signedThumbnails.get(reference.id)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      "No preview yet"
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#eef3e9] px-2 py-1 text-[11px] font-semibold text-[#426133]">
                        {reference.status.replaceAll("_", " ")}
                      </span>
                      <span className="text-xs text-[#777167]">
                        Priority {reference.rebuild_priority}
                      </span>
                    </div>
                    <h2 className="mt-2 truncate font-semibold">
                      {reference.source_label}
                    </h2>
                    <p className="mt-1 truncate text-xs text-[#777167]">
                      {reference.source_path}
                    </p>
                    <p className="mt-3 text-sm text-[#625d55]">
                      {(
                        reference.reference_family ?? "Unclassified"
                      ).replaceAll("_", " ")}{" "}
                      ·{" "}
                      {reference.business_model_hint ??
                        reference.industry_hint ??
                        "No business hint"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={`${tag.tag_type}-${tag.tag}`}
                          className="rounded-full bg-[#f4f1ec] px-2 py-1 text-[11px] text-[#5e5951]"
                        >
                          {tag.tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <details className="border-t border-[#eee9e0] px-4 py-3 sm:px-5">
                  <summary className="cursor-pointer text-sm font-semibold text-[#9c3f2c]">
                    Review classification
                  </summary>
                  <form
                    action={updateTemplateReferenceReview}
                    className="mt-4 grid gap-3 text-sm"
                  >
                    <input type="hidden" name="id" value={reference.id} />
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label>
                        Family
                        <input
                          name="referenceFamily"
                          defaultValue={reference.reference_family ?? ""}
                          className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                        />
                      </label>
                      <label>
                        Layout
                        <input
                          name="layoutType"
                          defaultValue={reference.layout_type ?? ""}
                          className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                        />
                      </label>
                      <label>
                        Business model
                        <input
                          name="businessModel"
                          defaultValue={reference.business_model_hint ?? ""}
                          className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                        />
                      </label>
                      <label>
                        Priority
                        <input
                          name="rebuildPriority"
                          type="number"
                          min="0"
                          max="100"
                          defaultValue={reference.rebuild_priority}
                          className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                        />
                      </label>
                      <label>
                        Status
                        <select
                          name="status"
                          defaultValue={reference.status}
                          className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                        >
                          {REFERENCE_STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {status.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Manual tags
                        <input
                          name="manualTags"
                          defaultValue={tags
                            .filter((tag) => tag.tag_type === "MANUAL")
                            .map((tag) => tag.tag)
                            .join(", ")}
                          placeholder="proof, ecommerce"
                          className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                        />
                      </label>
                    </div>
                    <label>
                      Notes
                      <textarea
                        name="notes"
                        defaultValue={reference.notes ?? ""}
                        rows={3}
                        className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                      />
                    </label>
                    <button className="justify-self-start rounded-lg bg-[#1e1d19] px-3 py-2 text-sm font-semibold text-white">
                      Save review
                    </button>
                  </form>
                </details>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="mt-7 grid min-h-64 place-items-center p-8 text-center">
          <div>
            <h2 className="text-xl font-semibold">
              No references imported yet
            </h2>
            <p className="mt-2 max-w-lg text-sm text-[#6a655c]">
              Deploy the template-reference migration, then run the importer. It
              will create private source and thumbnail records from the existing
              audited library.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
