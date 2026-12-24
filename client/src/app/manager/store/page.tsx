"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { z } from "zod";
import {
  AlertTriangle,
  ArrowRight,
  Loader2,
  RotateCcw,
  Save,
  Store as StoreIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "@/components/manager/image-upload";
import { StoreProductsPanel } from "@/components/manager/store-products-panel";
import {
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
  selectClass,
  textareaClass,
} from "@/components/manager/manager-ui";
import {
  apiRequest,
  getErrorMessage,
  getFieldErrors,
  isNoStoreError,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Store } from "@/lib/manager-types";

interface StoreFormState {
  name: string;
  description: string;
  address: string;
  phone: string;
  imageUrl: string | null;
}

type StoreFormErrors = Partial<Record<keyof StoreFormState | "form", string>>;

const storeFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Store name must be at least 2 characters")
    .max(100, "Store name must be at most 100 characters"),
  description: z
    .string()
    .trim()
    .max(1000, "Description must be at most 1000 characters"),
  address: z
    .string()
    .trim()
    .min(2, "Address must be at least 2 characters")
    .max(250, "Address must be at most 250 characters"),
  phone: z
    .string()
    .trim()
    .max(30, "Phone must be at most 30 characters")
    .refine(
      (value) => value === "" || /^[0-9+\-()\s]*$/.test(value),
      "Phone contains invalid characters",
    ),
  imageUrl: z
    .string()
    .trim()
    .url("Store image must be a valid URL")
    .max(2048, "Image URL is too long")
    .nullable(),
});

function toFormState(store: Store): StoreFormState {
  return {
    name: store.name,
    description: store.description ?? "",
    address: store.address,
    phone: store.phone ?? "",
    imageUrl: store.imageUrl ?? null,
  };
}

function StoreSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading store">
      <div className="space-y-2">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Skeleton className="h-80 w-full rounded-2xl" />
        <Skeleton className="h-[420px] w-full rounded-2xl" />
      </div>
    </div>
  );
}

