import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { Card } from "@/components/ui/card";

export default async function WorkspaceSettingsPage() {
  const context = await getBrandForgePageContext({ allowNoBrand: true });
  const { data: workspace } = await context.database
    .from("workspaces")
    .select("*")
    .eq("id", context.workspaceId)
    .single();
  return (
    <div>
      <p className="eyebrow mb-3">Workspace</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">
        {workspace?.name}
      </h1>
      <Card className="mt-8 grid gap-5 p-6 sm:grid-cols-3">
        <div>
          <p className="text-xs font-bold uppercase text-[#8a867e]">Role</p>
          <p className="mt-2 font-semibold">{context.role}</p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase text-[#8a867e]">Timezone</p>
          <p className="mt-2 font-semibold">
            {workspace?.default_timezone || "Europe/London"}
          </p>
        </div>
        <div>
          <p className="text-xs font-bold uppercase text-[#8a867e]">Locale</p>
          <p className="mt-2 font-semibold">
            {workspace?.default_locale || "en-GB"}
          </p>
        </div>
      </Card>
    </div>
  );
}
