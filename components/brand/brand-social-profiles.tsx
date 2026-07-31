import { ExternalLink, Link2, PlugZap } from "lucide-react";

import {
  addBrandSocialProfile,
  removeBrandSocialProfile,
} from "@/app/actions/brand-library";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConnectedAccountAvatar } from "@/components/social/connected-account-avatar";

type ConnectedProfile = {
  id: string;
  provider: string;
  status: string;
  account_name: string | null;
  metadata: unknown;
  profileUrl?: string;
};

function platformFromUrl(value: string) {
  try {
    const host = new URL(value).hostname.replace(/^www\./, "");
    if (host.includes("instagram")) return "Instagram";
    if (host.includes("tiktok")) return "TikTok";
    if (host.includes("linkedin")) return "LinkedIn";
    if (host.includes("facebook")) return "Facebook";
    if (host.includes("youtube")) return "YouTube";
    if (host === "x.com" || host.includes("twitter")) return "X";
    if (host.includes("google")) return "Google Business";
    return host;
  } catch {
    return "Social profile";
  }
}

function profileLabel(value: string) {
  try {
    const url = new URL(value);
    return (
      decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, "")) || url.hostname
    );
  } catch {
    return value;
  }
}

export function BrandSocialProfiles({
  brandId,
  connectedProfiles,
  scannedProfiles,
  manualProfiles,
}: {
  brandId: string;
  connectedProfiles: ConnectedProfile[];
  scannedProfiles: string[];
  manualProfiles: string[];
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#eee8ff] text-[#7145b7]">
          <Link2 size={19} />
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-[-.03em]">
            Social profiles
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#77736b]">
            Connected accounts and public profiles BrandForge found while
            learning about your business.
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-2.5">
        {connectedProfiles.map((profile) => {
          const content = (
            <>
              <ConnectedAccountAvatar
                accountName={profile.account_name}
                metadata={profile.metadata}
                fallback={<Link2 size={17} />}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eee8ff] text-[#7145b7]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold capitalize">
                  {profile.provider.toLowerCase().replace("twitter", "X")}
                </span>
                <span className="block truncate text-xs text-[#77736b]">
                  {profile.account_name || "Connected account"}
                </span>
              </span>
              <span
                className={`rounded-full px-2 py-1 text-[10px] font-bold ${
                  profile.status === "ACTIVE"
                    ? "bg-[#edf5e9] text-[#4d6948]"
                    : "bg-[#f2f0ea] text-[#77736b]"
                }`}
              >
                {profile.status === "ACTIVE" ? "Connected" : profile.status}
              </span>
              {profile.profileUrl && <ExternalLink size={14} />}
            </>
          );
          return profile.profileUrl ? (
            <a
              key={profile.id}
              href={profile.profileUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-2xl border border-[#e4e1d9] px-4 py-3 transition hover:bg-[#fbfaf7]"
            >
              {content}
            </a>
          ) : (
            <div
              key={profile.id}
              className="flex items-center gap-3 rounded-2xl border border-[#e4e1d9] px-4 py-3"
            >
              {content}
            </div>
          );
        })}

        {manualProfiles.map((profileUrl) => (
          <ProfileRow
            key={`manual-${profileUrl}`}
            brandId={brandId}
            profileUrl={profileUrl}
            sourceKey="manual_social_urls"
            sourceLabel="Added by you"
            removeLabel="Remove"
          />
        ))}
        {scannedProfiles
          .filter((profileUrl) => !manualProfiles.includes(profileUrl))
          .map((profileUrl) => (
            <ProfileRow
              key={`scan-${profileUrl}`}
              brandId={brandId}
              profileUrl={profileUrl}
              sourceKey="social_urls"
              sourceLabel="Found on your website"
              removeLabel="Not yours?"
            />
          ))}

        {!connectedProfiles.length &&
          !manualProfiles.length &&
          !scannedProfiles.length && (
            <div className="rounded-2xl border border-dashed border-[#ddd8cd] bg-[#fbfaf7] px-4 py-5 text-sm text-[#77736b]">
              No social profiles are saved yet.
            </div>
          )}
      </div>

      <form
        action={addBrandSocialProfile}
        className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto]"
      >
        <input type="hidden" name="brandId" value={brandId} />
        <label className="sr-only" htmlFor={`profile-url-${brandId}`}>
          Public social profile link
        </label>
        <input
          id={`profile-url-${brandId}`}
          name="profileUrl"
          type="url"
          required
          placeholder="https://instagram.com/yourbusiness"
          className="h-10 min-w-0 rounded-full border border-[#d9d6cf] bg-white px-4 text-sm outline-none focus:border-[#ff8d70] focus:ring-2 focus:ring-[#ffded5]"
        />
        <Button type="submit" size="sm">
          Add profile
        </Button>
      </form>
      <a
        href="/app/settings"
        className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#7145b7] hover:text-[#5b319e]"
      >
        <PlugZap size={15} /> Manage publishing connections
      </a>
    </Card>
  );
}

function ProfileRow({
  brandId,
  profileUrl,
  sourceKey,
  sourceLabel,
  removeLabel,
}: {
  brandId: string;
  profileUrl: string;
  sourceKey: "social_urls" | "manual_social_urls";
  sourceLabel: string;
  removeLabel: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#e4e1d9] px-4 py-3">
      <a
        href={profileUrl}
        target="_blank"
        rel="noreferrer"
        className="min-w-0 flex-1 hover:text-[#7145b7]"
      >
        <span className="flex items-center gap-1.5 text-sm font-semibold">
          {platformFromUrl(profileUrl)} <ExternalLink size={12} />
        </span>
        <span className="block truncate text-xs text-[#77736b]">
          {profileLabel(profileUrl)} · {sourceLabel}
        </span>
      </a>
      <form action={removeBrandSocialProfile}>
        <input type="hidden" name="brandId" value={brandId} />
        <input type="hidden" name="profileUrl" value={profileUrl} />
        <input type="hidden" name="sourceKey" value={sourceKey} />
        <button className="text-xs font-semibold text-[#9b4b3a] hover:text-[#752f21]">
          {removeLabel}
        </button>
      </form>
    </div>
  );
}
