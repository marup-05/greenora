
import dotenv from "dotenv";

dotenv.config();

function parsePort(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseOrigins(
  rawOrigins: string | undefined,
  fallbackClientUrl: string,
): string[] {
  const combined = [
    fallbackClientUrl,
    ...(rawOrigins ? rawOrigins.split(",") : []),
  ]
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return Array.from(new Set(combined));
}

const port = parsePort(process.env.PORT, 5000);
const clientUrl = (process.env.CLIENT_URL ?? "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const serverUrl = (
  process.env.SERVER_URL ?? `http://localhost:${port}`
).replace(/\/+$/, "");

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  clientUrl,
  serverUrl,

  mongodbUri: process.env.MONGODB_URI ?? "",

  betterAuthSecret: process.env.BETTER_AUTH_SECRET ?? "",
  betterAuthUrl: (process.env.BETTER_AUTH_URL ?? serverUrl).replace(
    /\/+$/,
    "",
  ),
  trustedOrigins: parseOrigins(
    process.env.BETTER_AUTH_TRUSTED_ORIGINS,
    clientUrl,
  ),

  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "",

  imgbbApiKey: process.env.IMGBB_API_KEY?.trim() ?? "",

  smtpHost: process.env.SMTP_HOST?.trim() ?? "",
  smtpPort: parsePort(process.env.SMTP_PORT, 587),
  smtpUser: process.env.SMTP_USER?.trim() ?? "",
  smtpPass: process.env.SMTP_PASS?.trim() ?? "",
  smtpFrom:
    process.env.SMTP_FROM?.trim() ?? "Greenora <no-reply@greenora.local>",

  stripeSecretKey: process.env.STRIPE_SECRET_KEY?.trim() ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "",

  geminiApiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
} as const;
