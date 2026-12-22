"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Mail,
  RotateCcw,
  Save,
  ShieldCheck,
  Store,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "@/components/manager/image-upload";
import {
  Badge,
  EmptyState,
  ErrorState,
  Field,
  PageHeader,
  Panel,
  Skeleton,
  StoreStatusBadge,
  buttonOutlineClass,
  buttonPrimaryClass,
  inputClass,
} from "@/components/manager/manager-ui";
import { ApiError, apiRequest, getErrorMessage, getFieldErrors } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { formatStatusLabel } from "@/lib/format";
import { getRoleHome } from "@/lib/redirect";
import type { ManagerProfileResponse } from "@/lib/manager-types";

interface ProfileFormState {
  name: string;
  image: string | null;
}

type ProfileFormErrors = Partial<Record<keyof ProfileFormState | "form", string>>;

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const profileFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(80, "Name must be at most 80 characters"),
  image: z
    .string()
    .trim()
    .url("Profile image must be a valid URL")
    .max(2048, "Image URL is too long")
    .nullable(),
});

function toFormState(profile: ManagerProfileResponse): ProfileFormState {
  return {
    name: profile.user.name,
    image: profile.user.image ?? null,
  };
}

function ProfileSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading profile">
      <div className="space-y-2">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Skeleton className="h-96 w-full rounded-2xl" />
        <Skeleton className="h-[420px] w-full rounded-2xl" />
      </div>
    </div>
  );
}

