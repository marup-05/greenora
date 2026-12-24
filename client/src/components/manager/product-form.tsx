"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { z } from "zod";
import {
  ArrowLeft,
  Loader2,
  Package,
  Save,
  AlertTriangle,
  Store as StoreIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ImageUpload } from "@/components/manager/image-upload";
import {
  ErrorState,
  Field,
  PageHeader,
  Panel,
  Skeleton,
  buttonOutlineClass,
  buttonPrimaryClass,
  inputClass,
  selectClass,
  textareaClass,
} from "@/components/manager/manager-ui";
import {
  ApiError,
  apiRequest,
  getErrorMessage,
  getFieldErrors,
} from "@/lib/api";
import type { Category, Product, Store } from "@/lib/manager-types";
import { cn } from "@/lib/utils";

interface ProductFormState {
  name: string;
  description: string;
  tagsText: string;
  categoryId: string;
  imageUrl: string | null;
  price: string;
  discountPercent: string;
  discountedPrice: string;
  unit: string;
  stock: string;
  lowStockThreshold: string;
  isActive: boolean;
}

type ProductFormErrors = Partial<
  Record<keyof ProductFormState | "form", string>
>;

const EMPTY_FORM: ProductFormState = {
  name: "",
  description: "",
  tagsText: "",
  categoryId: "",
  imageUrl: null,
  price: "",
  discountPercent: "0",
  discountedPrice: "",
  unit: "",
  stock: "0",
  lowStockThreshold: "5",
  isActive: true,
};

function requiredNumberString(label: string) {
  return z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .refine((value) => Number.isFinite(Number(value)), `${label} must be a valid number`)
    .transform(Number);
}

const productFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Product name must be at least 2 characters")
    .max(140, "Product name must be at most 140 characters"),
  description: z
    .string()
    .trim()
    .min(1, "Description is required")
    .max(2000, "Description must be at most 2000 characters"),
  tagsText: z.string(),
  categoryId: z.string().min(1, "Category is required"),
  imageUrl: z
    .string()
    .trim()
    .url("Upload a product image or provide a valid image URL")
    .max(2048, "Image URL is too long")
    .nullable()
    .refine((value): value is string => Boolean(value), {
      message: "Product image is required",
    }),
  price: requiredNumberString("Price").pipe(
    z
      .number()
      .min(0.01, "Price must be greater than 0")
      .max(10000000, "Price is too large"),
  ),
  discountPercent: requiredNumberString("Discount").pipe(
    z
      .number()
      .min(0, "Discount cannot be negative")
      .max(90, "Discount cannot exceed 90%"),
  ),
  discountedPrice: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (Number.isFinite(Number(value)) && Number(value) > 0),
      "Discounted price must be greater than 0",
    ),
  unit: z
    .string()
    .trim()
    .min(1, "Unit is required")
    .max(30, "Unit must be at most 30 characters"),
  stock: requiredNumberString("Stock").pipe(
    z
      .number()
      .int("Stock must be a whole number")
      .min(0, "Stock cannot be negative"),
  ),
  lowStockThreshold: requiredNumberString("Low stock threshold").pipe(
    z
      .number()
      .int("Low stock threshold must be a whole number")
      .min(0, "Low stock threshold cannot be negative"),
  ),
  isActive: z.boolean(),
});

function computeEffectivePrice(priceStr: string, discountPercentStr: string): string {
  const price = Number(priceStr);
  const discount = Number(discountPercentStr);
  if (!Number.isFinite(price) || price <= 0) return "";
  if (!Number.isFinite(discount) || discount <= 0) return "";
  const effective = Math.round(price * (1 - discount / 100) * 100) / 100;
  return effective > 0 ? String(effective) : "";
}

function productToForm(product: Product): ProductFormState {
  const categoryId =
    typeof product.categoryId === "string"
      ? product.categoryId
      : (product.categoryId?._id ?? product.category?._id ?? "");
  const discountPercent = product.discountPercent ?? 0;

  return {
    name: product.name,
    description: product.description,
    tagsText: (product.tags ?? []).join(", "),
    categoryId,
    imageUrl: product.imageUrl,
    price: String(product.price),
    discountPercent: String(discountPercent),
    discountedPrice:
      discountPercent > 0 ? String(product.effectivePrice) : "",
    unit: product.unit,
    stock: String(product.stock),
    lowStockThreshold: String(product.lowStockThreshold),
    isActive: Boolean(product.isActive),
  };
}

