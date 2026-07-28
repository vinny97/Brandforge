import Link from "next/link";
import { Megaphone } from "lucide-react";

type CampaignContextProps = {
  campaignId: string | null;
  campaignName: string | null;
  campaignStatus?: string | null;
  /** Calendar cards already link to a project, so they cannot contain another link. */
  linked?: boolean;
  className?: string;
};

/** A compact, reusable indication that a post belongs to a Campaign. */
export function CampaignContext({
  campaignId,
  campaignName,
  campaignStatus,
  linked = true,
  className = "",
}: CampaignContextProps) {
  if (!campaignId || !campaignName) return null;

  const content = (
    <>
      <Megaphone size={12} aria-hidden="true" />
      <span className="truncate">{campaignName}</span>
      {campaignStatus && (
        <span className="shrink-0 text-[#8a867e]">
          {campaignStatus.toLowerCase()}
        </span>
      )}
    </>
  );
  const styles = `inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#fff0eb] px-2.5 py-1 text-[10px] font-bold text-[#a9442b] ${className}`;

  if (!linked) {
    return <span className={styles}>{content}</span>;
  }

  return (
    <Link
      href={`/app/campaigns/${campaignId}`}
      className={`${styles} transition hover:bg-[#ffe1d8]`}
      title={`Open campaign: ${campaignName}`}
    >
      {content}
    </Link>
  );
}
