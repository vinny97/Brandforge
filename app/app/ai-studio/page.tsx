import { requireUser } from "@/lib/auth/require-user";
import { AiMediaStudio } from "@/components/ai-media/ai-media-studio";

export default async function AiStudioPage() {
  await requireUser();
  return <AiMediaStudio />;
}
