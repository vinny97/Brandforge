import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Palette, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createCreative } from "@/app/actions/creatives";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";

const objectives = [
  "Promote an offer",
  "Generate leads",
  "Increase bookings",
  "Sell a product",
  "Promote a service",
  "Build awareness",
  "Educate customers",
  "Announce something",
  "Create social engagement",
];

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ ideaId?: string; opportunityId?: string }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return (
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-3xl font-semibold tracking-[-.04em]">
          Set up a brand first
        </h1>
        <p className="mt-3 text-[#6c6962]">
          A confirmed brand gives BrandForge the context it needs.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-6 inline-flex rounded-full bg-[#171716] px-6 py-3 font-semibold text-white"
        >
          Start brand setup
        </Link>
      </Card>
    );
  const { data: brands } = await createSupabaseAdminClient()
    .from("brands")
    .select("*")
    .eq("workspace_id", membership.workspace_id)
    .eq("onboarding_status", "COMPLETE")
    .order("updated_at", { ascending: false });
  if (!brands?.length)
    return (
      <Card className="mx-auto max-w-xl p-10 text-center">
        <h1 className="text-3xl font-semibold tracking-[-.04em]">
          Confirm your brand profile
        </h1>
        <p className="mt-3 text-[#6c6962]">
          Creative generation unlocks after a brand has been reviewed and
          confirmed.
        </p>
        <Link
          href="/app/brands"
          className="mt-6 inline-flex rounded-full bg-[#171716] px-6 py-3 font-semibold text-white"
        >
          Open brands
        </Link>
      </Card>
    );
  const primary = brands[0];
  const { data: selectedIdea } = query.ideaId
    ? await createSupabaseAdminClient()
        .from("content_ideas")
        .select("*")
        .eq("id", query.ideaId)
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle()
    : { data: null };
  const { data: selectedOpportunity } =
    query.opportunityId && isOpportunityEngineV1Enabled()
      ? await createSupabaseAdminClient()
          .from("opportunities")
          .select("*")
          .eq("id", query.opportunityId)
          .eq("brand_id", primary.id)
          .in("status", ["NEW", "VIEWED"])
          .gt("expires_at", new Date().toISOString())
          .maybeSingle()
      : { data: null };
  const opportunityMetadata = selectedOpportunity?.metadata as
    | {
        audience?: string;
        recommendedFormats?: string[];
        reasons?: Array<{ label: string }>;
      }
    | undefined;
  const opportunityOutput = opportunityMetadata?.recommendedFormats?.includes(
    "INSTAGRAM_POST",
  )
    ? "INSTAGRAM_PORTRAIT"
    : "INSTAGRAM_STORY";
  return (
    <div>
      <div className="mb-8">
        <p className="eyebrow mb-3">Brief your creative employee</p>
        <h1 className="text-4xl font-semibold tracking-[-.05em] sm:text-5xl">
          What are we making?
        </h1>
        <p className="mt-3 text-[#6c6962]">
          Focus on the business outcome. BrandForge handles the creative
          strategy and composition.
        </p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <Card className="p-6 sm:p-9">
          <form action={createCreative} className="grid gap-6">
            <input type="hidden" name="idempotencyKey" value={randomUUID()} />
            {selectedOpportunity && (
              <input
                type="hidden"
                name="opportunityId"
                value={selectedOpportunity.id}
              />
            )}
            <FormField label="Brand" htmlFor="brandId">
              <select
                id="brandId"
                name="brandId"
                className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                defaultValue={primary.id}
              >
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Marketing objective" htmlFor="objective">
              <select
                id="objective"
                name="objective"
                className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                defaultValue={
                  selectedIdea?.objective ||
                  (selectedOpportunity
                    ? objectiveForCategory(selectedOpportunity.category)
                    : objectives[0])
                }
              >
                {objectives.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </FormField>
            <FormField
              label="Offer or key message"
              htmlFor="offer"
              hint="Be specific"
            >
              <Textarea
                id="offer"
                name="offer"
                required
                maxLength={500}
                placeholder="Weekday coffee and pastry for £6 before 11am"
                defaultValue={
                  selectedIdea
                    ? `${selectedIdea.title}\n${selectedIdea.hook || selectedIdea.description || ""}`
                    : selectedOpportunity
                      ? `${selectedOpportunity.title}\n${selectedOpportunity.summary}`
                      : undefined
                }
              />
            </FormField>
            <FormField
              label="Target audience override"
              htmlFor="audienceOverride"
              hint="Optional"
            >
              <Input
                id="audienceOverride"
                name="audienceOverride"
                placeholder="Commuters near our city-centre shop"
                defaultValue={opportunityMetadata?.audience}
              />
            </FormField>
            <FormField label="Output format" htmlFor="outputFormat">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["INSTAGRAM_SQUARE", "Square", "1080 × 1080"],
                  ["INSTAGRAM_PORTRAIT", "Portrait", "1080 × 1350"],
                  ["INSTAGRAM_STORY", "Story", "1080 × 1920"],
                ].map(([value, label, size]) => (
                  <label
                    key={value}
                    className="rounded-xl border border-[#d9d7d0] bg-white p-4 has-[:checked]:border-[#171716] has-[:checked]:ring-2 has-[:checked]:ring-[#171716]/10"
                  >
                    <input
                      className="mr-2"
                      type="radio"
                      name="outputFormat"
                      value={value}
                      defaultChecked={
                        value ===
                        (selectedOpportunity
                          ? opportunityOutput
                          : "INSTAGRAM_SQUARE")
                      }
                    />
                    <span className="font-semibold">{label}</span>
                    <span className="mt-1 block pl-5 text-xs text-[#77736b]">
                      {size}
                    </span>
                  </label>
                ))}
              </div>
            </FormField>
            <FormField
              label="Anything else the designer should know?"
              htmlFor="additionalInstructions"
              hint="Optional"
            >
              <Textarea
                id="additionalInstructions"
                name="additionalInstructions"
                maxLength={1000}
                placeholder="Keep the tone confident, not pushy. Leave plenty of breathing room."
                defaultValue={
                  selectedOpportunity
                    ? `Use this opportunity because: ${(
                        opportunityMetadata?.reasons ?? []
                      )
                        .slice(0, 3)
                        .map((reason) => reason.label)
                        .join("; ")}`
                    : undefined
                }
              />
            </FormField>
            <Button size="lg" className="w-fit" type="submit">
              <Sparkles size={18} />
              Create my creative
            </Button>
            <p className="text-xs text-[#77736b]">
              The button is idempotent; repeated submissions won’t create
              duplicate work.
            </p>
          </form>
        </Card>
        <aside className="grid gap-4">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div
                className="grid size-11 place-items-center rounded-xl text-white"
                style={{ background: primary.primary_colour }}
              >
                <Palette size={20} />
              </div>
              <div>
                <p className="font-semibold">{primary.name}</p>
                <p className="text-xs text-[#77736b]">Confirmed brand</p>
              </div>
            </div>
            <p className="mt-5 text-sm leading-6 text-[#5f5c55]">
              {primary.short_description}
            </p>
            <div className="mt-5 flex gap-2">
              {[
                primary.primary_colour,
                primary.secondary_colour,
                primary.accent_colour,
              ].map((colour: string) => (
                <span
                  key={colour}
                  className="size-8 rounded-full border border-black/10"
                  style={{ background: colour }}
                  title={colour}
                />
              ))}
            </div>
            <dl className="mt-5 grid gap-3 text-sm">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                  Voice
                </dt>
                <dd className="mt-1">{primary.brand_voice}</dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                  Audience
                </dt>
                <dd className="mt-1 line-clamp-3">{primary.target_audience}</dd>
              </div>
            </dl>
          </Card>
          <Card className="p-5 text-sm text-[#6c6962]">
            <p className="font-semibold text-[#292824]">
              A useful brief sounds like:
            </p>
            <p className="mt-2 leading-6">
              “Promote our quiet weekday lunch menu to nearby freelancers. Warm
              and direct, never discount-led.”
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function objectiveForCategory(category: string) {
  if (category === "PRODUCT" || category === "PROMOTION")
    return "Sell a product";
  if (category === "SERVICE") return "Promote a service";
  if (category === "ANNOUNCEMENT") return "Announce something";
  if (["SPORTS", "EVENT", "LOCAL"].includes(category))
    return "Create social engagement";
  return "Build awareness";
}
