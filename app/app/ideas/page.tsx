import { Lightbulb, RefreshCw } from "lucide-react";
import {
  dismissContentIdea,
  generateContentIdeas,
} from "@/app/actions/brandforge-production";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";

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
      <div className="flex justify-end">
        <form action={generateContentIdeas}>
          <Button type="submit">
            <RefreshCw size={16} />{" "}
            {ideas?.length ? "Refresh ideas" : "Generate ideas"}
          </Button>
        </form>
      </div>
      {ideas?.length ? (
        <div className="mt-4 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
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
              <div className="mt-6 flex items-center gap-3">
                <QuickCreateTrigger
                  context={{
                    workspaceId: context.workspaceId,
                    source: "IDEAS",
                    ideaId: idea.id,
                    initialPrompt:
                      `${idea.title}\n${idea.hook || idea.description || ""}`.slice(
                        0,
                        500,
                      ),
                  }}
                  fallbackHref={`/app/create?ideaId=${idea.id}`}
                  className="inline-flex w-fit rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white"
                >
                  Use this idea
                </QuickCreateTrigger>
                <form action={dismissContentIdea}>
                  <input type="hidden" name="ideaId" value={idea.id} />
                  <button
                    type="submit"
                    className="inline-flex rounded-full border border-[#e5e2db] px-3.5 py-2 text-xs font-medium text-[#6c6962] hover:bg-[#f6f5f1]"
                  >
                    Dismiss
                  </button>
                </form>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="mt-4 p-10 text-center">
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
