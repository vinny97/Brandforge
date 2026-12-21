const { APP_URL, CRON_SECRET } = process.env;
if (!APP_URL || !CRON_SECRET)
  throw new Error("Configure APP_URL and CRON_SECRET.");
for (const path of ["campaigns", "campaign-generation", "weekly-review-email"]) {
  const response = await fetch(new URL("/api/cron/" + path, APP_URL), {
    method: "POST",
    headers: { authorization: "Bearer " + CRON_SECRET },
    signal: AbortSignal.timeout(8 * 60_000),
  });
  if (!response.ok) throw new Error(path + " returned HTTP " + response.status);
}
