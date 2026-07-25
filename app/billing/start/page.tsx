import { redirect } from "next/navigation";

export default function LegacyBillingStartPage() {
  redirect("/app/settings/billing");
}
