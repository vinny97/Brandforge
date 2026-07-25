import { Check, Database, ShieldAlert, X } from "lucide-react";
import { setBrandFactStatus } from "@/app/actions/brandforge-production";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function BrandBrainPage() {
  const context = await getBrandForgePageContext();
  const [facts, audiences, offerings, proof, pillars, guidelines] =
    await Promise.all([
      context.database
        .from("brand_facts")
        .select("*")
        .eq("brand_id", context.brand.id)
        .order("updated_at", { ascending: false }),
      context.database
        .from("brand_audiences")
        .select("*")
        .eq("brand_id", context.brand.id)
        .eq("is_active", true),
      context.database
        .from("products_services")
        .select("*")
        .eq("brand_id", context.brand.id)
        .eq("is_active", true),
      context.database
        .from("brand_proof_points")
        .select("*")
        .eq("brand_id", context.brand.id)
        .neq("approval_status", "REJECTED"),
      context.database
        .from("brand_content_pillars")
        .select("*")
        .eq("brand_id", context.brand.id)
        .eq("is_active", true),
      context.database
        .from("brand_guidelines")
        .select("*")
        .eq("brand_id", context.brand.id)
        .eq("is_active", true)
        .order("priority", { ascending: false }),
    ]);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="eyebrow mb-3">Central source of truth</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            {context.brand.name} Brand Brain
          </h1>
          <p className="mt-3 max-w-2xl text-[#6c6962]">
            Confirmed facts outrank inference. Every uncertain claim stays
            visible for review rather than quietly entering generated content.
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full bg-[#e7f3e9] px-4 py-2 text-xs font-bold text-[#25613a]">
          <Database size={14} /> {context.brand.analysis_status || "READY"}
        </span>
      </div>

      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <p className="eyebrow">Identity</p>
          <dl className="mt-5 grid gap-4 text-sm">
            {[
              ["Positioning", context.brand.value_proposition],
              ["Mission", context.brand.mission],
              [
                "Voice",
                context.brand.brand_voice_summary || context.brand.brand_voice,
              ],
              ["Visual style", context.brand.visual_style],
            ].map(([label, value]) => (
              <div key={String(label)}>
                <dt className="text-xs font-bold uppercase tracking-wider text-[#8a867e]">
                  {label}
                </dt>
                <dd className="mt-1 leading-6">
                  {String(value || "Not confirmed yet")}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="p-6">
          <p className="eyebrow">Visual identity</p>
          <div className="mt-5 flex gap-3">
            {[
              context.brand.primary_colour,
              context.brand.secondary_colour,
              context.brand.accent_colour,
            ].map((colour) => (
              <span
                key={colour}
                className="size-14 rounded-2xl border border-black/10"
                style={{ background: colour }}
                title={colour}
              />
            ))}
          </div>
          <p className="mt-5 text-sm">
            <strong>{context.brand.heading_font || "System heading"}</strong> ·{" "}
            {context.brand.body_font || "System body"}
          </p>
        </Card>
      </section>

      <section className="mt-8">
        <h2 className="text-2xl font-semibold">Facts awaiting judgement</h2>
        <div className="mt-4 grid gap-3">
          {facts.data?.map((fact) => (
            <Card
              key={fact.id}
              className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">
                    {fact.key.replaceAll("_", " ")}
                  </p>
                  <span className="rounded-full bg-[#f1efe9] px-2.5 py-1 text-[10px] font-bold uppercase">
                    {fact.approval_status}
                  </span>
                  <span className="text-xs text-[#8a867e]">
                    {Math.round(Number(fact.confidence) * 100)}% confidence
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#5f5c55]">
                  {fact.value_text || JSON.stringify(fact.value_json)}
                </p>
              </div>
              {fact.approval_status === "INFERRED" && (
                <div className="flex gap-2">
                  <form
                    action={setBrandFactStatus.bind(null, fact.id, "CONFIRMED")}
                  >
                    <Button type="submit" size="sm">
                      <Check size={15} /> Confirm
                    </Button>
                  </form>
                  <form
                    action={setBrandFactStatus.bind(null, fact.id, "REJECTED")}
                  >
                    <Button type="submit" size="sm" variant="secondary">
                      <X size={15} /> Reject
                    </Button>
                  </form>
                </div>
              )}
            </Card>
          ))}
          {!facts.data?.length && (
            <Card className="flex items-center gap-3 p-5 text-sm text-[#6c6962]">
              <ShieldAlert size={18} /> Analyse the website or add facts
              manually.
            </Card>
          )}
        </div>
      </section>

      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        {[
          ["Audiences", audiences.data, "description"],
          ["Products & services", offerings.data, "description"],
          ["Proof", proof.data, "value"],
          ["Content pillars", pillars.data, "description"],
          ["Guidelines", guidelines.data, "instruction"],
        ].map(([title, rows, field]) => (
          <Card key={String(title)} className="p-6">
            <h2 className="text-xl font-semibold">{String(title)}</h2>
            <div className="mt-4 grid gap-3">
              {(rows as Array<Record<string, unknown>> | null)?.map((row) => (
                <div
                  key={String(row.id)}
                  className="rounded-2xl bg-[#f5f3ed] p-4"
                >
                  <p className="font-semibold">
                    {String(
                      row.name || row.proof_type || row.guideline_type || "",
                    )}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[#6c6962]">
                    {String(row[String(field)] || "")}
                  </p>
                </div>
              ))}
              {!(rows as unknown[] | null)?.length && (
                <p className="text-sm text-[#8a867e]">Not added yet.</p>
              )}
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}
