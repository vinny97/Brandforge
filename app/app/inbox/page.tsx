import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Inbox as InboxIcon,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Send,
  Sparkles,
  Star,
} from "lucide-react";
import {
  draftInboxReplyAction,
  markInboxThreadAction,
  sendInboxReplyAction,
  syncInboxAction,
} from "@/app/actions/inbox";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isInboxEnabled } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = {
  title: "Inbox | BrandForge",
  description:
    "Reply to Instagram and Facebook comments and direct messages from one inbox.",
};

type InboxTab = "messages" | "comments" | "reviews";
type InboxKind = "MESSAGE" | "COMMENT" | "REVIEW";

type ThreadRow = {
  id: string;
  provider: string;
  kind: InboxKind;
  subject: string | null;
  last_message_preview: string | null;
  participant_name: string | null;
  participant_external_id: string | null;
  status: string;
  unread_count: number;
  sentiment: string;
  requires_attention: boolean;
  ai_draft: string | null;
  last_message_at: string | null;
  last_inbound_at: string | null;
  external_post_url: string | null;
};

type MessageRow = {
  id: string;
  direction: string;
  body: string;
  author_name: string | null;
  sent_at: string;
  permalink: string | null;
};

type ConnectionRow = {
  id: string;
  provider: string;
  status: string;
  account_name: string | null;
  account_external_id: string | null;
  composio_connected_account_id: string | null;
  inbox_last_synced_at: string | null;
  inbox_last_sync_error: string | null;
};

const TAB_CONFIG: Record<
  InboxTab,
  { label: string; kind: InboxKind; icon: typeof MessageCircle }
> = {
  messages: { label: "Messages", kind: "MESSAGE", icon: MessageCircle },
  comments: { label: "Comments", kind: "COMMENT", icon: MessageSquareText },
  reviews: { label: "Reviews", kind: "REVIEW", icon: Star },
};

function parseTab(value?: string): InboxTab {
  return value === "comments" || value === "reviews" ? value : "messages";
}

function channelLabel(provider: string) {
  if (provider === "INSTAGRAM") return "Instagram";
  if (provider === "FACEBOOK") return "Facebook";
  return provider
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}

function channelPillClass(provider: string) {
  if (provider === "INSTAGRAM")
    return "bg-[#FCE7F3] text-[#9D174D] ring-[#F9A8D4]/50";
  if (provider === "FACEBOOK")
    return "bg-[#DBEAFE] text-[#1E40AF] ring-[#93C5FD]/50";
  return "bg-[#F4F4F5] text-[#52525B] ring-[#D4D4D8]/60";
}

