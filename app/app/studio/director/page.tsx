import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import Director from "./director";
import { redirect } from "next/navigation";
export default async function DirectorPage() {
  const user = await requireUser();
  const w = await getCurrentWorkspace(user.id);
  if (!w) redirect("/app/onboarding");
  const { data, error } = await createSupabaseAdminClient()
    .from("brands")
    .select("id,name,creative_dna,primary_colour")
    .eq("workspace_id", w.workspace_id)
    .in("onboarding_status", ["COMPLETE", "REVIEW_REQUIRED"])
    .order("updated_at", { ascending: false });
  if (error) throw error;
  if (!data?.length) redirect("/app/onboarding");
  return <Director brands={data} />;
}
