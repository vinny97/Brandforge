import { redirect } from "next/navigation";
import { safeBillingReturnPath } from "@/lib/billing/policies";

export default async function LegacyBillingStartPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const params = await searchParams;
  redirect(
    `/app/subscribe?returnTo=${encodeURIComponent(safeBillingReturnPath(params.returnTo))}`,
  );
}
