"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowLeft, CheckCircle2, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
});

export default function ForgotPasswordPage() {
  const prefersReducedMotion = useReducedMotion();

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmailError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      const msg =
        parsed.error.issues[0]?.message || "Please enter a valid email.";
      setEmailError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    try {
      const redirectTo = `${window.location.origin}/reset-password`;
      const result = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo,
      });

      if (result.error) {
        toast.error(
          result.error.message || "Unable to send reset email right now.",
        );
        return;
      }

      setSubmitted(true);
      toast.success("If an account exists, a reset link has been sent.");
    } catch {
      toast.error("Unable to send reset email. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      badge="Account Recovery"
      headline="Recover access to your Greenora account."
      subtitle="Enter your registered email address and we will send a secure link to reset your password."
    >
      {submitted ? (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          className="space-y-4 text-center"
        >
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Check your inbox
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            If an account exists for{" "}
            <span className="font-medium text-foreground">{email}</span>, a
            password reset link has been sent. It expires in 15 minutes.
          </p>
          <div className="pt-2">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Login
            </Link>
          </div>
        </motion.div>
      ) : (
        <>
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Forgot password?
            </h2>
            <p className="text-sm text-muted-foreground">
              We&apos;ll send you a secure reset link.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-sm font-medium text-foreground"
              >
                Email address
              </label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                }}
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? "forgot-email-error" : undefined}
                placeholder="you@example.com"
                className={cn(
                  "h-11 w-full rounded-xl border bg-background px-3.5 text-sm text-foreground outline-none transition-all duration-150 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
                  emailError ? "border-destructive" : "border-input",
                )}
              />
              {emailError ? (
                <p id="forgot-email-error" className="text-xs text-destructive">
                  {emailError}
                </p>
              ) : null}
            </div>

            <motion.div
              whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
            >
              <Button
                type="submit"
                disabled={submitting}
                className="h-11 w-full gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
              >
                {submitting ? (
                  <>
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                    Sending reset link...
                  </>
                ) : (
                  <>
                    <Mail className="size-4" aria-hidden="true" />
                    Send Reset Link
                  </>
                )}
              </Button>
            </motion.div>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Remembered your password?{" "}
            <Link
              href="/login"
              className="font-semibold text-primary hover:underline"
            >
              Back to Login
            </Link>
          </p>
        </>
      )}
    </AuthSplitLayout>
  );
}
