"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import {
  BellRing,
  CheckCircle2,
  ChevronRight,
  CircleUserRound,
  Coins,
  CreditCard,
  ExternalLink,
  KeyRound,
  Landmark,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
  UsersRound,
} from "lucide-react";
import {
  updateAccountProfile,
  updateNotificationPreference,
  type AccountSettingsActionState,
} from "@/app/actions/account-settings";
import { requestPasswordReset } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast, toastError } from "@/lib/notifications/toast";

type Preference = {
  notificationType: string;
  emailEnabled: boolean;
  inAppEnabled: boolean;
};

export type AccountSettingsProps = {
  email: string;
  emailConfirmed: boolean;
  displayName: string;
  timezone: string;
  locale: string;
  workspace: { id: string; name: string; role: string } | null;
  subscription: {
    planName: string;
    price: string;
    status: string;
    periodEndsAt: string | null;
    cancelAtPeriodEnd: boolean;
    hasPortal: boolean;
    canManage: boolean;
  } | null;
  credits: {
    total: number;
    allowance: number;
    remainingMonthly: number;
    nextRefresh: string | null;
    transactions: Array<{
      id: string;
      description: string | null;
      type: string;
      amount: number;
      balance: number;
      createdAt: string;
    }>;
  } | null;
  preferences: Preference[];
};

const timezones = [
  ["Europe/London", "London (GMT / BST)"],
  ["Europe/Paris", "Paris (CET / CEST)"],
  ["Europe/Berlin", "Berlin (CET / CEST)"],
  ["America/New_York", "New York (ET)"],
  ["America/Chicago", "Chicago (CT)"],
  ["America/Los_Angeles", "Los Angeles (PT)"],
  ["Australia/Sydney", "Sydney (AET)"],
  ["Asia/Singapore", "Singapore (SGT)"],
  ["Asia/Tokyo", "Tokyo (JST)"],
  ["UTC", "UTC"],
] as const;

const preferenceDetails = [
  ["PUBLISHING_FAILURES", "Publishing failures", "A post could not be published"],
  ["APPROVAL_REQUESTS", "Approval requests", "Content is ready for your review"],
  ["SOCIAL_ACCOUNT_DISCONNECTED", "Social account disconnected", "A connected channel needs attention"],
  ["AUTOPILOT_PAUSED", "Autopilot paused", "Your publishing plan has stopped"],
  ["CAMPAIGN_COMPLETED", "Campaign completed", "Your planned campaign has finished"],
  ["CREDITS_RUNNING_LOW", "Credits running low", "You are nearing your generation allowance"],
  ["WEEKLY_PERFORMANCE_SUMMARY", "Weekly performance summary", "Your weekly content performance is ready"],
  ["NEW_CONTENT_OPPORTUNITIES", "New content opportunities", "Relevant opportunities found for your brand"],
  ["PRODUCT_UPDATES", "Product and service updates", "Useful BrandForge product news"],
] as const;

