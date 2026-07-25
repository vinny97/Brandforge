import Link from "next/link";
import { Lightbulb, RefreshCw } from "lucide-react";
import { generateContentIdeas } from "@/app/actions/brandforge-production";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function IdeasPage() {
  const context = await getBrandForgePageContext();
  const { data: ideas, error } = await context.database
    .from("content_ideas")
    .select("*")
    .eq("workspace_id", context.workspaceId)
    .eq("brand_id", context.brand.id)
    .eq("status", "SUGGESTED")
    .order("freshness_score", { ascending: false });
  if (error) throw error;
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Creative direction</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            What should we post next?
          </h1>
          <p className="mt-3 max-w-2xl text-[#6c6962]">
            Recommendations use your Brand Brain, recent work and content-pillar
            balance. They do not invent offers or performance claims.
          </p>
        </div>
        <form action={generateContentIdeas}>
          <Button type="submit">
            <RefreshCw size={16} />{" "}
            {ideas?.length ? "Refresh ideas" : "Generate ideas"}
          </Button>
        </form>
      </div>
      {ideas?.length ? (
        <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {ideas.map((idea) => (
            <Card key={idea.id} className="flex flex-col p-6">
              <div className="flex items-start justify-between gap-4">
                <span className="grid size-11 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
                  <Lightbulb size={19} />
                </span>
                <span className="rounded-full bg-[#f1efe9] px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
                  {String(idea.suggested_format).replaceAll("_", " ")}
                </span>
              </div>
              <h2 className="mt-5 text-xl font-semibold">{idea.title}</h2>
              <p className="mt-2 text-sm font-medium text-[#3f3c36]">
                {idea.hook}
              </p>
              <p className="mt-3 text-sm leading-6 text-[#6c6962]">
                {idea.description}
              </p>
              <p className="mt-4 text-xs leading-5 text-[#8a867e]">
                Why now: {idea.source_reason}
              </p>
              <Link
                href={`/app/create?ideaId=${idea.id}`}
                className="mt-6 inline-flex w-fit rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white"
              >
                Use this idea
              </Link>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="mt-8 p-10 text-center">
          <Lightbulb className="mx-auto text-[#ff5c35]" />
          <h2 className="mt-4 text-2xl font-semibold">
            Your idea queue is ready.
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-[#6c6962]">
            Generate a fresh set of grounded recommendations whenever you need
            direction.
          </p>
        </Card>
      )}
    </div>
  );
}
