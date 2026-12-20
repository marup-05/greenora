import nodemailer from "nodemailer";
import { env } from "../config/env.js";

interface SendPasswordResetParams {
  to: string;
  name?: string | null;
  resetUrl: string;
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}: SendPasswordResetParams): Promise<void> {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPass) {
    if (env.nodeEnv !== "production") {
      console.info(
        `[mailer] SMTP not configured. Password reset link for ${to}: ${resetUrl}`,
      );
      return;
    }

    throw new Error("Email transport is not configured for password resets.");
  }

  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  const displayName = name?.trim() || "there";

  await transporter.sendMail({
    from: env.smtpFrom,
    to,
    subject: "Reset your Greenora password",
    text: `Hi ${displayName},\n\nUse the link below to reset your Greenora password (valid for 15 minutes):\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<p>Hi ${displayName},</p><p>Click the link below to reset your Greenora password (valid for 15 minutes):</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
  });
}
