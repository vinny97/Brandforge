import { AlertCircle, CheckCircle2, ImageIcon } from "lucide-react";
import type { VisualReadinessAssessment } from "@/lib/creatives/assets";
import { Card } from "@/components/ui/card";

const labels = {
  strong: "Strong visual library",
  adequate: "Ready for varied slideshows",
  limited: "More images recommended",
  insufficient: "More genuine images needed",
};

export function VisualReadinessCard({
  assessment,
  proposedCount,
}: {
  assessment: VisualReadinessAssessment;
  proposedCount: number;
}) {
  const ready = ["strong", "adequate"].includes(assessment.status);
  const Icon = ready ? CheckCircle2 : AlertCircle;
  return (
    <Card className="mb-9 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <span
        className={`grid size-11 shrink-0 place-items-center rounded-2xl ${
          ready ? "bg-[#edf5eb] text-[#4d6948]" : "bg-[#fff5df] text-[#8a641d]"
        }`}
      >
        <Icon size={21} />
      </span>
      <div className="flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">{labels[assessment.status]}</h2>
          <span className="rounded-full bg-[#f2f0ea] px-2 py-0.5 text-[11px] font-semibold text-[#716e66]">
            {assessment.approvedAssetCount} ready · {proposedCount} to review
          </span>
        </div>
        <p className="mt-1 text-sm leading-6 text-[#6c6962]">
          {assessment.recommendation ??
            "BrandForge has enough genuine, varied imagery to build credible slideshows."}
        </p>
      </div>
      <div className="flex items-center gap-2 text-xs font-semibold text-[#6c6962]">
        <ImageIcon size={15} /> Readiness {assessment.score}/100
      </div>
    </Card>
  );
}
