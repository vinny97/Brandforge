const appUrl = process.env.APP_URL;
const secret = process.env.CRON_SECRET;

if (!appUrl || !secret) {
  throw new Error(
    "APP_URL and CRON_SECRET are required for Context Hub refresh.",
  );
}

const response = await fetch(new URL("/api/cron/context", appUrl), {
  method: "POST",
  headers: { authorization: `Bearer ${secret}` },
  signal: AbortSignal.timeout(14 * 60 * 1000),
});

if (!response.ok) {
  throw new Error(`Context Hub refresh returned HTTP ${response.status}.`);
}

console.log(JSON.stringify(await response.json()));
