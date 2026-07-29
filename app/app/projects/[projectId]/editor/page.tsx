import { CreativeEditorShell } from "@/components/creative-editor/creative-editor-shell";
import { EditorFallback } from "@/components/creative-editor/editor-fallback";
import { requireUser } from "@/lib/auth/require-user";
import { loadCreativeEditor } from "@/lib/creative-editor/editor-loader";

export const dynamic = "force-dynamic";

export default async function CreativeEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const user = await requireUser();
  const { projectId } = await params;
  const { version } = await searchParams;
  const result = await loadCreativeEditor({
    userId: user.id,
    projectId,
    creativeVersionId: version,
  });
  if (!result.available)
    return (
      <EditorFallback
        eligibility={result.eligibility}
        fallbackPath={result.fallbackPath}
      />
    );
  return (
    <CreativeEditorShell
      payload={result.payload}
      eligibility={result.eligibility}
    />
  );
}