function initials(name: string | null | undefined) {
  const clean = (name ?? "").replace(/^@/, "").trim();
  if (!clean) return "?";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts.at(-1)![0] ?? ""}`.toUpperCase();
}

function formatWhen(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/London",
  }).format(date);
}

function sentimentLabel(sentiment: string) {
  if (sentiment === "QUESTION") return "Question";
  if (sentiment === "NEGATIVE") return "Needs care";
  if (sentiment === "POSITIVE") return "Positive";
  return null;
}

function sentimentClass(sentiment: string) {
  if (sentiment === "NEGATIVE")
    return "bg-[#FEE2E2] text-[#991B1B]";
  if (sentiment === "QUESTION")
    return "bg-[#FEF3C7] text-[#92400E]";
  return "bg-[#DCFCE7] text-[#166534]";
}

function inboxHref(input: {
  tab: InboxTab;
  threadId?: string;
  status?: "open" | "all";
}) {
  const params = new URLSearchParams();
  params.set("tab", input.tab);
  if (input.threadId) params.set("thread", input.threadId);
  if (input.status === "all") params.set("status", "all");
  return `/app/inbox?${params.toString()}`;
}

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const readParam = (key: string) => {
    const value = params[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const tab = parseTab(readParam("tab"));
  const statusFilter = readParam("status") === "all" ? "all" : "open";
  const requestedThreadId = readParam("thread");

  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) redirect("/app/onboarding");
  if (!isInboxEnabled()) redirect("/app");

  const database = createSupabaseAdminClient();
  const workspaceId = membership.workspace_id;
  const [{ data: threadsData, error: threadsError }, { data: connectionsData }] =
    await Promise.all([
      database
        .from("inbox_threads")
        .select(
          "id,provider,kind,subject,last_message_preview,participant_name,participant_external_id,status,unread_count,sentiment,requires_attention,ai_draft,last_message_at,last_inbound_at,external_post_url",
        )
        .eq("workspace_id", workspaceId)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(200),
      database
        .from("social_connections")
        .select(
          "id,provider,status,account_name,account_external_id,composio_connected_account_id,inbox_last_synced_at,inbox_last_sync_error",
        )
        .eq("workspace_id", workspaceId)
        .in("provider", ["INSTAGRAM", "FACEBOOK"])
        .order("updated_at", { ascending: false }),
    ]);
  if (threadsError) throw threadsError;

  const threads = (threadsData ?? []) as ThreadRow[];
  const connections = (connectionsData ?? []) as ConnectionRow[];
  const activeConnections = connections.filter(
    (connection) =>
      connection.status === "ACTIVE" &&
      connection.account_external_id &&
      connection.composio_connected_account_id,
  );
  const providerLabel = activeConnections.length
    ? activeConnections
        .map(
          (connection) =>
            `${channelLabel(connection.provider)}${connection.account_name ? ` (${connection.account_name})` : ""}`,
        )
        .join(", ")
    : "No Instagram or Facebook account connected yet";

  const kindThreads = threads.filter(
    (thread) => thread.kind === TAB_CONFIG[tab].kind,
  );
  const visibleThreads = kindThreads.filter((thread) =>
    statusFilter === "all" ? true : thread.status === "OPEN",
  );
  const selectedThread =
    (requestedThreadId
      ? visibleThreads.find((thread) => thread.id === requestedThreadId) ??
        kindThreads.find((thread) => thread.id === requestedThreadId)
      : undefined) ?? visibleThreads[0];

  const { data: messagesData, error: messagesError } = selectedThread
    ? await database
        .from("inbox_messages")
        .select("id,direction,body,author_name,sent_at,permalink")
        .eq("thread_id", selectedThread.id)
        .eq("workspace_id", workspaceId)
        .order("sent_at", { ascending: true })
        .limit(200)
    : { data: [], error: null };
  if (messagesError) throw messagesError;
  const messages = (messagesData ?? []) as MessageRow[];

  const unreadFor = (targetTab: InboxTab) =>
    threads
      .filter(
        (thread) =>
          thread.kind === TAB_CONFIG[targetTab].kind &&
          thread.status === "OPEN" &&
          thread.unread_count > 0,
      )
      .reduce((total, thread) => total + thread.unread_count, 0);

  const errorMessage = readParam("error");
  const sent = readParam("sent") === "1";
  const drafted = readParam("drafted") === "1";
  const checked = readParam("checked");
  const added = readParam("added");
  const skipped = readParam("skipped");
  const lastSynced = connections
    .map((connection) => connection.inbox_last_synced_at)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);
  const syncErrors = connections
    .map((connection) => connection.inbox_last_sync_error)
    .filter((value): value is string => Boolean(value));

  return (
    <div className="mx-auto max-w-[1280px] pb-16 text-[#18181B]">
      <header className="flex flex-col justify-between gap-4 border-b border-zinc-900/[0.08] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-[12px] font-medium text-[#71717A]">
            Unified social inbox
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-[26px] font-semibold tracking-[-0.025em] text-[#18181B] sm:text-[28px]">
            Inbox
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#52525B]">
            Reply to comments and direct messages from your connected channels
            without switching apps.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <form action={syncInboxAction}>
            <input type="hidden" name="tab" value={tab} />
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-2 rounded-[10px] border border-[#18181B]/[0.12] bg-white px-3.5 text-[13px] font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F5]"
            >
              <RefreshCw size={14} />
              Check now
            </button>
          </form>
          <Link
            href="/app/settings"
            className="inline-flex h-9 items-center rounded-[10px] bg-[#18181B] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#27272A]"
          >
            Manage connections
          </Link>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-[#71717A]">
        <span>
          <span className="font-medium text-[#52525B]">Inbox channels:</span>{" "}
          {providerLabel}
        </span>
        {lastSynced && <span>Last checked {formatWhen(lastSynced)}</span>}
      </div>

      {sent && (
        <p
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          <CheckCircle2 size={17} /> Reply sent.
        </p>
      )}
      {drafted && (
        <p
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl bg-[#EEF2FF] px-4 py-3 text-sm text-[#3730A3]"
        >
          <Sparkles size={16} /> Draft ready. Review and edit it before sending.
        </p>
      )}
      {checked !== undefined && !errorMessage && (
        <p
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          <CheckCircle2 size={17} />
          {checked === "0"
            ? skipped === "1"
              ? "Inbox is already up to date."
              : "No active Instagram or Facebook accounts to check."
            : `Checked ${checked} channel${checked === "1" ? "" : "s"}${added && added !== "0" ? ` — ${added} new message${added === "1" ? "" : "s"}` : " — no new messages"}.`}
        </p>
      )}
      {errorMessage && (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          {errorMessage}
        </p>
      )}
      {!errorMessage && syncErrors.length > 0 && (
        <p
          role="status"
          className="mt-4 flex items-start gap-2 rounded-xl bg-[#FFFBEB] px-4 py-3 text-sm text-[#92400E]"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          Some recent checks reported an issue: {syncErrors[0]}
        </p>
      )}

      <section className="mt-5 overflow-hidden rounded-2xl border border-zinc-900/[0.09] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900/[0.08] px-3 sm:px-4">
          <nav className="flex items-center gap-1" aria-label="Inbox views">
            {(Object.keys(TAB_CONFIG) as InboxTab[]).map((targetTab) => {
              const config = TAB_CONFIG[targetTab];
              const Icon = config.icon;
              const active = tab === targetTab;
              const unread = unreadFor(targetTab);
              return (
                <Link
                  key={targetTab}
                  href={inboxHref({
                    tab: targetTab,
                    status: statusFilter === "all" ? "all" : "open",
                  })}
                  className={`relative inline-flex h-12 items-center gap-2 px-3 text-[13.5px] font-medium transition-colors ${
                    active
                      ? "text-[#18181B]"
                      : "text-[#71717A] hover:text-[#18181B]"
                  }`}
                >
                  <Icon size={16} />
                  {config.label}
                  {unread > 0 && (
                    <span className="rounded-full bg-[#EA5837] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                      {unread}
                    </span>
                  )}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[#EA5837]" />
                  )}
                </Link>
              );
            })}
          </nav>
          {tab !== "reviews" && (
            <div className="flex items-center rounded-lg bg-[#F4F4F5] p-0.5 text-[12px]">
              {(["open", "all"] as const).map((targetStatus) => (
                <Link
                  key={targetStatus}
                  href={inboxHref({
                    tab,
                    status: targetStatus,
                    threadId:
                      targetStatus === statusFilter
                        ? selectedThread?.id
                        : undefined,
                  })}
                  className={`rounded-md px-2.5 py-1 font-medium capitalize transition-colors ${
                    statusFilter === targetStatus
                      ? "bg-white text-[#18181B] shadow-sm"
                      : "text-[#71717A] hover:text-[#18181B]"
                  }`}
                >
                  {targetStatus}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="grid lg:grid-cols-[350px_minmax(0,1fr)]">
          <aside className="border-b border-zinc-900/[0.08] lg:min-h-[600px] lg:border-b-0 lg:border-r">
            {visibleThreads.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <div className="mx-auto grid size-11 place-items-center rounded-full bg-[#F4F4F5] text-[#71717A]">
                  {tab === "reviews" ? (
                    <Star size={20} />
                  ) : (
                    <InboxIcon size={20} />
                  )}
                </div>
                <p className="mt-3 text-sm font-medium text-[#18181B]">
                  {tab === "reviews"
                    ? "No reviews yet"
                    : statusFilter === "open" && kindThreads.length > 0
                      ? "Nothing open"
                      : activeConnections.length === 0
                        ? "Connect a channel to get started"
                        : "No conversations yet"}
                </p>
                <p className="mx-auto mt-1 max-w-[230px] text-[12.5px] leading-relaxed text-[#71717A]">
                  {tab === "reviews"
                    ? "Google and Facebook reviews aren't available in this version. Your Messages and Comments are ready in the other tabs."
                    : statusFilter === "open" && kindThreads.length > 0
                      ? "Switch to All to see resolved conversations."
                      : activeConnections.length === 0
                        ? "Connect an Instagram or Facebook account in Integrations, then check the inbox."
                        : "New comments and direct messages will appear here after the next check."}
                </p>
                {activeConnections.length === 0 && tab !== "reviews" && (
                  <Link
                    href="/app/settings"
                    className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#EA5837] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#D44828]"
                  >
                    Open Integrations
                  </Link>
                )}
              </div>
            ) : (
              <ul className="divide-y divide-zinc-900/[0.06]">
                {visibleThreads.map((thread) => {
                  const active = selectedThread?.id === thread.id;
                  const sentiment = sentimentLabel(thread.sentiment);
                  return (
                    <li key={thread.id}>
                      <Link
                        href={inboxHref({
                          tab,
                          threadId: thread.id,
                          status: statusFilter === "all" ? "all" : "open",
                        })}
                        className={`block px-4 py-3.5 transition-colors ${
                          active
                            ? "bg-[#FFF8F5] shadow-[inset_2px_0_0_#EA5837]"
                            : "hover:bg-[#FAF9F7]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#F4F4F5] text-[13px] font-semibold text-[#52525B]">
                            {initials(thread.participant_name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-[13.5px] font-semibold text-[#18181B]">
                                {thread.participant_name?.trim() ||
                                  "Unknown customer"}
                              </p>
                              <span className="shrink-0 text-[11px] text-[#71717A]">
                                {formatWhen(thread.last_message_at)}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${channelPillClass(thread.provider)}`}
                              >
                                {channelLabel(thread.provider)}
                              </span>
                              {thread.kind === "COMMENT" &&
                                thread.subject && (
                                  <span className="truncate text-[11px] text-[#71717A]">
                                    on “{thread.subject}”
                                  </span>
                                )}
                              {sentiment && thread.status === "OPEN" && (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${sentimentClass(thread.sentiment)}`}
                                >
                                  {sentiment}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-[#52525B]">
                              {thread.last_message_preview ??
                                (thread.kind === "MESSAGE"
                                  ? "Open conversation"
                                  : "Open comments")}
                            </p>
                            <div className="mt-1 flex items-center gap-2">
                              {thread.status === "RESOLVED" && (
                                <span className="text-[11px] font-medium text-[#2e7d32]">
                                  Resolved
                                </span>
                              )}
                              {thread.unread_count > 0 && (
                                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#EA5837] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                                  {thread.unread_count}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <main className="flex min-h-[600px] flex-col">
            {!selectedThread ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
                <div className="grid size-12 place-items-center rounded-full bg-[#FFF1EC] text-[#EA5837]">
                  {tab === "reviews" ? (
                    <Star size={22} />
                  ) : (
                    <MessageCircle size={22} />
                  )}
                </div>
                <h2 className="mt-3 text-[17px] font-semibold tracking-[-0.02em]">
                  {tab === "reviews"
                    ? "Reviews are coming next"
                    : activeConnections.length === 0
                      ? "Connect a channel to start your inbox"
                      : "No conversation selected"}
                </h2>
                <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-[#71717A]">
                  {tab === "reviews"
                    ? "Review replies need a supported review source. Facebook deprecated its Page reviews API and Google Business Profile isn't connected yet, so we've left the tab ready for when it is."
                    : activeConnections.length === 0
                      ? "Connect an Instagram or Facebook account and BrandForge will pull in comments and direct messages for you to answer here."
                      : "Choose a conversation from the list to read it and reply."}
                </p>
                {activeConnections.length === 0 && tab !== "reviews" && (
                  <Link
                    href="/app/settings"
                    className="mt-4 inline-flex h-9 items-center rounded-lg bg-[#EA5837] px-3.5 text-[12.5px] font-medium text-white hover:bg-[#D44828]"
                  >
                    Connect a channel
                  </Link>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-900/[0.08] px-5 py-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="grid size-10 shrink-0 place-items-center rounded-full bg-[#F4F4F5] text-[13px] font-semibold text-[#52525B]">
                      {initials(selectedThread.participant_name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="truncate text-[15px] font-semibold text-[#18181B]">
                          {selectedThread.participant_name?.trim() ||
                            "Unknown customer"}
                        </h2>
                        <span
                          className={`inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${channelPillClass(selectedThread.provider)}`}
                        >
                          {channelLabel(selectedThread.provider)}
                        </span>
                        {sentimentLabel(selectedThread.sentiment) && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${sentimentClass(selectedThread.sentiment)}`}
                          >
                            {sentimentLabel(selectedThread.sentiment)}
                          </span>
                        )}
                      </div>
                      {selectedThread.kind === "COMMENT" &&
                        selectedThread.subject && (
                          <p className="mt-0.5 truncate text-[12px] text-[#71717A]">
                            Comments on “{selectedThread.subject}”
                          </p>
                        )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedThread.external_post_url && (
                      <a
                        href={selectedThread.external_post_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#18181B]/[0.12] px-2.5 text-[12px] font-medium text-[#52525B] hover:bg-[#FAF9F7]"
                      >
                        View post <ExternalLink size={13} />
                      </a>
                    )}
                    <form action={markInboxThreadAction}>
                      <input type="hidden" name="tab" value={tab} />
                      <input
                        type="hidden"
                        name="threadId"
                        value={selectedThread.id}
                      />
                      <input
                        type="hidden"
                        name="action"
                        value={
                          selectedThread.status === "RESOLVED"
                            ? "reopen"
                            : "resolve"
                        }
                      />
                      <button
                        type="submit"
                        className="inline-flex h-8 items-center rounded-lg border border-[#18181B]/[0.12] px-2.5 text-[12px] font-medium text-[#52525B] hover:bg-[#FAF9F7]"
                      >
                        {selectedThread.status === "RESOLVED"
                          ? "Reopen"
                          : "Mark resolved"}
                      </button>
                    </form>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto bg-[#FAF9F7] px-5 py-5 lg:max-h-[430px]">
                  {messages.map((message) => {
                    const outbound = message.direction === "OUTBOUND";
                    return (
                      <div
                        key={message.id}
                        className={`flex ${outbound ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-sm ${
                            outbound
                              ? "rounded-br-md bg-[#EA5837] text-white"
                              : "rounded-bl-md border border-zinc-900/[0.08] bg-white text-[#18181B]"
                          }`}
                        >
                          {!outbound && message.author_name && (
                            <p className="mb-1 text-[11px] font-semibold text-[#71717A]">
                              {message.author_name}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">
                            {message.body}
                          </p>
                          <p
                            className={`mt-1 text-[10.5px] ${outbound ? "text-white/80" : "text-[#71717A]"}`}
                          >
                            {formatWhen(message.sent_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {selectedThread.kind === "REVIEW" ? (
                  <div className="border-t border-zinc-900/[0.08] px-5 py-4 text-[13px] text-[#71717A]">
                    Review replies are not available yet.
                  </div>
                ) : (
                  <div className="border-t border-zinc-900/[0.08] px-5 py-4">
                    <form action={sendInboxReplyAction}>
                      <input type="hidden" name="tab" value={tab} />
                      <input
                        type="hidden"
                        name="threadId"
                        value={selectedThread.id}
                      />
                      <label
                        htmlFor="inbox-reply"
                        className="sr-only"
                      >
                        Reply
                      </label>
                      <textarea
                        key={`${selectedThread.id}:${selectedThread.ai_draft ?? ""}`}
                        id="inbox-reply"
                        name="body"
                        rows={3}
                        maxLength={1000}
                        defaultValue={selectedThread.ai_draft ?? ""}
                        placeholder={
                          selectedThread.kind === "COMMENT"
                            ? "Write a public reply…"
                            : "Write a direct message…"
                        }
                        className="w-full resize-y rounded-xl border border-[#18181B]/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#18181B] outline-none placeholder:text-[#A1A1AA] focus:border-[#EA5837] focus:ring-2 focus:ring-[#EA5837]/15"
                      />
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11.5px] text-[#71717A]">
                          {selectedThread.kind === "COMMENT"
                            ? "This posts a public reply from your connected account."
                            : "This sends a direct message from your connected account."}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            formAction={draftInboxReplyAction}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#18181B]/[0.12] bg-white px-3 text-[12.5px] font-medium text-[#18181B] hover:bg-[#FAF9F7]"
                          >
                            <Sparkles size={14} className="text-[#EA5837]" />
                            {selectedThread.ai_draft
                              ? "Redraft with AI"
                              : "Draft with AI"}
                          </button>
                          <button
                            type="submit"
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#EA5837] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#D44828]"
                          >
                            <Send size={14} /> Send reply
                          </button>
                        </div>
                      </div>
                    </form>
                    <p className="mt-2 text-[11px] text-[#A1A1AA]">
                      AI drafts are suggestions only. Nothing sends until you
                      press Send reply.
                    </p>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </section>
    </div>
  );
}
