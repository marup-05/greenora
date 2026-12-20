"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Eye, EyeOff, KeyRound, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(6, "Password must be at least 6 characters")
      .max(72, "Password must be at most 72 characters")
      .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
      .regex(/[a-z]/, "Password must contain at least one lowercase letter"),
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type ResetErrors = Partial<
  Record<"newPassword" | "confirmPassword" | "form", string>
>;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const urlError = searchParams.get("error");
  const prefersReducedMotion = useReducedMotion();

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<ResetErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});

    if (!token) {
      const msg = "Reset token is missing or invalid. Request a new link.";
      setErrors({ form: msg });
      toast.error(msg);
      return;
    }

    const parsed = resetPasswordSchema.safeParse({
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: ResetErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "newPassword" || field === "confirmPassword") {
          nextErrors[field] ??= issue.message;
        }
      }
      setErrors(nextErrors);
      toast.error("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await authClient.resetPassword({
        newPassword: parsed.data.newPassword,
        token,
      });

      if (result.error) {
        const message =
          result.error.message ||
          "This reset link is invalid or has expired. Please request a new one.";
        setErrors({ form: message });
        toast.error(message);
        return;
      }

      toast.success("Password updated! Please sign in.");
      router.push("/login");
    } catch {
      const message = "Unable to reset password right now. Please try again.";
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      badge="Reset Password"
      headline="Choose a strong new password."
      subtitle="Keep your Greenora account secure with a unique password containing uppercase and lowercase letters."
    >
      <div className="space-y-1.5">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Set a new password
        </h2>
        <p className="text-sm text-muted-foreground">
          Minimum 6 characters, including at least one uppercase and one
          lowercase letter.
        </p>
      </div>

      {urlError || !token ? (
        <div
          role="alert"
          className="mt-5 space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <p>
            This password reset link is invalid or expired. Please request a new
            reset link.
          </p>
          <Link
            href="/forgot-password"
            className="inline-block font-semibold underline"
          >
            Request new reset link
          </Link>
        </div>
      ) : null}

      {errors.form ? (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {errors.form}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="reset-password"
            className="block text-sm font-medium text-foreground"
          >
            New password
          </label>
          <div className="relative">
            <input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (errors.newPassword) {
                  setErrors((p) => ({ ...p, newPassword: undefined }));
                }
              }}
              aria-invalid={Boolean(errors.newPassword)}
              aria-describedby={
                errors.newPassword ? "reset-password-error" : undefined
              }
              placeholder="Create a strong password"
              className={cn(
                "h-11 w-full rounded-xl border bg-background pr-10 pl-3.5 text-sm text-foreground outline-none transition-all duration-150 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
                errors.newPassword ? "border-destructive" : "border-input",
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.newPassword ? (
            <p id="reset-password-error" className="text-xs text-destructive">
              {errors.newPassword}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="reset-confirm-password"
            className="block text-sm font-medium text-foreground"
          >
            Confirm new password
          </label>
          <input
            id="reset-confirm-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (errors.confirmPassword) {
                setErrors((p) => ({ ...p, confirmPassword: undefined }));
              }
            }}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword ? "reset-confirm-error" : undefined
            }
            placeholder="Re-enter your new password"
            className={cn(
              "h-11 w-full rounded-xl border bg-background px-3.5 text-sm text-foreground outline-none transition-all duration-150 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
              errors.confirmPassword ? "border-destructive" : "border-input",
            )}
          />
          {errors.confirmPassword ? (
            <p id="reset-confirm-error" className="text-xs text-destructive">
              {errors.confirmPassword}
            </p>
          ) : null}
        </div>

        <motion.div
          whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
        >
          <Button
            type="submit"
            disabled={submitting || !token}
            className="h-11 w-full gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Resetting password...
              </>
            ) : (
              <>
                <KeyRound className="size-4" aria-hidden="true" />
                Reset Password
              </>
            )}
          </Button>
        </motion.div>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link
          href="/login"
          className="font-semibold text-primary hover:underline"
        >
          Back to Login
        </Link>
      </p>
    </AuthSplitLayout>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-surface">
          <Loader2
            className="size-6 animate-spin text-primary"
            aria-label="Loading"
          />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
