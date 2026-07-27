import Link from "next/link";
import { Camera, CheckCircle2, LockKeyhole, Music2, Zap } from "lucide-react";
import { FaLinkedinIn } from "react-icons/fa6";
import { SiX, SiYoutube } from "react-icons/si";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { saveWorkspaceAutomation } from "@/app/actions/posts";

function DisconnectButton({
  workspaceId,
  connectionId,
}: {
  workspaceId: string;
  connectionId: string;
}) {
  return (
    <form action="/app/settings/connections/disconnect" method="post">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="connectionId" value={connectionId} />
      <Button
        type="submit"
        variant="outline"
        className="border-[#ead6d1] text-[#a53b25] hover:bg-[#fff4f1]"
      >
        Disconnect
      </Button>
    </form>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    instagram?: string;
    tiktok?: string;
    twitter?: string;
    youtube?: string;
    linkedin?: string;
    automation?: string;
    disconnected?: string;
    disconnect?: string;
  }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const params = await searchParams;
  const { data: socialConnections } = membership
    ? await createSupabaseAdminClient()
        .from("social_connections")
        .select("id, provider, status, account_name, last_verified_at")
        .eq("workspace_id", membership.workspace_id)
        .in("provider", [
          "INSTAGRAM",
          "TIKTOK",
          "TWITTER",
          "YOUTUBE",
          "LINKEDIN",
        ])
        .order("updated_at", { ascending: false })
    : { data: [] };
  const activeConnection = (provider: string) =>
    socialConnections?.find(
      (connection) =>
        connection.provider === provider && connection.status === "ACTIVE",
    );
  const activeInstagram = activeConnection("INSTAGRAM");
  const activeTikTok = activeConnection("TIKTOK");
  const activeTwitter = activeConnection("TWITTER");
  const activeYouTube = activeConnection("YOUTUBE");
  const activeLinkedIn = activeConnection("LINKEDIN");
  const { data: settings } = membership
    ? await createSupabaseAdminClient()
        .from("workspace_settings")
        .select("*")
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle()
    : { data: null };

  return (
    <div className="max-w-4xl">
      <Card className="p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#77736b]">
          Signed in as
        </p>
        <p className="mt-2 font-semibold">{user.email}</p>
      </Card>

      {params.automation === "saved" && (
        <p
          role="status"
          className="mt-5 flex items-center gap-2 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          <CheckCircle2 size={17} /> Autopilot preferences saved.
        </p>
      )}
      {params.disconnected && (
        <p
          role="status"
          className="mt-5 flex items-center gap-2 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          <CheckCircle2 size={17} /> {params.disconnected.toLowerCase()} has
          been disconnected.
        </p>
      )}
      {params.disconnect === "failed" && (
        <p
          role="alert"
          className="mt-5 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          We could not disconnect that account. Please try again.
        </p>
      )}

      {membership && (
        <Card className="mt-8 p-6 sm:p-7">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
              <Zap />
            </span>
            <div>
              <h2 className="text-2xl font-semibold tracking-[-.04em]">
                Autopilot
              </h2>
              <p className="mt-1 text-sm leading-6 text-[#6c6962]">
                Choose whether BrandForge only creates drafts or also places
                them into your publishing calendar.
              </p>
            </div>
          </div>
          <form action={saveWorkspaceAutomation} className="mt-7 grid gap-6">
            <input
              type="hidden"
              name="workspaceId"
              value={membership.workspace_id}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="cursor-pointer rounded-2xl border border-[#d9d7d0] p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:ring-2 has-[:checked]:ring-[#ff5c35]/15">
                <input
                  className="mr-2 accent-[#ff5c35]"
                  type="radio"
                  name="autopilotEnabled"
                  value="false"
                  defaultChecked={!settings?.autopilot_enabled}
                />
                <strong>Manual planning</strong>
                <span className="mt-2 block text-sm leading-6 text-[#6c6962]">
                  New creative arrives as a draft. Your team schedules it.
                </span>
              </label>
              <label className="cursor-pointer rounded-2xl border border-[#d9d7d0] p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:ring-2 has-[:checked]:ring-[#ff5c35]/15">
                <input
                  className="mr-2 accent-[#ff5c35]"
                  type="radio"
                  name="autopilotEnabled"
                  value="true"
                  defaultChecked={settings?.autopilot_enabled}
                />
                <strong>Autopilot calendar</strong>
                <span className="mt-2 block text-sm leading-6 text-[#6c6962]">
                  New creative is assigned the next available publishing slot.
                </span>
              </label>
            </div>
            <div className="grid gap-5 sm:grid-cols-3">
              <FormField label="Posts per week" htmlFor="postsPerWeek">
                <select
                  id="postsPerWeek"
                  name="postsPerWeek"
                  defaultValue={String(settings?.posts_per_week ?? 3)}
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Publishing time" htmlFor="defaultPostTime">
                <Input
                  id="defaultPostTime"
                  name="defaultPostTime"
                  type="time"
                  defaultValue={String(
                    settings?.default_post_time ?? "09:00",
                  ).slice(0, 5)}
                />
              </FormField>
              <FormField label="Timezone" htmlFor="timezone">
                <select
                  id="timezone"
                  name="timezone"
                  defaultValue={settings?.timezone ?? "Europe/London"}
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  <option value="Europe/London">London</option>
                  <option value="America/New_York">New York</option>
                  <option value="America/Los_Angeles">Los Angeles</option>
                  <option value="Australia/Sydney">Sydney</option>
                  <option value="UTC">UTC</option>
                </select>
              </FormField>
            </div>
            <label className="flex items-start gap-3 rounded-2xl bg-[#f6f4ee] p-4 text-sm">
              <input
                className="mt-1 accent-[#ff5c35]"
                type="checkbox"
                name="approvalRequired"
                defaultChecked={settings?.approval_required !== false}
              />
              <span>
                <strong className="block">
                  Require approval before publishing
                </strong>
                <span className="mt-1 block text-[#6c6962]">
                  Scheduled posts pause safely until an owner, admin or editor
                  approves them.
                </span>
              </span>
            </label>
            <Button type="submit" className="w-fit">
              Save autopilot plan
            </Button>
          </form>
        </Card>
      )}

      <div className="mt-9">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Connections
        </h2>
        <p className="mt-2 text-sm text-[#6c6962]">
          Connect accounts securely now; publishing controls remain a separate
          approval step.
        </p>
      </div>
      {params.instagram === "failed" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          Instagram could not be verified. Confirm that it is a Business or
          Creator account managed through Meta.
        </p>
      )}
      {params.instagram === "configuration" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          Instagram is not configured for the Brandforge Composio project. Add
          BrandForge&apos;s own project API key and Instagram auth config before
          connecting an account.
        </p>
      )}
      {params.instagram === "active" && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          Instagram is connected and verified.
        </p>
      )}
      {params.tiktok === "failed" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          TikTok could not be verified. Please try again with an account allowed
          by the TikTok sandbox.
        </p>
      )}
      {params.tiktok === "configuration" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          TikTok is not configured for the Brandforge Composio project. Add the
          TikTok auth-config ID in Render before connecting an account.
        </p>
      )}
      {params.tiktok === "active" && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          TikTok is connected and verified.
        </p>
      )}
      {params.twitter === "failed" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          X / Twitter could not be verified. Please try connecting the account
          again.
        </p>
      )}
      {params.twitter === "configuration" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          X / Twitter is not configured for the BrandForge Composio project.
        </p>
      )}
      {params.twitter === "active" && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          X / Twitter is connected and verified.
        </p>
      )}
      {params.youtube === "failed" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          YouTube could not be verified. Please try connecting the channel
          again.
        </p>
      )}
      {params.youtube === "configuration" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          YouTube is not configured for the BrandForge Composio project.
        </p>
      )}
      {params.youtube === "active" && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          YouTube is connected and verified.
        </p>
      )}
      {params.linkedin === "failed" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          LinkedIn could not be verified. Please try connecting the account
          again.
        </p>
      )}
      {params.linkedin === "configuration" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          LinkedIn needs a Composio auth configuration before accounts can be
          connected.
        </p>
      )}
      {params.linkedin === "active" && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          LinkedIn is connected and verified.
        </p>
      )}
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#f3e8ff] text-[#7e22ce]">
              <Camera />
            </span>
            <div>
              <h3 className="font-semibold">Instagram</h3>
              <p className="mt-1 text-sm text-[#77736b]">
                {activeInstagram
                  ? `Connected as ${activeInstagram.account_name || "a verified professional account"}`
                  : "Business and Creator accounts"}
              </p>
            </div>
          </div>
          {activeInstagram ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-[#e8f5e9] px-4 py-2 text-sm font-semibold text-[#2e7d32]">
                Connected
              </span>
              <DisconnectButton
                workspaceId={membership!.workspace_id}
                connectionId={activeInstagram.id}
              />
            </div>
          ) : (
            <form
              action="/app/settings/connections/instagram/start"
              method="post"
            >
              <Button type="submit">Connect Instagram</Button>
            </form>
          )}
        </div>
        <div className="mt-5 flex items-start gap-3 border-t border-[#e5e2da] pt-5 text-xs leading-5 text-[#77736b]">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} />
          <p>
            OAuth is hosted by Composio. BrandForge stores the connection
            identifier and account status only, not Meta access or refresh
            tokens. The MVP publishes content only; it does not read or manage
            Instagram comments or direct messages.
          </p>
        </div>
      </Card>
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#0a66c2] text-white">
              <FaLinkedinIn />
            </span>
            <div>
              <h3 className="font-semibold">LinkedIn</h3>
              <p className="mt-1 text-sm text-[#77736b]">
                {activeLinkedIn
                  ? activeLinkedIn.account_name || "Connected LinkedIn account"
                  : "Connect a LinkedIn profile or organisation"}
              </p>
            </div>
          </div>
          {activeLinkedIn ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-[#e8f5e9] px-4 py-2 text-sm font-semibold text-[#2e7d32]">
                Connected
              </span>
              <DisconnectButton
                workspaceId={membership!.workspace_id}
                connectionId={activeLinkedIn.id}
              />
            </div>
          ) : (
            <form
              action="/app/settings/connections/linkedin/start"
              method="post"
            >
              <Button type="submit">Connect LinkedIn</Button>
            </form>
          )}
        </div>
        <div className="mt-5 flex items-start gap-3 border-t border-[#e5e2da] pt-5 text-xs leading-5 text-[#77736b]">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} />
          <p>
            LinkedIn authorization is hosted by Composio. Add the BrandForge
            LinkedIn auth configuration before using this connection.
          </p>
        </div>
      </Card>
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#181816] text-white">
              <Music2 />
            </span>
            <div>
              <h3 className="font-semibold">TikTok</h3>
              <p className="mt-1 text-sm text-[#77736b]">
                {activeTikTok
                  ? activeTikTok.account_name || "Connected TikTok account"
                  : "Connect your TikTok sandbox account"}
              </p>
            </div>
          </div>
          {activeTikTok ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-[#e8f5e9] px-4 py-2 text-sm font-semibold text-[#2e7d32]">
                Connected
              </span>
              <Link
                href="/app/tiktok-publish"
                className="rounded-full bg-[#181816] px-4 py-2 text-sm font-semibold text-white"
              >
                Publish video
              </Link>
              <DisconnectButton
                workspaceId={membership!.workspace_id}
                connectionId={activeTikTok.id}
              />
            </div>
          ) : (
            <form action="/app/settings/connections/tiktok/start" method="post">
              <Button type="submit">Connect TikTok</Button>
            </form>
          )}
        </div>
        <div className="mt-5 flex items-start gap-3 border-t border-[#e5e2da] pt-5 text-xs leading-5 text-[#77736b]">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} />
          <p>
            TikTok authorization is hosted by Composio. BrandForge stores only
            the connection identifier and status. Sandbox accounts are for
            testing; public customer connections will use the TikTok production
            app.
          </p>
        </div>
      </Card>
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#181816] text-white">
              <SiX />
            </span>
            <div>
              <h3 className="font-semibold">X / Twitter</h3>
              <p className="mt-1 text-sm text-[#77736b]">
                {activeTwitter
                  ? activeTwitter.account_name || "Connected X account"
                  : "Connect your X account securely"}
              </p>
            </div>
          </div>
          {activeTwitter ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-[#e8f5e9] px-4 py-2 text-sm font-semibold text-[#2e7d32]">
                Connected
              </span>
              <DisconnectButton
                workspaceId={membership!.workspace_id}
                connectionId={activeTwitter.id}
              />
            </div>
          ) : (
            <form
              action="/app/settings/connections/twitter/start"
              method="post"
            >
              <Button type="submit">Connect X</Button>
            </form>
          )}
        </div>
        <div className="mt-5 flex items-start gap-3 border-t border-[#e5e2da] pt-5 text-xs leading-5 text-[#77736b]">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} />
          <p>
            X authorization is hosted by Composio. BrandForge stores only the
            connection identifier and status; publishing controls remain
            separate.
          </p>
        </div>
      </Card>
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#ff0033] text-white">
              <SiYoutube />
            </span>
            <div>
              <h3 className="font-semibold">YouTube</h3>
              <p className="mt-1 text-sm text-[#77736b]">
                {activeYouTube
                  ? activeYouTube.account_name || "Connected YouTube channel"
                  : "Connect your YouTube channel securely"}
              </p>
            </div>
          </div>
          {activeYouTube ? (
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-[#e8f5e9] px-4 py-2 text-sm font-semibold text-[#2e7d32]">
                Connected
              </span>
              <DisconnectButton
                workspaceId={membership!.workspace_id}
                connectionId={activeYouTube.id}
              />
            </div>
          ) : (
            <form
              action="/app/settings/connections/youtube/start"
              method="post"
            >
              <Button type="submit">Connect YouTube</Button>
            </form>
          )}
        </div>
        <div className="mt-5 flex items-start gap-3 border-t border-[#e5e2da] pt-5 text-xs leading-5 text-[#77736b]">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} />
          <p>
            YouTube authorization is hosted by Composio. BrandForge stores only
            the connection identifier and status; publishing controls remain
            separate.
          </p>
        </div>
      </Card>
    </div>
  );
}
