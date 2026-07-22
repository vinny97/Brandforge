/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { listWorkspacePosts } from "@/lib/content/post-query";
import { formatDateKey, monthGrid } from "@/lib/content/scheduling";

const calendarStatus = {
  DRAFT: "bg-[#9b968e]",
  NEEDS_APPROVAL: "bg-[#d69816]",
  APPROVED: "bg-[#7862c7]",
  SCHEDULED: "bg-[#7862c7]",
  PUBLISHING: "bg-[#d69816]",
  PUBLISHED: "bg-[#3d8a55]",
  FAILED: "bg-[#c84d32]",
  CANCELLED: "bg-[#9b968e]",
};

function parseMonth(value?: string) {
  if (value && /^\d{4}-\d{2}$/.test(value)) {
    const [year, month] = value.split("-").map(Number);
    if (year >= 2020 && year <= 2100 && month >= 1 && month <= 12)
      return { year, monthIndex: month - 1 };
  }
  const now = new Date();
  return { year: now.getUTCFullYear(), monthIndex: now.getUTCMonth() };
}

function monthHref(year: number, monthIndex: number) {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return `/app/calendar?month=${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const { year, monthIndex } = parseMonth((await searchParams).month);
  const admin = createSupabaseAdminClient();
  const { data: settings } = membership
    ? await admin
        .from("workspace_settings")
        .select("timezone")
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle()
    : { data: null };
  const timezone = settings?.timezone ?? "Europe/London";
  const posts = membership
    ? await listWorkspacePosts(membership.workspace_id)
    : [];
  const scheduled = posts.filter(
    (post) =>
      post.scheduled_for && !["CANCELLED", "DRAFT"].includes(post.status),
  );
  const postsByDay = new Map<string, typeof scheduled>();
  for (const post of scheduled) {
    const key = formatDateKey(new Date(post.scheduled_for!), timezone);
    postsByDay.set(key, [...(postsByDay.get(key) ?? []), post]);
  }
  const days = monthGrid(year, monthIndex);
  const today = formatDateKey(new Date(), timezone);
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Publishing plan</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">Calendar</h1>
          <p className="mt-2 text-[#6c6962]">
            Review every scheduled and published Instagram post.
          </p>
        </div>
        <Link
          href="/app/create"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
        >
          <Plus size={17} /> Create post
        </Link>
      </div>
      <div className="mt-8 overflow-x-auto rounded-[24px] border border-[#d9d7d0] bg-white shadow-[0_18px_50px_rgba(30,27,21,.06)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e4e1da] px-5 py-4">
          <div className="flex items-center gap-2">
            <Link
              aria-label="Previous month"
              href={monthHref(year, monthIndex - 1)}
              className="grid size-10 place-items-center rounded-full border border-[#dedbd4]"
            >
              <ChevronLeft size={18} />
            </Link>
            <h2 className="min-w-44 text-center text-lg font-semibold">
              {new Intl.DateTimeFormat("en-GB", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              }).format(new Date(Date.UTC(year, monthIndex, 1)))}
            </h2>
            <Link
              aria-label="Next month"
              href={monthHref(year, monthIndex + 1)}
              className="grid size-10 place-items-center rounded-full border border-[#dedbd4]"
            >
              <ChevronRight size={18} />
            </Link>
          </div>
          <Link
            href="/app/calendar"
            className="rounded-full border border-[#dedbd4] px-4 py-2 text-sm font-semibold"
          >
            Today
          </Link>
        </div>
        <div className="grid min-w-[760px] grid-cols-7 border-b border-[#e4e1da] bg-[#faf9f6]">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
            <div
              key={day}
              className="px-2 py-3 text-center text-[10px] font-bold uppercase tracking-[.15em] text-[#8a857d]"
            >
              {day}
            </div>
          ))}
        </div>
        <div className="grid min-w-[760px] grid-cols-7">
          {days.map((day) => {
            const key = day.toISOString().slice(0, 10);
            const dayPosts = postsByDay.get(key) ?? [];
            const inMonth = day.getUTCMonth() === monthIndex;
            return (
              <div
                key={key}
                className={`min-h-28 border-b border-r border-[#e7e4dd] p-1.5 sm:min-h-36 sm:p-2 ${inMonth ? "bg-white" : "bg-[#faf9f6]"}`}
              >
                <div
                  className={`mb-1 grid size-7 place-items-center rounded-full text-xs font-semibold ${key === today ? "bg-[#ff5c35] text-white" : inMonth ? "text-[#4e4a44]" : "text-[#aaa69e]"}`}
                >
                  {day.getUTCDate()}
                </div>
                <div className="grid gap-1.5">
                  {dayPosts.slice(0, 3).map((post) => (
                    <Link
                      key={post.id}
                      href={`/app/projects/${post.project_id}`}
                      aria-label={`${post.status.replaceAll("_", " ")}: ${post.title}`}
                      className="group flex min-w-0 items-center gap-1.5 overflow-hidden rounded-lg border border-[#e2ded6] bg-[#f7f6f2] p-1 hover:border-[#c9c4ba]"
                    >
                      <span
                        className={`h-8 w-1 shrink-0 rounded-full ${calendarStatus[post.status]}`}
                      />
                      {post.imageUrl && (
                        <img
                          src={post.imageUrl}
                          alt=""
                          className="hidden size-7 shrink-0 rounded-md object-cover xl:block"
                        />
                      )}
                      <span className="block min-w-0 truncate text-[10px] font-semibold sm:text-xs">
                        {post.title}
                      </span>
                    </Link>
                  ))}
                  {dayPosts.length > 3 && (
                    <span className="px-1 text-[10px] font-semibold text-[#77736b]">
                      +{dayPosts.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