export function SharedProfilePage() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const {
    data: session,
    isPending: sessionPending,
    refetch: refetchSession,
  } = authClient.useSession();

  const [profile, setProfile] = useState<ManagerProfileResponse | null>(null);
  const [form, setForm] = useState<ProfileFormState>({ name: "", image: null });
  const [loadedKey, setLoadedKey] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const loading = sessionPending || loadedKey !== loadKey;

  useEffect(() => {
    if (sessionPending) return;
    if (!session?.user) {
      router.replace("/login?redirect=%2Fprofile");
    }
  }, [sessionPending, session, router]);

  useEffect(() => {
    if (sessionPending || !session?.user) return;

    const controller = new AbortController();
    let active = true;

    apiRequest<ManagerProfileResponse>("/profile", {
      signal: controller.signal,
    })
      .then((data) => {
        if (!active) return;
        setProfile(data);
        setForm(toFormState(data));
        setErrors({});
        setLoadError(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        if (requestError instanceof ApiError && requestError.status === 401) {
          router.replace("/login?redirect=%2Fprofile");
          return;
        }
        setProfile(null);
        setLoadError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadedKey(loadKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [loadKey, sessionPending, session, router]);

  const updateField = <K extends keyof ProfileFormState>(
    key: K,
    value: ProfileFormState[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key] && !current.form) return current;
      const next = { ...current };
      delete next[key];
      delete next.form;
      return next;
    });
  };

  const dirty = profile
    ? JSON.stringify(form) !== JSON.stringify(toFormState(profile))
    : false;

  const handleReset = () => {
    if (!profile) return;
    setForm(toFormState(profile));
    setErrors({});
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || uploading) return;

    const result = profileFormSchema.safeParse(form);
    if (!result.success) {
      const nextErrors: ProfileFormErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof ProfileFormState | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      const data = await apiRequest<ManagerProfileResponse>("/profile", {
        method: "PATCH",
        body: {
          name: result.data.name,
          image: result.data.image ?? null,
        },
      });
      setProfile(data);
      setForm(toFormState(data));
      toast.success("Profile updated successfully.");

      window.dispatchEvent(
        new CustomEvent("greenora:manager-profile-updated", {
          detail: {
            name: data.user.name,
            image: data.user.image ?? null,
          },
        }),
      );

      if (typeof refetchSession === "function") {
        await refetchSession();
      }
      router.refresh();
    } catch (saveError) {
      const fieldErrors = getFieldErrors(saveError);
      const mapped: ProfileFormErrors = {};
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field === "name" || field === "image") {
          mapped[field] = message;
        }
      }
      const message = getErrorMessage(saveError);
      if (Object.keys(mapped).length > 0) {
        setErrors(mapped);
      } else {
        setErrors({ form: message });
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const backHref = profile
    ? profile.user.role === "MANAGER"
      ? "/manager"
      : profile.user.role === "ADMIN"
        ? "/admin"
        : getRoleHome(profile.user.role)
    : "/";

  const backLabel =
    profile?.user.role === "MANAGER"
      ? "Back to Manager Dashboard"
      : profile?.user.role === "ADMIN"
        ? "Back to Admin Dashboard"
        : "Back to Home";

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        <Link
          href={backHref}
          className="mb-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {backLabel}
        </Link>

        {loading || !session?.user ? (
          <ProfileSkeleton />
        ) : loadError || !profile ? (
          <div className="space-y-5">
            <PageHeader
              eyebrow="Account"
              title="Profile"
              description="Manage your Greenora account details and profile photo."
            />
            <ErrorState
              title="Unable to load profile"
              message={loadError ?? "Profile details are unavailable."}
              onRetry={() => setLoadKey((value) => value + 1)}
            />
          </div>
        ) : (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE }}
            className="space-y-5"
          >
            <PageHeader
              eyebrow="Account"
              title="Profile"
              description="Manage your Greenora account name and profile photo. Email, role and store assignment are managed by administrators."
            />

            {errors.form ? (
              <div
                role="alert"
                className="rounded-2xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"
              >
                {errors.form}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} noValidate>
              <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
                <Panel className="h-fit">
                  <ImageUpload
                    label="Profile photo"
                    description="JPG, PNG or WebP · Maximum 5 MB"
                    value={form.image}
                    onChange={(url) => updateField("image", url)}
                    error={errors.image}
                    scope="avatar"
                    aspect="square"
                    disabled={saving}
                    onUploadingChange={setUploading}
                  />
                  <p className="mt-3 rounded-xl bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                    Your photo is uploaded through the secure authenticated
                    avatar upload endpoint and shown across your Greenora
                    account.
                  </p>
                </Panel>

                <div className="space-y-5">
                  <Panel>
                    <div className="mb-4 flex items-center gap-2">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                        <UserRound className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-base font-semibold text-foreground">
                          Personal information
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Update the name displayed across Greenora.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field
                        label="Full name"
                        htmlFor="profile-name"
                        required
                        error={errors.name}
                        className="sm:col-span-2"
                      >
                        <input
                          id="profile-name"
                          type="text"
                          value={form.name}
                          onChange={(event) =>
                            updateField("name", event.target.value)
                          }
                          className={inputClass}
                          placeholder="Your full name"
                          maxLength={80}
                          autoComplete="name"
                          disabled={saving}
                          aria-invalid={Boolean(errors.name)}
                          aria-describedby={
                            errors.name ? "profile-name-error" : undefined
                          }
                        />
                      </Field>

                      <Field
                        label="Email address"
                        htmlFor="profile-email"
                        hint="Email is managed by your Better Auth account and cannot be changed here."
                        className="sm:col-span-2"
                      >
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <input
                            id="profile-email"
                            type="email"
                            value={profile.user.email}
                            readOnly
                            disabled
                            className={`${inputClass} pl-9`}
                            aria-describedby="profile-email-hint"
                          />
                        </div>
                      </Field>
                    </div>

                    <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleReset}
                        disabled={!dirty || saving || uploading}
                        className={buttonOutlineClass}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        Reset changes
                      </Button>
                      <Button
                        type="submit"
                        disabled={saving || uploading || !dirty}
                        className={buttonPrimaryClass}
                      >
                        {saving ? (
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Save className="size-4" aria-hidden="true" />
                        )}
                        {saving ? "Saving..." : "Save profile"}
                      </Button>
                    </div>
                  </Panel>

                  <Panel>
                    <div className="mb-4 flex items-center gap-2">
                      <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                        <ShieldCheck className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h2 className="text-base font-semibold text-foreground">
                          {profile.user.role === "MANAGER"
                            ? "Account & store assignment"
                            : "Account details"}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Read-only account details managed by Greenora.
                        </p>
                      </div>
                    </div>

                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-border/80 bg-surface/60 px-3.5 py-3">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Role
                        </dt>
                        <dd className="mt-1.5">
                          <Badge tone="green">
                            {formatStatusLabel(profile.user.role)}
                          </Badge>
                        </dd>
                      </div>
                      <div className="rounded-xl border border-border/80 bg-surface/60 px-3.5 py-3">
                        <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Account status
                        </dt>
                        <dd className="mt-1.5">
                          <Badge tone={profile.user.isActive ? "green" : "red"}>
                            {profile.user.isActive ? "Active" : "Deactivated"}
                          </Badge>
                        </dd>
                      </div>
                    </dl>

                    {profile.user.role === "MANAGER" ? (
                      <div className="mt-4">
                        {profile.store ? (
                          <div className="rounded-xl border border-border/80 bg-surface/60 p-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-xs">
                                  <Store className="size-4" aria-hidden="true" />
                                </span>
                                <div>
                                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                                    Assigned store
                                  </p>
                                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                                    {profile.store.name}
                                  </p>
                                  <p className="mt-0.5 text-xs text-muted-foreground">
                                    {profile.store.address}
                                  </p>
                                </div>
                              </div>
                              <StoreStatusBadge status={profile.store.status} />
                            </div>
                            <Link
                              href="/manager/store"
                              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:underline"
                            >
                              Manage store details
                              <ArrowRight className="size-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        ) : (
                          <EmptyState
                            icon={Store}
                            title="No store assigned yet"
                            description="An administrator needs to assign a store to your manager account. You can update your profile in the meantime."
                            className="py-8"
                          />
                        )}
                      </div>
                    ) : null}
                  </Panel>
                </div>
              </div>
            </form>
          </motion.div>
        )}
      </div>
    </main>
  );
}