function ProductFormSkeleton({ isEdit }: { isEdit: boolean }) {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading product form">
      <div className="space-y-2">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <Skeleton className="h-6 w-40" />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-11 w-full sm:col-span-2" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-24 w-full sm:col-span-2" />
            <Skeleton className="h-11 w-full sm:col-span-2" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
          <p className="sr-only">
            {isEdit ? "Loading product details" : "Loading product form"}
          </p>
        </div>
        <div className="space-y-5">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-36 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function ProductForm({ productId }: { productId?: string }) {
  const isEdit = Boolean(productId);
  const router = useRouter();

  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [assignedStore, setAssignedStore] = useState<Store | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [storeMissing, setStoreMissing] = useState(false);
  const [storeName, setStoreName] = useState("");
  const [storeNameError, setStoreNameError] = useState<string | null>(null);
  const [creatingStore, setCreatingStore] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [initialCategoryId, setInitialCategoryId] = useState("");
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<ProductFormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const requestKey = `${productId ?? "new"}:${loadKey}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const categoriesRequest = apiRequest<{ items: Category[] }>("/categories", {
      signal: controller.signal,
    });
    const storeRequest = apiRequest<{ store: Store }>("/manager/store", {
      signal: controller.signal,
    })
      .then((data) => ({
        store: data.store,
        error: null as string | null,
        noStore: false,
      }))
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          throw requestError;
        }
        return {
          store: null as Store | null,
          error: getErrorMessage(requestError),
          noStore:
            requestError instanceof ApiError &&
            requestError.errorCode === "NO_ASSIGNED_STORE",
        };
      });
    const productRequest = productId
      ? apiRequest<{ product: Product }>(`/products/${productId}`, {
          signal: controller.signal,
        })
      : Promise.resolve(null);

    Promise.all([categoriesRequest, productRequest, storeRequest])
      .then(([categoryData, productData, storeResult]) => {
        if (!active) return;
        setCategories(categoryData.items ?? []);
        setAssignedStore(storeResult.store);
        setStoreError(storeResult.error);
        setStoreMissing(storeResult.noStore);

        if (productData?.product) {
          const loadedProduct = productData.product;
          const nextForm = productToForm(loadedProduct);
          setProduct(loadedProduct);
          setInitialCategoryId(nextForm.categoryId);
          setForm(nextForm);
        } else {
          setProduct(null);
          setInitialCategoryId("");
          setForm(EMPTY_FORM);
        }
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
        setLoadError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [productId, loadKey, requestKey]);

  const categoryOptions = useMemo(() => {
    const options = [...categories];
    if (!initialCategoryId || options.some((item) => item._id === initialCategoryId)) {
      return options;
    }

    const relatedCategory =
      product?.category ??
      (product && product.categoryId && typeof product.categoryId === "object"
        ? product.categoryId
        : null);

    options.unshift({
      _id: initialCategoryId,
      name: relatedCategory?.name ?? "Current category",
      slug: relatedCategory?.slug ?? "current-category",
      description: relatedCategory?.description ?? "",
      imageUrl: relatedCategory?.imageUrl ?? "",
      isActive: relatedCategory?.isActive ?? false,
    });
    return options;
  }, [categories, initialCategoryId, product]);

  const selectedCategory = categoryOptions.find(
    (option) => option._id === form.categoryId,
  );
  const hasInactiveSelectedCategory = selectedCategory
    ? !selectedCategory.isActive
    : false;

  const updateField = <K extends keyof ProductFormState>(
    key: K,
    value: ProductFormState[K],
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

  const handleCreateStore = async () => {
    if (creatingStore || submitting) return;

    const name = storeName.trim();
    if (name.length < 2) {
      setStoreNameError("Store name must be at least 2 characters");
      return;
    }
    if (name.length > 100) {
      setStoreNameError("Store name must be at most 100 characters");
      return;
    }

    setCreatingStore(true);
    setStoreNameError(null);
    try {
      const data = await apiRequest<{ store: Store }>("/manager/store", {
        method: "POST",
        body: { name },
      });
      setAssignedStore(data.store);
      setStoreError(null);
      setStoreMissing(false);
      setStoreName("");
      toast.success("Store created successfully. You can now add products.");
    } catch (createError) {
      const fieldErrors = getFieldErrors(createError);
      setStoreNameError(fieldErrors.name ?? getErrorMessage(createError));
      toast.error(getErrorMessage(createError));
    } finally {
      setCreatingStore(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || uploading) return;

    const nextErrors: ProductFormErrors = {};
    const parsedTags = form.tagsText
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    if (parsedTags.length > 20) {
      nextErrors.tagsText = "A product can have at most 20 tags";
    } else if (parsedTags.some((tag) => tag.length > 40)) {
      nextErrors.tagsText = "Each tag must be at most 40 characters";
    }

    const result = productFormSchema.safeParse(form);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof ProductFormState | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    if (result.data.discountedPrice !== "") {
      const discounted = Number(result.data.discountedPrice);
      if (discounted > result.data.price) {
        nextErrors.discountedPrice =
          "Discounted price cannot be greater than the regular price";
      } else {
        const computedDiscount =
          Math.round(
            ((result.data.price - discounted) / result.data.price) * 10000,
          ) / 100;
        if (computedDiscount > 90) {
          nextErrors.discountedPrice =
            "Discounted price cannot reduce the price by more than 90%";
        }
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setErrors({});

    try {
      const payload: Record<string, unknown> = {
        name: result.data.name,
        description: result.data.description,
        tags: parsedTags,
        imageUrl: result.data.imageUrl,
        price: result.data.price,
        discountPercent: result.data.discountPercent,
        unit: result.data.unit,
        stock: result.data.stock,
        lowStockThreshold: result.data.lowStockThreshold,
        isActive: result.data.isActive,
      };

      // Keep an existing inactive category untouched when editing other fields.
      if (!isEdit || result.data.categoryId !== initialCategoryId) {
        payload.categoryId = result.data.categoryId;
      }

      if (isEdit && productId) {
        await apiRequest<{ product: Product }>(`/products/${productId}`, {
          method: "PATCH",
          body: payload,
        });
        toast.success("Product updated successfully.");
      } else {
        await apiRequest<{ product: Product }>("/products", {
          method: "POST",
          body: payload,
        });
        toast.success("Product created successfully.");
      }

      router.push("/manager/products");
      router.refresh();
    } catch (submitError) {
      const fieldErrors = getFieldErrors(submitError);
      const mappedErrors: ProductFormErrors = {};
      for (const [field, message] of Object.entries(fieldErrors)) {
        const key = (field.startsWith("tags") ? "tagsText" : field) as
          | keyof ProductFormState
          | undefined;
        if (key && key in form && !mappedErrors[key]) {
          mappedErrors[key] = message;
        }
      }

      const message = getErrorMessage(submitError);
      if (Object.keys(mappedErrors).length > 0) {
        setErrors(mappedErrors);
      } else {
        setErrors({ form: message });
      }
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <ProductFormSkeleton isEdit={isEdit} />;
  }

  if (loadError) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Catalog"
          title={isEdit ? "Edit product" : "Add product"}
          description="Manage the products available in your store."
          actions={
            <Link
              href="/manager/products"
              className={`inline-flex items-center justify-center ${buttonOutlineClass}`}
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to products
            </Link>
          }
        />
        <ErrorState
          title={isEdit ? "Unable to load product" : "Unable to load categories"}
          message={loadError}
          onRetry={() => setLoadKey((value) => value + 1)}
        />
      </div>
    );
  }

  const noCategoriesAvailable = categoryOptions.length === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Catalog"
        title={isEdit ? "Edit product" : "Add product"}
        description={
          isEdit
            ? "Update product information, pricing, visibility and stock."
            : "Create a new product for your assigned store."
        }
        actions={
          <Link
            href="/manager/products"
            className={`inline-flex items-center justify-center ${buttonOutlineClass}`}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to products
          </Link>
        }
      />

      {storeError && !storeMissing && !assignedStore && !product?.store ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-tone-amber-border bg-tone-amber-bg px-4 py-3 text-sm text-tone-amber-text"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            Unable to load assigned store: <strong>{storeError}</strong>
          </p>
        </div>
      ) : null}

      {noCategoriesAvailable ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-tone-amber-border bg-tone-amber-bg px-4 py-3 text-sm text-tone-amber-text"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>
            No active categories are available. Ask an administrator to create
            or reactivate a category before adding products.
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
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
          <Panel>
            <div className="mb-4 flex items-center gap-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <Package className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Product details
                </h2>
                <p className="text-xs text-muted-foreground">
                  Required fields are marked with an asterisk.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {!isEdit && !assignedStore && storeMissing ? (
                <Field
                  label="Store name"
                  htmlFor="product-store-name"
                  required
                  error={storeNameError ?? undefined}
                  hint="Create your store once to start adding products. This store will be reused automatically for future products."
                  className="sm:col-span-2"
                >
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <StoreIcon
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="product-store-name"
                        type="text"
                        value={storeName}
                        onChange={(event) => {
                          setStoreName(event.target.value);
                          if (storeNameError) setStoreNameError(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void handleCreateStore();
                          }
                        }}
                        placeholder="Enter your store name"
                        maxLength={100}
                        disabled={creatingStore || submitting}
                        className={cn(inputClass, "pl-9")}
                        aria-invalid={Boolean(storeNameError)}
                        aria-describedby={
                          storeNameError
                            ? "product-store-name-error"
                            : "product-store-name-hint"
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      onClick={() => void handleCreateStore()}
                      disabled={
                        creatingStore ||
                        submitting ||
                        storeName.trim().length < 2
                      }
                      className={cn(buttonPrimaryClass, "shrink-0")}
                    >
                      {creatingStore ? (
                        <Loader2
                          className="size-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <StoreIcon className="size-4" aria-hidden="true" />
                      )}
                      {creatingStore ? "Creating store..." : "Create store"}
                    </Button>
                  </div>
                </Field>
              ) : (
                <Field
                  label="Store name"
                  htmlFor="product-store-name"
                  error={
                    !assignedStore && !product?.store && storeError
                      ? storeError
                      : undefined
                  }
                  hint="Products are automatically assigned to your managed store."
                  className="sm:col-span-2"
                >
                  <input
                    id="product-store-name"
                    type="text"
                    value={
                      assignedStore?.name ??
                      product?.store?.name ??
                      ""
                    }
                    placeholder={
                      storeError
                        ? "Store unavailable"
                        : "No assigned store found"
                    }
                    readOnly
                    disabled
                    className={inputClass}
                    aria-describedby={
                      !assignedStore && !product?.store && storeError
                        ? "product-store-name-error"
                        : "product-store-name-hint"
                    }
                  />
                </Field>
              )}

              <Field
                label="Product name"
                htmlFor="product-name"
                required
                error={errors.name}
                className="sm:col-span-2"
              >
                <input
                  id="product-name"
                  type="text"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  className={inputClass}
                  placeholder="e.g. Organic Honeycrisp Apples"
                  maxLength={140}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={
                    errors.name ? "product-name-error" : undefined
                  }
                />
              </Field>

              <Field
                label="Category"
                htmlFor="product-category"
                required
                error={errors.categoryId}
                hint={
                  hasInactiveSelectedCategory
                    ? "This category is inactive. Choose an active category to change it; leaving it unchanged keeps it as-is when saving other fields."
                    : "Only active categories can be selected."
                }
              >
                <select
                  id="product-category"
                  value={form.categoryId}
                  onChange={(event) =>
                    updateField("categoryId", event.target.value)
                  }
                  className={selectClass}
                  disabled={submitting || noCategoriesAvailable}
                  aria-invalid={Boolean(errors.categoryId)}
                  aria-describedby={
                    errors.categoryId
                      ? "product-category-error"
                      : "product-category-hint"
                  }
                >
                  <option value="">Select a category</option>
                  {categoryOptions.map((category) => (
                    <option key={category._id} value={category._id}>
                      {category.name}
                      {category.isActive ? "" : " (inactive)"}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Unit"
                htmlFor="product-unit"
                required
                error={errors.unit}
                hint="e.g. kg, piece, pack, litre"
              >
                <input
                  id="product-unit"
                  type="text"
                  value={form.unit}
                  onChange={(event) => updateField("unit", event.target.value)}
                  className={inputClass}
                  placeholder="kg"
                  maxLength={30}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.unit)}
                  aria-describedby={
                    errors.unit ? "product-unit-error" : "product-unit-hint"
                  }
                />
              </Field>

              <Field
                label="Description"
                htmlFor="product-description"
                required
                error={errors.description}
                hint={`${form.description.length}/2000 characters`}
                className="sm:col-span-2"
              >
                <textarea
                  id="product-description"
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                  className={textareaClass}
                  placeholder="Describe the product, its freshness, origin and key details..."
                  maxLength={2000}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.description)}
                  aria-describedby={
                    errors.description
                      ? "product-description-error"
                      : "product-description-hint"
                  }
                />
              </Field>

              <Field
                label="Tags"
                htmlFor="product-tags"
                error={errors.tagsText}
                hint="Optional. Separate tags with commas (max 20 tags, 40 characters each)."
                className="sm:col-span-2"
              >
                <input
                  id="product-tags"
                  type="text"
                  value={form.tagsText}
                  onChange={(event) =>
                    updateField("tagsText", event.target.value)
                  }
                  className={inputClass}
                  placeholder="organic, fresh, local"
                  disabled={submitting}
                  aria-invalid={Boolean(errors.tagsText)}
                  aria-describedby={
                    errors.tagsText
                      ? "product-tags-error"
                      : "product-tags-hint"
                  }
                />
              </Field>
            </div>

            <div className="my-5 border-t border-border" />

            <h3 className="mb-3 text-sm font-semibold text-foreground">
              Pricing & inventory
            </h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Price (BDT)"
                htmlFor="product-price"
                required
                error={errors.price}
                hint="Base price before discount."
              >
                <input
                  id="product-price"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="10000000"
                  step="0.01"
                  value={form.price}
                  onChange={(event) => {
                    const nextPrice = event.target.value;
                    setForm((current) => ({
                      ...current,
                      price: nextPrice,
                      discountedPrice: computeEffectivePrice(
                        nextPrice,
                        current.discountPercent,
                      ),
                    }));
                    setErrors((current) => {
                      if (!current.price && !current.discountedPrice && !current.form) {
                        return current;
                      }
                      const next = { ...current };
                      delete next.price;
                      delete next.discountedPrice;
                      delete next.form;
                      return next;
                    });
                  }}
                  className={inputClass}
                  placeholder="0.00"
                  disabled={submitting}
                  aria-invalid={Boolean(errors.price)}
                  aria-describedby={
                    errors.price ? "product-price-error" : "product-price-hint"
                  }
                />
              </Field>

              <Field
                label="Discount (%)"
                htmlFor="product-discount"
                error={errors.discountPercent}
                hint="Between 0 and 90."
              >
                <input
                  id="product-discount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="90"
                  step="0.01"
                  value={form.discountPercent}
                  onChange={(event) => {
                    const nextDiscount = event.target.value;
                    setForm((current) => ({
                      ...current,
                      discountPercent: nextDiscount,
                      discountedPrice: computeEffectivePrice(
                        current.price,
                        nextDiscount,
                      ),
                    }));
                    setErrors((current) => {
                      if (
                        !current.discountPercent &&
                        !current.discountedPrice &&
                        !current.form
                      ) {
                        return current;
                      }
                      const next = { ...current };
                      delete next.discountPercent;
                      delete next.discountedPrice;
                      delete next.form;
                      return next;
                    });
                  }}
                  className={inputClass}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.discountPercent)}
                  aria-describedby={
                    errors.discountPercent
                      ? "product-discount-error"
                      : "product-discount-hint"
                  }
                />
              </Field>

              <Field
                label="Discounted price (BDT)"
                htmlFor="product-discounted-price"
                error={errors.discountedPrice}
                hint="Optional. Syncs automatically with Discount (%)."
              >
                <input
                  id="product-discounted-price"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="10000000"
                  step="0.01"
                  value={form.discountedPrice}
                  onChange={(event) => {
                    const nextDiscounted = event.target.value;
                    const price = Number(form.price);
                    const discounted = Number(nextDiscounted);
                    let nextDiscountPercent = form.discountPercent;
                    if (nextDiscounted.trim() === "") {
                      nextDiscountPercent = "0";
                    } else if (
                      Number.isFinite(price) &&
                      price > 0 &&
                      Number.isFinite(discounted) &&
                      discounted > 0 &&
                      discounted <= price
                    ) {
                      nextDiscountPercent = String(
                        Math.round(((price - discounted) / price) * 10000) /
                          100,
                      );
                    }
                    setForm((current) => ({
                      ...current,
                      discountedPrice: nextDiscounted,
                      discountPercent: nextDiscountPercent,
                    }));
                    setErrors((current) => {
                      if (
                        !current.discountedPrice &&
                        !current.discountPercent &&
                        !current.form
                      ) {
                        return current;
                      }
                      const next = { ...current };
                      delete next.discountedPrice;
                      delete next.discountPercent;
                      delete next.form;
                      return next;
                    });
                  }}
                  className={inputClass}
                  placeholder="Optional"
                  disabled={submitting}
                  aria-invalid={Boolean(errors.discountedPrice)}
                  aria-describedby={
                    errors.discountedPrice
                      ? "product-discounted-price-error"
                      : "product-discounted-price-hint"
                  }
                />
              </Field>

              <Field
                label="Stock quantity"
                htmlFor="product-stock"
                error={errors.stock}
                hint="Whole units currently available."
              >
                <input
                  id="product-stock"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={form.stock}
                  onChange={(event) => updateField("stock", event.target.value)}
                  className={inputClass}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.stock)}
                  aria-describedby={
                    errors.stock ? "product-stock-error" : "product-stock-hint"
                  }
                />
              </Field>

              <Field
                label="Low stock threshold"
                htmlFor="product-threshold"
                error={errors.lowStockThreshold}
                hint="Alert when stock falls to or below this number."
              >
                <input
                  id="product-threshold"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  value={form.lowStockThreshold}
                  onChange={(event) =>
                    updateField("lowStockThreshold", event.target.value)
                  }
                  className={inputClass}
                  disabled={submitting}
                  aria-invalid={Boolean(errors.lowStockThreshold)}
                  aria-describedby={
                    errors.lowStockThreshold
                      ? "product-threshold-error"
                      : "product-threshold-hint"
                  }
                />
              </Field>
            </div>
          </Panel>

          <div className="space-y-5">
            <Panel>
              <ImageUpload
                label="Product image"
                required
                value={form.imageUrl}
                onChange={(url) => updateField("imageUrl", url)}
                error={errors.imageUrl}
                disabled={submitting}
                onUploadingChange={setUploading}
              />
              <p className="mt-3 rounded-xl bg-surface p-3 text-xs leading-relaxed text-muted-foreground">
                Images are uploaded securely to ImgBB through the authenticated
                management upload endpoint.
              </p>
            </Panel>

            <Panel>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="product-active-label"
                    className="text-sm font-semibold text-foreground"
                  >
                    Active in storefront
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Inactive products stay in your catalog but are hidden from
                    customers.
                  </p>
                </div>
                <button
                  id="product-active"
                  type="button"
                  role="switch"
                  aria-checked={form.isActive}
                  aria-labelledby="product-active-label"
                  onClick={() => updateField("isActive", !form.isActive)}
                  disabled={submitting}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60",
                    form.isActive ? "bg-primary" : "bg-input",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-block size-5 rounded-full bg-switch-thumb shadow-sm transition-transform",
                      form.isActive ? "translate-x-5" : "translate-x-0.5",
                    )}
                  />
                </button>
              </div>
              <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-xs text-muted-foreground">
                Current status:{" "}
                <span
                  className={cn(
                    "font-semibold",
                    form.isActive ? "text-primary" : "text-muted-foreground",
                  )}
                >
                  {form.isActive ? "Active" : "Inactive"}
                </span>
              </p>
            </Panel>
          </div>
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-end">
          <Link
            href="/manager/products"
            className={`inline-flex items-center justify-center ${buttonOutlineClass}`}
          >
            Cancel
          </Link>
          <Button
            type="submit"
            disabled={
              submitting ||
              uploading ||
              (!isEdit && (!assignedStore || noCategoriesAvailable))
            }
            className={buttonPrimaryClass}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="size-4" aria-hidden="true" />
            )}
            {submitting
              ? isEdit
                ? "Saving changes..."
                : "Adding product..."
              : isEdit
                ? "Save changes"
                : "Add Product"}
          </Button>
        </div>
      </form>
    </div>
  );
}
