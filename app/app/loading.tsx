export default function AppLoading() {
  return (
    <div
      className="mx-auto max-w-6xl animate-pulse space-y-6"
      aria-busy="true"
      aria-label="Loading module"
    >
      <div className="space-y-3">
        <div className="h-3 w-24 rounded-full bg-[#e7e4dc]" />
        <div className="h-9 w-64 rounded-xl bg-[#e7e4dc]" />
        <div className="h-4 w-96 max-w-full rounded-lg bg-[#efede7]" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div className="h-40 rounded-2xl border border-[#18181B]/[0.06] bg-white p-6">
          <div className="size-10 rounded-xl bg-[#f1efe9]" />
          <div className="mt-5 h-5 w-36 rounded-lg bg-[#efede7]" />
          <div className="mt-2 h-4 w-48 rounded-lg bg-[#f4f2ed]" />
        </div>
        <div className="h-40 rounded-2xl border border-[#18181B]/[0.06] bg-white p-6">
          <div className="size-10 rounded-xl bg-[#f1efe9]" />
          <div className="mt-5 h-5 w-40 rounded-lg bg-[#efede7]" />
          <div className="mt-2 h-4 w-44 rounded-lg bg-[#f4f2ed]" />
        </div>
        <div className="hidden h-40 rounded-2xl border border-[#18181B]/[0.06] bg-white p-6 xl:block">
          <div className="size-10 rounded-xl bg-[#f1efe9]" />
          <div className="mt-5 h-5 w-32 rounded-lg bg-[#efede7]" />
          <div className="mt-2 h-4 w-48 rounded-lg bg-[#f4f2ed]" />
        </div>
      </div>
    </div>
  );
}