export default function ManagerStorePage() {
  const [store, setStore] = useState<Store | null>(null);
  const [form, setForm] = useState<StoreFormState>({
    name: "",
    description: "",
    address: "",
    phone: "",
    imageUrl: null,
  });
  const [loadedKey, setLoadedKey] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [noStore, setNoStore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [errors, setErrors] = useState<StoreFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const loading = loadedKey !== refreshKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    apiRequest<{ store: Store }>("/manager/store", {
      signal: controller.signal,
    })
      .then((data) => {
        if (!active) return;
        setStore(data.store);
        setForm(toFormState(data.store));
        setErrors({});
        setLoadError(null);
        setNoStore(false);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        setStore(null);
        setNoStore(isNoStoreError(requestError));
        setLoadError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadedKey(refreshKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshKey]);

  const updateField = <K extends keyof StoreFormState>(
    key: K,
    value: StoreFormState[K],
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

  const dirty = store ? JSON.stringify(form) !== JSON.stringify(toFormState(store)) : false;

  const handleReset = () => {
    if (!store) return;
    setForm(toFormState(store));
    setErrors({});
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || uploading) return;

    const result = storeFormSchema.safeParse(form);
    if (!result.success) {
      const nextErrors: StoreFormErrors = {};
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof StoreFormState | undefined;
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
      const parsed = result.data;
      const data = await apiRequest<{ store: Store }>("/manager/store", {
        method: "PATCH",
        body: {
          name: parsed.name,
          description: parsed.description,
          address: parsed.address,
          phone: parsed.phone ? parsed.phone : null,
          imageUrl: parsed.imageUrl ?? null,
        },
      });
      setStore(data.store);
      setForm(toFormState(data.store));
      toast.success("Store details updated successfully.");
    } catch (saveError) {
      const fieldErrors = getFieldErrors(saveError);
      if (Object.keys(fieldErrors).length > 0) {
        setErrors(fieldErrors as StoreFormErrors);
      }
      const message = getErrorMessage(saveError);
      setErrors((current) => ({ ...current, form: message }));
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <StoreSkeleton />;
  }

  if (noStore) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Store Manager"
          title="My Store"
          description="Your assigned store details and public profile."
        />
        <EmptyState
          icon={StoreIcon}
          title="Store access unavailable"
          description={
            loadError ??
            "An administrator must assign an active store to your manager account before you can manage it."
          }
          action={
            <Button
              type="button"
              variant="outline"
              className={buttonOutlineClass}
              onClick={() => setRefreshKey((value) => value + 1)}
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (loadError || !store) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Store Manager"
          title="My Store"
          description="Your assigned store details and public profile."
        />
        <ErrorState
          title="Unable to load store"
          message={loadError ?? "Store details are unavailable."}
          onRetry={() => setRefreshKey((value) => value + 1)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Store Manager"
        title="My Store"
        description="Update the details customers see for your assigned store."
        actions={
          <Link
            href="/manager/products"
            className={`inline-flex items-center justify-center ${buttonOutlineClass}`}
          >
            Manage products
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <StoreStatusBadge status={store.status} />
        <span className="rounded-full border border-border bg-card px-2.5 py-0.5 font-mono text-[11px]">
          /{store.slug}
        </span>
        <span>Last updated {formatDateTime(store.updatedAt)}</span>
      </div>

      {store.status !== "ACTIVE" ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-tone-amber-border bg-tone-amber-bg px-4 py-3 text-sm text-tone-amber-text"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Your store is currently <strong>{store.status.toLowerCase()}</strong>.
            You can still keep your store details up to date, but product
            creation and updates require an active store. Contact an
            administrator to change the store status.
          </p>
        </div>
      ) : null}

      {errors.form ? (
        <div
          role="alert"
          className="rounded-2xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive"
        >
          {errors.form}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <Panel className="h-fit">
            <ImageUpload
              label="Store image"
              description="Shown on your public store profile · JPG, PNG, WebP up to 5 MB"
              value={form.imageUrl}
              onChange={(url) => updateField("imageUrl", url)}
              error={errors.imageUrl}
              disabled={saving}
              onUploadingChange={setUploading}
            />
            <div className="mt-4 space-y-2 rounded-xl bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
              <p className="font-semibold text-foreground">Store visibility</p>
              <p>
                Store name, address, phone and image are visible to customers
                when your store is active. The store status and slug are
                controlled by an administrator.
              </p>
            </div>
          </Panel>

          <Panel>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Store name"
                htmlFor="store-name"
                required
                error={errors.name}
                className="sm:col-span-2"
              >
                <input
                  id="store-name"
                  type="text"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  className={inputClass}
                  placeholder="e.g. Greenora Fresh Market"
                  maxLength={100}
                  autoComplete="organization"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "store-name-error" : undefined}
                />
              </Field>

              <Field
                label="Phone"
                htmlFor="store-phone"
                error={errors.phone}
                hint="Optional. Digits, spaces, +, -, ( and ) only."
              >
                <input
                  id="store-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(event) => updateField("phone", event.target.value)}
                  className={inputClass}
                  placeholder="+880 1700-000000"
                  maxLength={30}
                  autoComplete="tel"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={
                    errors.phone ? "store-phone-error" : "store-phone-hint"
                  }
                />
              </Field>

              <Field label="Store status" htmlFor="store-status">
                <select
                  id="store-status"
                  value={store.status}
                  disabled
                  className={selectClass}
                >
                  <option value={store.status}>{store.status}</option>
                </select>
              </Field>

              <Field
                label="Address"
                htmlFor="store-address"
                required
                error={errors.address}
                className="sm:col-span-2"
              >
                <textarea
                  id="store-address"
                  value={form.address}
                  onChange={(event) =>
                    updateField("address", event.target.value)
                  }
                  className={`${textareaClass} min-h-20`}
                  placeholder="Street, area, city"
                  maxLength={250}
                  autoComplete="street-address"
                  aria-invalid={Boolean(errors.address)}
                  aria-describedby={
                    errors.address ? "store-address-error" : undefined
                  }
                />
              </Field>

              <Field
                label="Description"
                htmlFor="store-description"
                error={errors.description}
                hint={`${form.description.length}/1000 characters`}
                className="sm:col-span-2"
              >
                <textarea
                  id="store-description"
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                  className={textareaClass}
                  placeholder="Tell customers what makes your store special..."
                  maxLength={1000}
                  aria-invalid={Boolean(errors.description)}
                  aria-describedby={
                    errors.description
                      ? "store-description-error"
                      : "store-description-hint"
                  }
                />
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
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-4" aria-hidden="true" />
                )}
                {saving ? "Saving..." : "Save store details"}
              </Button>
            </div>
          </Panel>
        </div>
      </form>

      <div className="pt-2">
        <StoreProductsPanel showSectionHeading />
      </div>
    </div>
  );
}
