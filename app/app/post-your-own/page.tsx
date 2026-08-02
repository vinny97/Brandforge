import { redirect } from "next/navigation";

export default async function PostYourOwnPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const params = await searchParams;
  const returnTo = params.returnTo?.startsWith("/app/calendar")
    ? params.returnTo
    : "/app/calendar";
  redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}ownMedia=1`);
}
