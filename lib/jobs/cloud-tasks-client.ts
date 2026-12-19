import { createSign } from "node:crypto";

const CLOUD_PLATFORM_SCOPE = "https://www.googleapis.com/auth/cloud-platform";
const DEFAULT_TOKEN_URI = "https://oauth2.googleapis.com/token";
const METADATA_TOKEN_URL =
  "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token";

export const WORKER_TOKEN_HEADER = "X-BrandForge-Worker-Token";

export type ServiceAccountCredentials = {
  client_email: string;
  private_key: string;
  token_uri?: string;
};

export type CloudTasksEnqueueInput = {
  projectId: string;
  location: string;
  queue: string;
  targetUrl: string;
  payload: Record<string, unknown>;
  workerSecret?: string;
  oidcServiceAccountEmail?: string;
  oidcAudience?: string;
  dispatchDeadlineSeconds?: number;
  scheduleTime?: Date;
  serviceAccountJson?: string;
  fetchImpl?: typeof fetch;
};

export type CloudTasksEnqueueResult = {
  taskName: string;
};

type CachedToken = {
  accessToken: string;
  expiresAtMs: number;
  cacheKey: string;
};

let cachedAccessToken: CachedToken | null = null;

export function resetCloudTasksTokenCache() {
  cachedAccessToken = null;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function parseServiceAccountJson(
  raw: string,
): ServiceAccountCredentials {
  const trimmed = raw.trim();
  const jsonText = trimmed.startsWith("{")
    ? trimmed
    : Buffer.from(trimmed, "base64").toString("utf8");
  const parsed = JSON.parse(jsonText) as Partial<ServiceAccountCredentials>;
  if (
    typeof parsed.client_email !== "string" ||
    !parsed.client_email.trim() ||
    typeof parsed.private_key !== "string" ||
    !parsed.private_key.trim()
  ) {
    throw new Error(
      "Service account JSON must contain client_email and private_key.",
    );
  }
  return {
    client_email: parsed.client_email.trim(),
    private_key: parsed.private_key.replace(/\\n/g, "\n"),
    token_uri: parsed.token_uri?.trim() || DEFAULT_TOKEN_URI,
  };
}

export function createServiceAccountJwt(
  credentials: ServiceAccountCredentials,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const tokenUri = credentials.token_uri || DEFAULT_TOKEN_URI;
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: credentials.client_email,
      sub: credentials.client_email,
      scope: CLOUD_PLATFORM_SCOPE,
      aud: tokenUri,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );
  const unsigned = `${header}.${claimSet}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(credentials.private_key));
  return `${unsigned}.${signature}`;
}

export async function getGoogleCloudAccessToken(options?: {
  serviceAccountJson?: string;
  fetchImpl?: typeof fetch;
}): Promise<string> {
  const fetchFn = options?.fetchImpl ?? fetch;
  const rawCredentials =
    options?.serviceAccountJson ??
    process.env.GOOGLE_CLOUD_TASKS_SERVICE_ACCOUNT_JSON ??
    process.env.GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON ??
    "";
  const cacheKey = rawCredentials.trim() ? "service-account" : "metadata";

  if (
    cachedAccessToken &&
    cachedAccessToken.cacheKey === cacheKey &&
    cachedAccessToken.expiresAtMs - Date.now() > 60_000
  ) {
    return cachedAccessToken.accessToken;
  }

  if (rawCredentials.trim()) {
    const credentials = parseServiceAccountJson(rawCredentials);
    const assertion = createServiceAccountJwt(credentials);
    const tokenUri = credentials.token_uri || DEFAULT_TOKEN_URI;
    const response = await fetchFn(tokenUri, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        `Google OAuth token exchange failed (${response.status}): ${detail.slice(0, 300)}`,
      );
    }
    const payload = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!payload.access_token) {
      throw new Error("Google OAuth token response did not include access_token.");
    }
    cachedAccessToken = {
      accessToken: payload.access_token,
      expiresAtMs: Date.now() + Math.max(120, payload.expires_in ?? 3600) * 1000,
      cacheKey,
    };
    return payload.access_token;
  }

  // Fallback for apps already running on Google Cloud Run / GCE / GKE.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);
  try {
    const response = await fetchFn(METADATA_TOKEN_URL, {
      headers: { "Metadata-Flavor": "Google" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(
        `GCP metadata token request failed (${response.status}). Set GOOGLE_CLOUD_SERVICE_ACCOUNT_JSON when running outside Google Cloud.`,
      );
    }
    const payload = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!payload.access_token) {
      throw new Error("GCP metadata token response missing access_token.");
    }
    cachedAccessToken = {
      accessToken: payload.access_token,
      expiresAtMs: Date.now() + Math.max(120, payload.expires_in ?? 1800) * 1000,
      cacheKey,
    };
    return payload.access_token;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Enqueue an HTTP task in Google Cloud Tasks targeting the Cloud Run worker.
 * Uses the REST v2 API directly so it works on Render, Cloud Run, and
 * Cloudflare Workers without pulling in native gRPC dependencies.
 */
export async function enqueueCloudTask(
  input: CloudTasksEnqueueInput,
): Promise<CloudTasksEnqueueResult> {
  const fetchFn = input.fetchImpl ?? fetch;
  const accessToken = await getGoogleCloudAccessToken({
    serviceAccountJson: input.serviceAccountJson,
    fetchImpl: fetchFn,
  });

  const queuePath = `projects/${encodeURIComponent(input.projectId)}/locations/${encodeURIComponent(input.location)}/queues/${encodeURIComponent(input.queue)}`;
  const endpoint = `https://cloudtasks.googleapis.com/v2/${queuePath}/tasks`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (input.workerSecret?.trim()) {
    headers[WORKER_TOKEN_HEADER] = input.workerSecret.trim();
  }

  const httpRequest: Record<string, unknown> = {
    httpMethod: "POST",
    url: input.targetUrl,
    headers,
    body: Buffer.from(JSON.stringify(input.payload), "utf8").toString("base64"),
  };

  if (input.oidcServiceAccountEmail?.trim()) {
    const parsedTarget = new URL(input.targetUrl);
    httpRequest.oidcToken = {
      serviceAccountEmail: input.oidcServiceAccountEmail.trim(),
      audience: input.oidcAudience?.trim() || parsedTarget.origin,
    };
  }

  // Cloud Tasks HTTP dispatchDeadline max is 1800s (30 minutes).
  const deadlineSeconds = Math.min(
    1800,
    Math.max(15, Math.round(input.dispatchDeadlineSeconds ?? 1800)),
  );

  const taskBody: Record<string, unknown> = {
    httpRequest,
    dispatchDeadline: `${deadlineSeconds}s`,
  };
  if (input.scheduleTime) {
    taskBody.scheduleTime = input.scheduleTime.toISOString();
  }

  const createTask = () => fetchFn(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ task: taskBody }),
  });

  let response = await createTask();
  // Retry an explicit quota rejection once. An ambiguous timeout could
  // represent a task that was already accepted.
  if (response.status === 429) {
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    response = await createTask();
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Cloud Tasks enqueue failed (${response.status}): ${detail.slice(0, 400)}`,
    );
  }

  const created = (await response.json()) as { name?: string };
  return {
    taskName: created.name ?? `${queuePath}/tasks/unknown`,
  };
}
