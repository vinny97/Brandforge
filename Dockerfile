# Production Next.js web container for Google Cloud Run ("sleep when quiet", min-instances=0).
# Multi-stage standalone build keeps the runtime image lean (~150-200 MB) for ~1-2s cold starts.
FROM node:22-bookworm-slim AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:22-bookworm-slim AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV BRANDFORGE_CLOUD_RUN_BUILD=true

# Public browser variables are inlined by Next.js during `next build`.
ARG NEXT_PUBLIC_SUPABASE_URL=""
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=""
ARG NEXT_PUBLIC_APP_URL="https://brand-forge.co.uk"
ARG NEXT_PUBLIC_DEMO_MODE="false"
ARG NEXT_PUBLIC_UMAMI_SCRIPT_URL=""
ARG NEXT_PUBLIC_UMAMI_WEBSITE_ID=""

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_DEMO_MODE=$NEXT_PUBLIC_DEMO_MODE
ENV NEXT_PUBLIC_UMAMI_SCRIPT_URL=$NEXT_PUBLIC_UMAMI_SCRIPT_URL
ENV NEXT_PUBLIC_UMAMI_WEBSITE_ID=$NEXT_PUBLIC_UMAMI_WEBSITE_ID

COPY --from=deps /app/node_modules ./node_modules
COPY . .

RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME=0.0.0.0
ENV DISABLE_EMBEDDED_WORKER=true
ENV FEATURE_CLOUD_RUN_JOBS=true
ENV INSTALOADER_BIN=/usr/local/bin/instaloader
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

# Instaloader powers the daily/onboarding Instagram harvest cron route.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates python3 python3-pip \
  && python3 -m pip install --no-cache-dir --break-system-packages instaloader==4.16.2 \
  && rm -rf /var/lib/apt/lists/* \
  && /usr/local/bin/instaloader --version

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 --ingroup nodejs nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# The standalone tracer can omit Playwright's browser manifest and runtime files.
COPY --from=deps /app/node_modules/playwright ./node_modules/playwright
COPY --from=deps /app/node_modules/playwright-core ./node_modules/playwright-core
RUN node node_modules/playwright/cli.js install --with-deps chromium \
  && chmod -R a+rX /ms-playwright

USER nextjs

EXPOSE 8080

CMD ["node", "server.js"]
