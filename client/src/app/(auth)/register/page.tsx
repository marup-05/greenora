
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  ShoppingBag,
  Store,
  UserPlus,
  X,
} from "lucide-react";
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

type RegisterableRole = "CUSTOMER" | "MANAGER";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Please enter a valid email address"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(72, "Password must be at most 72 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter"),
  role: z.enum(["CUSTOMER", "MANAGER"]),
});

type RegisterErrors = Partial<
  Record<"name" | "email" | "password" | "image" | "role" | "form", string>
>;

const ROLE_OPTIONS: Array<{
  value: RegisterableRole;
  title: string;
  description: string;
  icon: typeof ShoppingBag;
}> = [
  {
    value: "CUSTOMER",
    title: "Customer",
    description: "Browse groceries, manage cart & place orders",
    icon: ShoppingBag,
  },
  {
    value: "MANAGER",
    title: "Store Manager",
    description: "Manage products & orders",
    icon: Store,
  },
];

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const prefersReducedMotion = useReducedMotion();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { data: session, isPending: sessionPending } = authClient.useSession();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<RegisterableRole>("CUSTOMER");
  const [showPassword, setShowPassword] = useState(false);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);

  const [errors, setErrors] = useState<RegisterErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (sessionPending || !session?.user) return;

    const currentRole = normalizeUserRole(
      (session.user as Record<string, unknown>).role,
    );

    router.replace(
      sanitizeRedirectPath(redirectParam, getRoleHome(currentRole)),
    );
  }, [session, sessionPending, redirectParam, router]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  const passwordChecks = {
    minLength: password.length >= 6,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
  };

  const fieldMotion = (delay: number) => ({
    initial: prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 },
    animate: prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 },
    transition: {
      duration: 0.45,
      delay: prefersReducedMotion ? 0 : delay,
      ease: EASE,
    },
  });

  const handlePhotoChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      const msg = "Only JPG, PNG, or WebP images are allowed.";
      setErrors((prev) => ({ ...prev, image: msg }));
      toast.error(msg);
      event.target.value = "";
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      const msg = "Profile photo must be 5 MB or smaller.";
      setErrors((prev) => ({ ...prev, image: msg }));
      toast.error(msg);
      event.target.value = "";
      return;
    }

    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);

    setPhotoFile(file);
    setUploadedImageUrl(null);
    setPhotoPreviewUrl(URL.createObjectURL(file));
    setErrors((prev) => ({ ...prev, image: undefined }));
  };

  const handleRemovePhoto = () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);

    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setUploadedImageUrl(null);

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const uploadProfilePhoto = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("image", file);

    const response = await fetch("/api/v1/uploads/image", {
      method: "POST",
      body: formData,
    });

    const payload = (await response.json()) as {
      success?: boolean;
      message?: string;
      data?: { imageUrl?: string };
    };

    if (!response.ok || !payload.success || !payload.data?.imageUrl) {
      throw new Error(
        payload.message || "Profile photo upload failed. Please try again.",
      );
    }

    return payload.data.imageUrl;
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});

    const parsed = registerSchema.safeParse({ name, email, password, role });

    if (!parsed.success) {
      const nextErrors: RegisterErrors = {};

      for (const issue of parsed.error.issues) {
        const field = issue.path[0];

        if (
          field === "name" ||
          field === "email" ||
          field === "password" ||
          field === "role"
        ) {
          nextErrors[field] ??= issue.message;
        }
      }

      setErrors(nextErrors);
      toast.error("Please fix the highlighted fields.");
      return;
    }

    setSubmitting(true);

    try {
      let imageUrl = uploadedImageUrl ?? undefined;

      if (photoFile && !imageUrl) {
        imageUrl = await uploadProfilePhoto(photoFile);
        setUploadedImageUrl(imageUrl);
      }

      const signUpPayload = {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        role: parsed.data.role,
        ...(imageUrl ? { image: imageUrl } : {}),
      } as Parameters<typeof authClient.signUp.email>[0];

      const result = await authClient.signUp.email(signUpPayload);

      if (result.error) {
        const message =
          result.error.message || "Could not create account. Please try again.";

        setErrors({ form: message });
        toast.error(message);
        return;
      }

      const loginTarget = redirectParam
        ? `/login?redirect=${encodeURIComponent(redirectParam)}`
        : "/login";

      toast.success("Account created! Please sign in to continue.");
      router.push(loginTarget);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to register right now. Please try again.";

      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const loginHref = redirectParam
    ? `/login?redirect=${encodeURIComponent(redirectParam)}`
    : "/login";

  return (
    <AuthSplitLayout
      badge="Join Greenora"
      headline="Create your smart grocery account."
      subtitle="Shop fresh local produce as a Customer or register as a Store Manager."
    >
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
        animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: EASE }}
      >
        <div className="space-y-1">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Create an account
          </h2>
          <p className="text-sm text-muted-foreground">
            Fill in your details below or sign up with Google.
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

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-3">
          {/* Name */}
          <motion.div {...fieldMotion(0.03)} className="space-y-1">
            <label
              htmlFor="register-name"
              className="block text-sm font-medium text-foreground"
            >
              Full name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
              }}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "register-name-error" : undefined}
              placeholder="Jane Doe"
              className={cn(
                "h-11 w-full rounded-xl border bg-background px-3.5 text-sm text-foreground outline-none transition-all duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
                errors.name ? "border-destructive" : "border-input",
              )}
            />
            {errors.name ? (
              <p id="register-name-error" className="text-xs text-destructive">
                {errors.name}
              </p>
            ) : null}
          </motion.div>

          {/* Email */}
          <motion.div {...fieldMotion(0.07)} className="space-y-1">
            <label
              htmlFor="register-email"
              className="block text-sm font-medium text-foreground"
            >
              Email address
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email)
                  setErrors((p) => ({ ...p, email: undefined }));
              }}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={
                errors.email ? "register-email-error" : undefined
              }
              placeholder="you@example.com"
              className={cn(
                "h-11 w-full rounded-xl border bg-background px-3.5 text-sm text-foreground outline-none transition-all duration-200 placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/20",
                errors.email ? "border-destructive" : "border-input",
              )}
            />
            {errors.email ? (
              <p id="register-email-error" className="text-xs text-destructive">
                {errors.email}
              </p>
            ) : null}
          </motion.div>

          {/* Profile Photo */}
          <motion.div {...fieldMotion(0.11)} className="space-y-1">
            <div>
              <label
                htmlFor="register-photo"
                className="block text-sm font-medium text-foreground"
              >
                Profile photo{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                JPG, PNG or WebP · Maximum 5 MB
              </p>
            </div>

            <div className="flex items-center gap-3">
              <AnimatePresence mode="wait">
                {photoPreviewUrl ? (
                  <motion.div
                    key="preview"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.2 }}
                    className="relative size-12 shrink-0 overflow-hidden rounded-full border-2 border-primary/30 bg-surface"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreviewUrl}
                      alt="Selected profile preview"
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={handleRemovePhoto}
                      aria-label="Remove selected photo"
                      className="absolute right-0 top-0 flex size-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow-xs"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="placeholder"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex size-12 shrink-0 items-center justify-center rounded-full border border-dashed border-input bg-surface text-muted-foreground"
                  >
                    <ImagePlus className="size-5" aria-hidden="true" />
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="min-w-0 flex-1">
                <input
                  ref={fileInputRef}
                  id="register-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  className="block w-full cursor-pointer text-xs text-muted-foreground file:mr-2 file:cursor-pointer file:rounded-lg file:border file:border-border file:bg-surface file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground hover:file:bg-muted focus-visible:outline-none"
                />
                {photoFile ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {photoFile.name}
                  </p>
                ) : null}
              </div>
            </div>

            {errors.image ? (
              <p className="text-xs text-destructive">{errors.image}</p>
            ) : null}
          </motion.div>

          {/* Role Selection */}
          <motion.div
            {...fieldMotion(0.15)}
            style={{ marginBlockStart: "8px" }}
            className="space-y-1.5"
          >
            <span className="block text-sm font-medium text-foreground">
              Account role
            </span>

            <div
              role="radiogroup"
              aria-label="Select account role"
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {ROLE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = role === option.value;

                return (
                  <motion.button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                    onClick={() => setRole(option.value)}
                    className={cn(
                      "relative flex items-start gap-3 rounded-xl border p-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-primary bg-primary-soft shadow-xs"
                        : "border-border bg-background hover:bg-muted/50",
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                        selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-surface text-muted-foreground",
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-sm font-semibold text-foreground">
                          {option.title}
                        </span>
                        {selected ? (
                          <motion.span
                            initial={{ opacity: 0, scale: 0.5 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
                          >
                            <Check className="size-2.5" aria-hidden="true" />
                          </motion.span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                        {option.description}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>

          {/* Password */}
          <motion.div {...fieldMotion(0.19)} className="space-y-1">
            <label
              htmlFor="register-password"
              className="block text-sm font-medium text-foreground"
            >
              Password
            </label>

            <div className="relative">
              <input
                id="register-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errors.password)
                    setErrors((p) => ({ ...p, password: undefined }));
                }}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "register-password-error" : undefined
                }
                placeholder="At least 6 characters"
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

            <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-xs">
              <span className={cn("inline-flex items-center gap-1", passwordChecks.minLength ? "font-medium text-primary" : "text-muted-foreground")}>
                <Check className="size-3" aria-hidden="true" />
                6+ characters
              </span>
              <span className={cn("inline-flex items-center gap-1", passwordChecks.hasUpper ? "font-medium text-primary" : "text-muted-foreground")}>
                <Check className="size-3" aria-hidden="true" />
                1 uppercase
              </span>
              <span className={cn("inline-flex items-center gap-1", passwordChecks.hasLower ? "font-medium text-primary" : "text-muted-foreground")}>
                <Check className="size-3" aria-hidden="true" />
                1 lowercase
              </span>
            </div>

            {errors.password ? (
              <p id="register-password-error" className="text-xs text-destructive">
                {errors.password}
              </p>
            ) : null}
          </motion.div>

          {/* Submit */}
          <motion.div
            {...fieldMotion(0.23)}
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
                  {photoFile && !uploadedImageUrl
                    ? "Uploading photo & creating account..."
                    : "Creating account..."}
                </>
              ) : (
                <>
                  <UserPlus className="size-4" aria-hidden="true" />
                  Create Account
                </>
              )}
            </Button>
          </motion.div>
        </form>

        <motion.div {...fieldMotion(0.27)} className="mt-4">
          <div className="relative my-3 flex items-center">
            <span className="w-full border-t border-border" />
            <span className="shrink-0 px-3 text-xs font-medium text-muted-foreground uppercase">
              or continue with
            </span>
            <span className="w-full border-t border-border" />
          </div>

          <GoogleAuthButton
            redirectTo={redirectParam}
            disabled={submitting}
            label="Sign up with Google"
          />
        </motion.div>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link
            href={loginHref}
            className="font-semibold text-primary hover:underline"
          >
            Login
          </Link>
        </p>
      </motion.div>
    </AuthSplitLayout>
  );
}

export default function RegisterPage() {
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
      <RegisterForm />
    </Suspense>
  );
}
