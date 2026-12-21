
"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import {
  getRoleHome,
  normalizeUserRole,
  sanitizeRedirectPath,
} from "@/lib/redirect";
import { cn } from "@/lib/utils";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .max(72, "Password must be at most 72 characters"),
});

type LoginErrors = Partial<Record<"email" | "password" | "form", string>>;

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const prefersReducedMotion = useReducedMotion();

  const { data: session, isPending: sessionPending } = authClient.useSession();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (sessionPending || !session?.user) return;

    const role = normalizeUserRole(
      (session.user as Record<string, unknown>).role,
    );

    const target = sanitizeRedirectPath(redirectParam, getRoleHome(role));
    router.replace(target);
  }, [session, sessionPending, redirectParam, router]);

  const fieldMotion = (delay: number) => ({
    initial: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 },
    transition: {
      duration: 0.45,
      delay: prefersReducedMotion ? 0 : delay,
      ease: EASE,
    },
  });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});

    const parsed = loginSchema.safeParse({ email, password });

    if (!parsed.success) {
      const nextErrors: LoginErrors = {};

      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "email" || field === "password") {
          nextErrors[field] ??= issue.message;
        }
      }

      setErrors(nextErrors);
      toast.error("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (result.error) {
        const message =
          result.error.message ||
          "Invalid email or password. Please try again.";

        setErrors({ form: message });
        toast.error(message);
        return;
      }

      const signedUser = result.data?.user as
        | Record<string, unknown>
        | undefined;

      const role = normalizeUserRole(signedUser?.role);
      const target = sanitizeRedirectPath(redirectParam, getRoleHome(role));

      toast.success("Welcome back to Greenora!");
      router.push(target);
      router.refresh();
    } catch {
      const message = "Unable to sign in right now. Please try again.";
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const registerHref = redirectParam
    ? `/register?redirect=${encodeURIComponent(redirectParam)}`
    : "/register";

  return (
    <AuthSplitLayout
      badge="Welcome Back"
      headline="Fresh groceries, just a sign-in away."
      subtitle="Sign in to browse protected product details, manage your multi-store cart, and track deliveries."
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Sign in to your account
          </h2>
          <p className="text-sm text-muted-foreground">
            Enter your credentials or continue with Google.
          </p>
        </div>

        {errors.form ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            {errors.form}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          <motion.div {...fieldMotion(0.06)} className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-foreground"
            >
              Email address
            </label>

            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email)
                  setErrors((p) => ({ ...p, email: undefined }));
              }}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "login-email-error" : undefined}
              placeholder="you@example.com"
              className={cn(
                "h-11 w-full rounded-xl border bg-background px-3.5 text-sm text-foreground outline-none transition-all duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
                errors.email ? "border-destructive" : "border-input",
              )}
            />

            {errors.email ? (
              <p id="login-email-error" className="text-xs text-destructive">
                {errors.email}
              </p>
            ) : null}
          </motion.div>

          <motion.div {...fieldMotion(0.12)} className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-foreground"
              >
                Password
              </label>

              <button
                type="button"
                onClick={() => window.location.reload()}
                className="text-xs font-medium text-primary transition-colors hover:text-primary-hover hover:underline"
              >
                Forgot Password?
              </button>
            </div>

            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password)
                    setErrors((p) => ({ ...p, password: undefined }));
                }}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "login-password-error" : undefined
                }
                placeholder="Enter your password"
                className={cn(
                  "h-11 w-full rounded-xl border bg-background pr-10 pl-3.5 text-sm text-foreground outline-none transition-all duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
                  errors.password ? "border-destructive" : "border-input",
                )}
              />

              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>

            {errors.password ? (
              <p id="login-password-error" className="text-xs text-destructive">
                {errors.password}
              </p>
            ) : null}
          </motion.div>

          <motion.div
            {...fieldMotion(0.18)}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.99 }}
          >
            <Button
              type="submit"
              disabled={submitting}
              className="h-11 w-full gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="size-4" aria-hidden="true" />
                  Login
                </>
              )}
            </Button>
          </motion.div>
        </form>

        <motion.div {...fieldMotion(0.24)} className="mt-4">
          <div className="relative my-3 flex items-center">
            <span className="w-full border-t border-border" />
            <span className="shrink-0 px-3 text-xs font-medium text-muted-foreground uppercase">
              or continue with
            </span>
            <span className="w-full border-t border-border" />
          </div>

          <GoogleAuthButton redirectTo={redirectParam} disabled={submitting} />
        </motion.div>

        <p className="mt-5 text-center text-sm text-muted-foreground">
          New to Greenora?{" "}
          <Link
            href={registerHref}
            className="font-semibold text-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      </motion.div>
    </AuthSplitLayout>
  );
}

export default function LoginPage() {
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
      <LoginForm />
    </Suspense>
  );
}
