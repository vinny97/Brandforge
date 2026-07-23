import { redirect } from "next/navigation";

export default async function CreativePage({
  params,
}: {
  params: Promise<{ creativeId: string }>;
}) {
  const { creativeId } = await params;
  redirect(`/app/projects/${creativeId}`);
}
