import "server-only";

const BREVO_BASE_URL = "https://api.brevo.com/v3";

export function getBrevoApiKey(): string | null {
  return process.env.BREVO_API_KEY?.trim() || null;
}

export async function getBrevoAccountSummary(): Promise<{
  connected: boolean;
  email?: string;
  companyName?: string;
  error?: string;
}> {
  const apiKey = getBrevoApiKey();
  if (!apiKey) return { connected: false, error: "BREVO_API_KEY is not set." };
  try {
    const response = await fetch(`${BREVO_BASE_URL}/account`, {
      headers: { "api-key": apiKey, Accept: "application/json" },
    });
    if (!response.ok) {
      return {
        connected: false,
        error: `Brevo returned HTTP ${response.status}.`,
      };
    }
    const data = (await response.json()) as {
      email?: string;
      companyName?: string;
    };
    return {
      connected: true,
      email: data.email,
      companyName: data.companyName,
    };
  } catch (error) {
    return {
      connected: false,
      error: error instanceof Error ? error.message : "Brevo connection failed.",
    };
  }
}

export async function syncContactToBrevo(input: {
  email: string;
  businessName: string;
  websiteUrl?: string | null;
  city?: string | null;
  category?: string | null;
  rating?: number | null;
  listId?: number | null;
}): Promise<{ synced: boolean; error?: string }> {
  const apiKey = getBrevoApiKey();
  if (!apiKey) throw new Error("BREVO_API_KEY is not configured.");

  const body: Record<string, unknown> = {
    email: input.email.trim().toLowerCase(),
    updateEnabled: true,
    attributes: {
      COMPANY: input.businessName,
      ...(input.websiteUrl ? { WEBSITE: input.websiteUrl } : {}),
      ...(input.city ? { CITY: input.city } : {}),
      ...(input.category ? { CATEGORY: input.category } : {}),
      ...(typeof input.rating === "number" ? { RATING: input.rating } : {}),
    },
  };
  if (input.listId && Number.isInteger(input.listId) && input.listId > 0) {
    body.listIds = [input.listId];
  }

  const response = await fetch(`${BREVO_BASE_URL}/contacts`, {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
  });

  if (response.ok || response.status === 204) {
    return { synced: true };
  }
  const errPayload = (await response.json().catch(() => ({}))) as {
    message?: string;
  };
  return {
    synced: false,
    error: errPayload.message || `Brevo contact sync failed (HTTP ${response.status}).`,
  };
}

export async function sendBrevoTransactionalEmail(input: {
  toEmail: string;
  toName: string;
  senderEmail: string;
  senderName: string;
  replyToEmail?: string | null;
  subject: string;
  textContent: string;
  htmlContent: string;
  tags?: string[];
}): Promise<{ messageId: string }> {
  const apiKey = getBrevoApiKey();
  if (!apiKey) throw new Error("BREVO_API_KEY is not configured.");

  const response = await fetch(`${BREVO_BASE_URL}/smtp/email`, {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: {
        name: input.senderName,
        email: input.senderEmail,
      },
      to: [
        {
          email: input.toEmail.trim().toLowerCase(),
          name: input.toName,
        },
      ],
      ...(input.replyToEmail?.trim()
        ? { replyTo: { email: input.replyToEmail.trim() } }
        : {}),
      subject: input.subject,
      htmlContent: input.htmlContent,
      textContent: input.textContent,
      tags: input.tags ?? ["brandforge-outreach"],
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    messageId?: string;
    message?: string;
  };
  if (!response.ok || !data.messageId) {
    throw new Error(
      data.message || `Brevo email send failed (HTTP ${response.status}).`,
    );
  }
  return { messageId: data.messageId };
}
