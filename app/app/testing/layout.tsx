import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";

export default async function AppTestingLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  return children;
}
