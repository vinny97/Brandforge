export default function SubscribeLoading() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-[#FAF9F7] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#18181B]/[0.09] bg-white p-6 text-center">
        <div className="mx-auto h-1.5 w-24 overflow-hidden rounded-full bg-[#F3F1EC]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#EA5837]" />
        </div>
        <p className="mt-4 text-sm font-semibold text-[#18181B]">
          Preparing your workspace…
        </p>
        <p className="mt-1 text-xs text-[#71717A]">
          Loading your plan options and business profile.
        </p>
      </div>
    </div>
  );
}
