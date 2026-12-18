import Link from "next/link";
import { Bell, ChevronDown, CreditCard, Settings, UserRound } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import {
  markAllNotificationsRead,
  openNotification,
} from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";

export type HeaderNotification = {
  id: string;
  title: string;
  message?: string | null;
  actionUrl?: string | null;
  readAt?: string | null;
  createdAt: string;
};

export function NotificationsMenu({
  notifications,
}: {
  notifications: HeaderNotification[];
}) {
  const unreadCount = notifications.filter((item) => !item.readAt).length;

  return (
    <details className="group relative z-[60]">
      <summary
        className="relative grid size-10 cursor-pointer list-none place-items-center rounded-full bg-[#f6f5f8] text-[#35313e] transition hover:bg-[#eceaf0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d3b8e] [&::-webkit-details-marker]:hidden"
        aria-label={
          unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"
        }
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="absolute right-0 top-0 min-w-4 rounded-full bg-[#7b3fa0] px-1 text-center text-[10px] font-bold leading-4 text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </summary>
      <div className="absolute right-0 z-[70] mt-3 w-[360px] overflow-hidden rounded-2xl border border-[#e7e4eb] bg-white shadow-[0_24px_70px_rgba(25,19,50,.18)]">
        <div className="flex items-center justify-between border-b border-[#efedf3] px-4 py-3">
          <div>
            <p className="font-semibold text-[#25222b]">Notifications</p>
            <p className="text-xs text-[#827e89]">
              {unreadCount ? `${unreadCount} unread` : "You’re all caught up"}
            </p>
          </div>
          {unreadCount > 0 && (
            <form action={markAllNotificationsRead}>
              <button
                type="submit"
                className="text-xs font-semibold text-[#673c82] hover:underline"
              >
                Mark all read
              </button>
            </form>
          )}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {notifications.length ? (
            notifications.map((notification) => (
              <form
                key={notification.id}
                action={openNotification.bind(
                  null,
                  notification.id,
                  notification.actionUrl ?? null,
                )}
              >
                <button
                  type="submit"
                  className={`block w-full border-b border-[#f1eff4] px-4 py-3 text-left transition last:border-0 hover:bg-[#faf8fc] ${
                    notification.readAt ? "bg-white" : "bg-[#fbf7ff]"
                  }`}
                >
                  <span className="flex items-start gap-3">
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        notification.readAt ? "bg-transparent" : "bg-[#8e4fb5]"
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-[#29252f]">
                        {notification.title}
                      </span>
                      {notification.message && (
                        <span className="mt-0.5 block line-clamp-2 text-xs leading-5 text-[#77727e]">
                          {notification.message}
                        </span>
                      )}
                      <span className="mt-1 block text-[11px] text-[#9a96a0]">
                        {new Date(notification.createdAt).toLocaleString(
                          "en-GB",
                          {
                            dateStyle: "medium",
                            timeStyle: "short",
                          },
                        )}
                      </span>
                    </span>
                  </span>
                </button>
              </form>
            ))
          ) : (
            <div className="px-6 py-10 text-center">
              <Bell className="mx-auto text-[#aaa5af]" size={24} />
              <p className="mt-3 text-sm font-semibold text-[#4b4650]">
                No notifications yet
              </p>
              <p className="mt-1 text-xs text-[#85808b]">
                Updates about creatives and scans will appear here.
              </p>
            </div>
          )}
        </div>
      </div>
    </details>
  );
}

export function AccountMenu({
  displayName,
  userEmail,
  canManageWorkspace = false,
}: {
  displayName?: string;
  userEmail?: string;
  canManageWorkspace?: boolean;
}) {
  const label = displayName?.trim() || userEmail?.split("@")[0] || "Account";

  return (
    <details className="group relative z-[60]">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm font-semibold text-[#35313e] transition hover:bg-[#f6f5f8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6d3b8e] [&::-webkit-details-marker]:hidden">
        <span className="grid size-9 place-items-center rounded-full bg-[#ece0ff] text-sm font-bold text-[#5c347a]">
          {label.slice(0, 1).toUpperCase()}
        </span>
        <span className="max-w-28 truncate">{label}</span>
        <ChevronDown size={14} className="transition group-open:rotate-180" />
      </summary>
      <div className="absolute bottom-full left-0 z-[70] mb-3 w-64 rounded-2xl border border-[#e7e4eb] bg-white p-2 shadow-[0_24px_70px_rgba(25,19,50,.18)]">
        <div className="border-b border-[#efedf3] px-3 py-2.5">
          <p className="truncate text-sm font-semibold text-[#29252f]">
            {label}
          </p>
          <p className="mt-0.5 truncate text-xs text-[#817c87]">{userEmail}</p>
        </div>
        <Link
          href="/app/settings/account"
          className="mt-1 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#4b4650] hover:bg-[#f7f5f8]"
        >
          <UserRound size={17} />
          Account settings
        </Link>
        {canManageWorkspace && (
          <Link
            href="/app/settings"
            className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#4b4650] hover:bg-[#f7f5f8]"
          >
            <Settings size={17} />
            Workspace settings
          </Link>
        )}
        <Link
          href="/app/settings/billing"
          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#4b4650] hover:bg-[#f7f5f8]"
        >
          <CreditCard size={17} />
          Billing
        </Link>
        <form action={signOut} className="mt-1 border-t border-[#efedf3] pt-1">
          <Button
            type="submit"
            variant="ghost"
            className="w-full justify-start"
          >
            Sign out
          </Button>
        </form>
      </div>
    </details>
  );
}
