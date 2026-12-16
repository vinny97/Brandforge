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

function brandedEmail(input: {
  eyebrow: string;
  heading: string;
  copy: string;
  cta: string;
  url: string;
}) {
  const eyebrow = escapeHtml(input.eyebrow);
  const heading = escapeHtml(input.heading);
  const copy = escapeHtml(input.copy);
  const cta = escapeHtml(input.cta);
  const url = escapeHtml(input.url);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="x-apple-disable-message-reformatting">
    <title>${heading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f4f2ed;color:#1a1a18;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${copy}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background-color:#f4f2ed;">
      <tr>
        <td align="center" style="padding:32px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
            <tr>
              <td style="padding:24px 32px;background-color:#171716;border-radius:16px 16px 0 0;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td style="color:#ffffff;font-size:25px;line-height:28px;font-weight:700;letter-spacing:-1px;">
                      BrandForge<span style="color:#ff6b47;">.</span>
                    </td>
                    <td align="right" style="color:#c7c5bd;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">Account</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:42px 32px 32px;background-color:#ffffff;">
                <p style="margin:0 0 14px;color:#c24f32;font-size:11px;font-weight:700;letter-spacing:1.4px;line-height:16px;text-transform:uppercase;">${eyebrow}</p>
                <h1 style="margin:0 0 16px;color:#171716;font-size:32px;font-weight:700;letter-spacing:-1.2px;line-height:38px;">${heading}</h1>
                <p style="margin:0;color:#5f5d57;font-size:16px;line-height:26px;">${copy}</p>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top:30px;">
                  <tr>
                    <td style="border-radius:8px;background-color:#ff5c35;">
                      <a href="${url}" style="display:inline-block;padding:14px 20px;color:#ffffff;font-size:15px;font-weight:700;line-height:20px;text-decoration:none;">${cta} <span aria-hidden="true">&#8594;</span></a>
                    </td>
                  </tr>
                </table>
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:34px;background-color:#f7f5f0;">
                  <tr>
                    <td style="padding:16px 18px;border-left:3px solid #ff5c35;">
                      <p style="margin:0;color:#66635c;font-size:13px;line-height:20px;">For your security, this link is personal to you. If you did not request this email, you can safely ignore it.</p>
                    </td>
                  </tr>
                </table>
                <p style="margin:26px 0 0;color:#77736b;font-size:12px;line-height:19px;">Button not working? Copy and paste this link into your browser:<br><a href="${url}" style="color:#5b4037;text-decoration:underline;word-break:break-all;">${url}</a></p>
              </td>
            </tr>
            <tr>
              <td style="padding:22px 32px 4px;text-align:center;">
                <p style="margin:0;color:#77736b;font-size:12px;line-height:18px;">BrandForge helps you keep your social content moving.</p>
                <p style="margin:8px 0 0;color:#8a867e;font-size:11px;line-height:17px;">&copy; ${new Date().getFullYear()} BrandForge &middot; <a href="https://brand-forge.co.uk" style="color:#77736b;text-decoration:underline;">brand-forge.co.uk</a></p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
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
    html: brandedEmail({
      eyebrow: "Account confirmation",
      heading: "Confirm your account",
      copy: "Confirm your email address to finish setting up your BrandForge workspace.",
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
    html: brandedEmail({
      eyebrow: "Password reset",
      heading: "Reset your password",
      copy: "We received a request to reset your BrandForge password. Choose a new one using the secure link below.",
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

export async function sendWaitlistConfirmationEmail(input: {
  email: string;
  launchDateLabel: string;
  appUrl: string;
}) {
  const signupUrl = `${input.appUrl.replace(/\/$/, "")}/signup?plan=STARTER&billing=monthly`;
  await sendTransactionalEmail({
    to: input.email,
    subject: "Welcome to BrandForge — Starter locked at £11.99/mo",
    text: `Thanks for getting in touch with BrandForge! BrandForge is live now, and early customers can lock in Starter at £11.99/mo for life: ${signupUrl}`,
    html: brandedEmail({
      eyebrow: "Founding Rate · Live Now",
      heading: "Starter locked at £11.99/mo for life",
      copy: "Thanks for signing up for BrandForge updates. BrandForge is live now — early customers who subscribe to Starter lock in the £11.99/month (or £115.10/year) founding rate for as long as their subscription stays active.",
      cta: "Claim Starter at £11.99/mo",
      url: signupUrl,
    }),
    idempotencyKey: emailIdempotencyKey(
      "brandforge-waitlist",
      input.email,
      signupUrl,
    ),
  });
}