function formatDate(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function SettingsCard({
  id,
  icon: Icon,
  title,
  description,
  children,
}: {
  id: string;
  icon: typeof UserRound;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 rounded-[24px] border border-[#e7e4dc] bg-white p-5 shadow-[0_8px_28px_rgba(55,48,34,.04)] sm:p-6">
      <div className="flex gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#f7f0ed] text-[#d84a28]">
          <Icon size={19} />
        </span>
        <div>
          <h2 className="text-lg font-semibold tracking-[-.025em] text-[#201f1c]">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-[#6c6962]">{description}</p>
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function ProfileCard({ email, displayName, timezone, locale }: Pick<AccountSettingsProps, "email" | "displayName" | "timezone" | "locale">) {
  const [state, action, pending] = useActionState<AccountSettingsActionState, FormData>(updateAccountProfile, {});
  const [name, setName] = useState(displayName);
  const [selectedTimezone, setSelectedTimezone] = useState(timezone);
  const dirty = name.trim() !== displayName || selectedTimezone !== timezone;

  useEffect(() => {
    if (state.success) toast.success(state.success);
    if (state.error) toast.error(state.error);
  }, [state]);

  const initials = name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "A";
  return (
    <SettingsCard id="profile" icon={CircleUserRound} title="Profile" description="Your personal details and local scheduling preferences.">
      <form action={action} className="grid gap-5">
        <div className="flex items-center gap-3 rounded-2xl bg-[#faf9f5] p-3">
          <span className="grid size-12 place-items-center rounded-2xl bg-[#eadcff] font-bold text-[#633a81]">{initials}</span>
          <div><p className="font-semibold">{name || "Your profile"}</p><p className="text-sm text-[#77736b]">Avatar uploads are not enabled yet.</p></div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Full name" htmlFor="displayName">
            <Input id="displayName" name="displayName" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
          </FormField>
          <FormField label="Email address" htmlFor="accountEmail" hint="Your login email is managed securely by Supabase Auth.">
            <Input id="accountEmail" value={email} readOnly aria-readonly="true" className="bg-[#faf9f5] text-[#6c6962]" />
          </FormField>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Timezone" htmlFor="timezone" hint="Used for scheduled posts, calendar times, Autopilot and local opportunities.">
            <select id="timezone" name="timezone" value={selectedTimezone} onChange={(event) => setSelectedTimezone(event.target.value)} className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4 text-[15px] outline-none focus:border-[#171716] focus:ring-2 focus:ring-[#171716]/10">
              {timezones.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </FormField>
          <FormField label="Preferred language" htmlFor="locale" hint="BrandForge currently uses your workspace language for generated content.">
            <Input id="locale" value={locale === "en-GB" ? "English (United Kingdom)" : locale} readOnly aria-readonly="true" className="bg-[#faf9f5] text-[#6c6962]" />
          </FormField>
        </div>
        {state.error && <p role="alert" className="text-sm font-medium text-[#a53b25]">{state.error}</p>}
        <div className="flex justify-end"><Button type="submit" variant="secondary" disabled={!dirty || pending}>{pending ? "Saving…" : "Save changes"}</Button></div>
      </form>
    </SettingsCard>
  );
}

function SubscriptionCard({ subscription, workspace }: Pick<AccountSettingsProps, "subscription" | "workspace">) {
  if (!subscription) return <SettingsCard id="subscription" icon={CreditCard} title="Subscription" description="Your BrandForge plan and billing details."><p className="text-sm text-[#6c6962]">We couldn’t load your billing details. <Link href="/app/settings/billing" className="font-semibold text-[#55306f] underline underline-offset-4">Try again</Link>.</p></SettingsCard>;
  const status = subscription.cancelAtPeriodEnd ? "Cancels at period end" : subscription.status;
  return <SettingsCard id="subscription" icon={CreditCard} title="Subscription" description="Manage your plan, payment method and invoices through Stripe.">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
      <div><div className="flex items-center gap-3"><h3 className="text-2xl font-semibold tracking-[-.04em]">{subscription.planName}</h3><span className="rounded-full bg-[#edf7ef] px-2.5 py-1 text-xs font-bold text-[#2d7044]">{status}</span></div><p className="mt-1 text-sm text-[#6c6962]">{subscription.price}</p>{subscription.periodEndsAt && <p className="mt-4 text-sm text-[#6c6962]">{subscription.cancelAtPeriodEnd ? "Ends" : "Renews"} on {formatDate(subscription.periodEndsAt)}</p>}</div>
      {subscription.hasPortal && subscription.canManage && workspace && <form action="/api/billing/customer-portal" method="post"><input type="hidden" name="workspaceId" value={workspace.id} /><Button type="submit" variant="outline">Manage subscription <ExternalLink size={15} /></Button></form>}
    </div>
    <div className="mt-5 flex items-center gap-2 border-t border-[#ece9e2] pt-5 text-sm text-[#6c6962]"><ShieldCheck size={17} className="text-[#d84a28]" /> Payment details and invoices are handled securely by Stripe.</div>
  </SettingsCard>;
}

function CreditsCard({ credits, workspace }: Pick<AccountSettingsProps, "credits" | "workspace">) {
  return <SettingsCard id="credits" icon={Coins} title="Credits" description="Credits are used for premium generation, including AI video and advanced media creation.">
    {!credits ? <p className="text-sm text-[#6c6962]">We couldn’t load your credit balance. <Link href="/app/settings/billing" className="font-semibold text-[#55306f] underline underline-offset-4">View billing</Link>.</p> : <>
      <div className="rounded-2xl bg-[#231f2c] p-5 text-white"><p className="text-sm font-medium text-white/65">Credits remaining</p><p className="mt-1 text-4xl font-semibold tracking-[-.06em]">{credits.total}</p><div className="mt-4 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#cfa8ff]" style={{ width: `${Math.min(100, Math.max(0, (credits.remainingMonthly / Math.max(credits.allowance, 1)) * 100))}%` }} /></div><p className="mt-3 text-sm text-white/70">{credits.remainingMonthly} of {credits.allowance} plan credits remaining{credits.nextRefresh ? ` · refreshes ${formatDate(credits.nextRefresh)}` : ""}</p></div>
      <div className="mt-6"><div className="flex items-center justify-between"><h3 className="font-semibold">Recent activity</h3><Link href="/app/settings/usage" className="text-sm font-semibold text-[#653d82]">View usage</Link></div>{credits.transactions.length ? <div className="mt-3 divide-y divide-[#eeeae3]">{credits.transactions.map((item) => <div key={item.id} className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-medium">{item.description || item.type.replaceAll("_", " ").toLowerCase()}</p><p className="mt-0.5 text-xs text-[#817c74]">{formatDate(item.createdAt)} · Balance {item.balance}</p></div><strong className={item.amount > 0 ? "text-[#2e7b46]" : "text-[#a53b25]"}>{item.amount > 0 ? "+" : ""}{item.amount}</strong></div>)}</div> : <p className="mt-3 text-sm text-[#6c6962]">No credit activity yet.</p>}</div>
      {workspace && <div className="mt-5"><Link href="/app/settings/billing" className="inline-flex h-11 items-center justify-center rounded-full bg-[#ff5c35] px-5 text-sm font-semibold text-white transition hover:bg-[#e94b27]">Buy credits</Link></div>}
    </>}
  </SettingsCard>;
}

function SecurityCard({ email, emailConfirmed }: Pick<AccountSettingsProps, "email" | "emailConfirmed">) {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  return <SettingsCard id="security" icon={LockKeyhole} title="Security" description="Keep your account sign-in details up to date.">
    <div className="divide-y divide-[#eeeae3] rounded-2xl border border-[#eeeae3]"><div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><Mail size={18} className="mt-0.5 text-[#6c6962]" /><div><p className="font-medium">Email verification</p><p className="mt-0.5 text-sm text-[#6c6962]">{email}</p></div></div><span className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${emailConfirmed ? "bg-[#edf7ef] text-[#2d7044]" : "bg-[#fff4e9] text-[#945b13]"}`}>{emailConfirmed && <CheckCircle2 size={13} />}{emailConfirmed ? "Verified" : "Unverified"}</span></div><div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex gap-3"><KeyRound size={18} className="mt-0.5 text-[#6c6962]" /><div><p className="font-medium">Password</p><p className="mt-0.5 text-sm text-[#6c6962]">Request a secure reset link to choose a new password.</p></div></div><form action={action}><input type="hidden" name="email" value={email} /><Button type="submit" variant="outline" disabled={pending}>{pending ? "Sending…" : "Change password"}</Button></form></div></div>
    {state.error && <p role="alert" className="mt-3 text-sm font-medium text-[#a53b25]">{state.error}</p>}{state.passwordResetEmailSent && <p role="status" className="mt-3 text-sm font-medium text-[#2d7044]">We’ve sent a secure reset link to your email.</p>}
  </SettingsCard>;
}

function NotificationCard({ preferences }: Pick<AccountSettingsProps, "preferences">) {
  const [values, setValues] = useState(preferences);
  const [pending, startTransition] = useTransition();
  const setPreference = (notificationType: string, key: "emailEnabled" | "inAppEnabled", value: boolean) => {
    const previous = values;
    const next = values.map((item) => item.notificationType === notificationType ? { ...item, [key]: value } : item);
    setValues(next);
    const selected = next.find((item) => item.notificationType === notificationType)!;
    startTransition(async () => {
      const result = await updateNotificationPreference(selected);
      if (result.error) { setValues(previous); toastError(result.error, "notification-preference"); } else toast.success("Notification preference saved.");
    });
  };
  return <SettingsCard id="notifications" icon={BellRing} title="Notifications" description="Choose how BrandForge keeps you informed about your work.">
    <div className="mb-2 grid grid-cols-[1fr_58px_58px] gap-2 px-3 text-center text-[10px] font-bold uppercase tracking-[.12em] text-[#918c84]"><span className="text-left">Notification</span><span>In-app</span><span>Email</span></div>
    <div className="divide-y divide-[#eeeae3] rounded-2xl border border-[#eeeae3]">{preferenceDetails.map(([type, label, description]) => { const item = values.find((preference) => preference.notificationType === type) ?? { notificationType: type, emailEnabled: ["PUBLISHING_FAILURES", "APPROVAL_REQUESTS", "SOCIAL_ACCOUNT_DISCONNECTED", "AUTOPILOT_PAUSED"].includes(type), inAppEnabled: true }; return <div key={type} className="grid grid-cols-[1fr_58px_58px] items-center gap-2 px-3 py-3.5"><div><p className="text-sm font-medium">{label}</p><p className="mt-0.5 text-xs leading-5 text-[#77736b]">{description}</p></div>{(["inAppEnabled", "emailEnabled"] as const).map((key) => <label key={key} className="flex justify-center"><input aria-label={`${label} ${key === "emailEnabled" ? "email" : "in-app"} notifications`} type="checkbox" checked={item[key]} disabled={pending} onChange={(event) => setPreference(type, key, event.target.checked)} className="size-5 accent-[#6c3d8e]" /></label>)}</div>; })}</div>
  </SettingsCard>;
}

function AccessCard({ workspace }: Pick<AccountSettingsProps, "workspace">) {
  if (!workspace) return null;
  return <SettingsCard id="access" icon={UsersRound} title="Workspace access" description="Your membership in the workspace you are currently using."><div className="grid gap-4 rounded-2xl bg-[#faf9f5] p-4 sm:grid-cols-2"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a867e]">Workspace</p><p className="mt-1.5 font-semibold">{workspace.name}</p></div><div><p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a867e]">Your role</p><p className="mt-1.5 font-semibold">{workspace.role.toLowerCase().replace(/^./, (letter) => letter.toUpperCase())}</p></div></div><p className="mt-4 text-sm text-[#6c6962]">Leaving or deleting a workspace needs a dedicated ownership and cleanup flow, which is not yet available.</p></SettingsCard>;
}

export function AccountSettings({ email, emailConfirmed, displayName, timezone, locale, workspace, subscription, credits, preferences }: AccountSettingsProps) {
  const sections = [["profile", "Profile"], ["subscription", "Subscription"], ["credits", "Credits"], ["security", "Security"], ["notifications", "Notifications"], ["access", "Workspace access"]] as const;
  return <div className="mx-auto max-w-[1180px] pb-10"><div className="mb-7"><p className="text-xs font-bold uppercase tracking-[.16em] text-[#a24b33]">Settings</p><h1 className="mt-2 text-3xl font-semibold tracking-[-.055em] text-[#201f1c] sm:text-4xl">Account settings</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#6c6962]">Manage your profile, subscription, security and notification preferences.</p></div><div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]"><nav className="h-fit rounded-2xl border border-[#e7e4dc] bg-white p-2 lg:sticky lg:top-0" aria-label="Account settings sections"><div className="flex gap-1 overflow-x-auto lg:grid">{sections.map(([id, label]) => <a key={id} href={`#${id}`} className="shrink-0 rounded-xl px-3 py-2.5 text-sm font-medium text-[#625f58] transition hover:bg-[#f4f2ee] hover:text-[#201f1c]">{label}<ChevronRight className="float-right hidden lg:block" size={16} /></a>)}</div></nav><div className="grid gap-5"><ProfileCard email={email} displayName={displayName} timezone={timezone} locale={locale} /><SubscriptionCard subscription={subscription} workspace={workspace} /><CreditsCard credits={credits} workspace={workspace} /><SecurityCard email={email} emailConfirmed={emailConfirmed} /><NotificationCard preferences={preferences} /><AccessCard workspace={workspace} /><SettingsCard id="privacy" icon={Landmark} title="Data & privacy" description="Your privacy controls and legal information."><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm text-[#6c6962]">Data exports and cookie controls are not available in BrandForge yet.</p><div className="flex gap-4 text-sm font-semibold"><a href="/privacy" className="text-[#653d82]">Privacy policy</a><a href="/terms" className="text-[#653d82]">Terms</a></div></div></SettingsCard></div></div></div>;
}
