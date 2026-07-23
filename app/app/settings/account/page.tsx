import { requireUser } from "@/lib/auth/require-user";
import { Card } from "@/components/ui/card";

export default async function AccountSettingsPage() {
  const user = await requireUser();
  return (
    <div>
      <p className="eyebrow mb-3">Account</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">Your account</h1>
      <Card className="mt-8 p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-[#8a867e]">Email</p>
        <p className="mt-2 font-semibold">{user.email}</p>
        <p className="mt-4 text-sm text-[#6c6962]">
          Password reset and email verification are managed securely by Supabase Auth.
        </p>
      </Card>
    </div>
  );
}
