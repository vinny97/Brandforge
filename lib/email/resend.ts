import "server-only";
import { createHash } from "node:crypto";
import { getServerEnvironment } from "@/lib/config/env";

type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  idempotencyKey: string;
};

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    };
    return entities[character];
  });
}

export async function sendTransactionalEmail(input: TransactionalEmail) {
  const env = getServerEnvironment();
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) {
    throw new Error("Resend email delivery is not configured.");
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "User-Agent": "BrandForge/1.0",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({
      from: `BrandForge <${env.RESEND_FROM_EMAIL}>`,
      to: [input.to],
      subject: input.subject,
      text: input.text,
      html: input.html,
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 800);
    throw new Error(`Resend email failed (${response.status}): ${detail}`);
  }
}

function simpleEmail(input: {
  heading: string;
  copy: string;
  cta: string;
  url: string;
}) {
  const heading = escapeHtml(input.heading);
  const copy = escapeHtml(input.copy);
  const cta = escapeHtml(input.cta);
  const url = escapeHtml(input.url);
  return `<!doctype html><html><body style="margin:0;background:#f6f5f0;font-family:Arial,sans-serif;color:#171716"><main style="max-width:560px;margin:32px auto;background:#ffffff;padding:40px;border-radius:18px"><p style="font-size:22px;font-weight:700;margin:0 0 24px">BrandForge</p><h1 style="font-size:28px;margin:0 0 16px">${heading}</h1><p style="font-size:16px;line-height:1.6;margin:0 0 26px">${copy}</p><a href="${url}" style="display:inline-block;background:#171716;color:#ffffff;padding:13px 20px;border-radius:999px;text-decoration:none;font-weight:700">${cta}</a><p style="font-size:13px;line-height:1.5;color:#6c6962;margin:28px 0 0">If you didn&apos;t request this, you can safely ignore this email.</p></main></body></html>`;
}

function emailIdempotencyKey(prefix: string, email: string, actionUrl: string) {
  const fingerprint = createHash("sha256")
    .update(`${email}:${actionUrl}`)
    .digest("hex")
    .slice(0, 48);
  return `${prefix}:${fingerprint}`;
}

export async function sendSignupConfirmationEmail(input: {
  email: string;
  confirmationUrl: string;
}) {
  await sendTransactionalEmail({
    to: input.email,
    subject: "Confirm your BrandForge account",
    text: `Confirm your BrandForge account: ${input.confirmationUrl}`,
    html: simpleEmail({
      heading: "Confirm your account",
      copy: "One quick step and your BrandForge workspace will be ready.",
      cta: "Confirm account",
      url: input.confirmationUrl,
    }),
    idempotencyKey: emailIdempotencyKey(
      "brandforge-signup",
      input.email,
      input.confirmationUrl,
    ),
  });
}

export async function sendPasswordResetEmail(input: {
  email: string;
  resetUrl: string;
}) {
  await sendTransactionalEmail({
    to: input.email,
    subject: "Reset your BrandForge password",
    text: `Reset your BrandForge password: ${input.resetUrl}`,
    html: simpleEmail({
      heading: "Reset your password",
      copy: "Use the button below to choose a new BrandForge password.",
      cta: "Reset password",
      url: input.resetUrl,
    }),
    idempotencyKey: emailIdempotencyKey(
      "brandforge-recovery",
      input.email,
      input.resetUrl,
    ),
  });
}
