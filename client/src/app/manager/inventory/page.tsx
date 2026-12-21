"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Store,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Badge,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Panel,
  Skeleton,
  StockBadge,
  buttonOutlineClass,
  inputClass,
  selectClass,
} from "@/components/manager/manager-ui";
import { apiRequest, getErrorMessage, isNoStoreError } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/format";
import type {
  Category,
  PaginatedResult,
  PaginationMeta,
  Product,
} from "@/lib/manager-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

type StockFilter = "all" | "in_stock" | "low_stock" | "out_of_stock";

const PAGE_LIMIT = 8;

const INVENTORY_SORTS = [
  { value: "stock_asc", label: "Lowest stock first" },
  { value: "stock_desc", label: "Highest stock first" },
  { value: "name_asc", label: "Name A–Z" },
  { value: "newest", label: "Newest products" },
] as const;

function InventorySkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading inventory">
      <div className="space-y-2">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="space-y-3">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-28 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

function matchesStockFilter(product: Product, filter: StockFilter): boolean {
  if (filter === "all") return true;
  if (filter === "out_of_stock") return product.stock === 0;
  if (filter === "low_stock") {
    return product.stock > 0 && product.stock <= product.lowStockThreshold;
  }
  return product.stock > 0;
}

function InventoryRow({
  product,
  onUpdated,
}: {
  product: Product;
  onUpdated: (product: Product, refreshList: boolean) => void;
}) {
  const [stockDraft, setStockDraft] = useState<string | null>(null);
  const [thresholdDraft, setThresholdDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const stockInput = stockDraft ?? String(product.stock);
  const thresholdInput = thresholdDraft ?? String(product.lowStockThreshold);

  const categoryName =
    product.category?.name ??
    (product.categoryId && typeof product.categoryId === "object"
      ? product.categoryId.name
      : "Uncategorized");

  const parsedStock = Number(stockInput);
  const parsedThreshold = Number(thresholdInput);
  const stockValid =
    stockInput.trim() !== "" &&
    Number.isFinite(parsedStock) &&
    Number.isInteger(parsedStock) &&
    parsedStock >= 0;
  const thresholdValid =
    thresholdInput.trim() !== "" &&
    Number.isFinite(parsedThreshold) &&
    Number.isInteger(parsedThreshold) &&
    parsedThreshold >= 0;

  const dirty =
    parsedStock !== product.stock || parsedThreshold !== product.lowStockThreshold;

  const handleSave = async () => {
    if (saving) return;
    setLocalError(null);

    if (!stockValid) {
      setLocalError("Stock must be a whole number of 0 or more.");
      return;
    }
    if (!thresholdValid) {
      setLocalError("Low-stock threshold must be a whole number of 0 or more.");
      return;
    }

    setSaving(true);
    try {
      const data = await apiRequest<{ product: Product }>(
        `/products/${product._id}`,
        {
          method: "PATCH",
          body: {
            stock: parsedStock,
            lowStockThreshold: parsedThreshold,
          },
        },
      );
      toast.success(`Inventory updated for ${product.name}.`);
      setStockDraft(null);
      setThresholdDraft(null);
      onUpdated(data.product, false);
    } catch (saveError) {
      const message = getErrorMessage(saveError);
      setLocalError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_184px_140px_auto] lg:items-end">
        <div className="flex min-w-0 items-start gap-3">
          <span className="size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-surface">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt=""
                className="size-full object-cover"
                loading="lazy"
              />
            ) : (
              <span className="flex size-full items-center justify-center text-muted-foreground">
                <Boxes className="size-5" aria-hidden="true" />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
              {categoryName}
            </p>
            <h2 className="mt-0.5 line-clamp-2 text-sm font-semibold text-foreground">
              {product.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <StockBadge
                stock={product.stock}
                threshold={product.lowStockThreshold}
              />
              {!product.isActive ? <Badge tone="slate">Inactive</Badge> : null}
              <span className="text-xs text-muted-foreground">
                {formatCurrency(product.effectivePrice)} / {product.unit}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatNumber(product.stock)} {product.unit} on hand · alert at{" "}
              {formatNumber(product.lowStockThreshold)}
            </p>
            <Link
              href={`/manager/products/${product._id}/edit`}
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-hover focus-visible:outline-none focus-visible:underline"
            >
              <Pencil className="size-3" aria-hidden="true" />
              Edit details
            </Link>
          </div>
        </div>

        <div>
          <label
            htmlFor={`stock-${product._id}`}
            className="mb-1 block text-[11px] font-medium text-muted-foreground lg:sr-only"
          >
            Stock quantity ({product.unit})
          </label>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Decrease stock for ${product.name}`}
              disabled={saving || (stockValid ? parsedStock <= 0 : false)}
              onClick={() => {
                const base = stockValid ? parsedStock : product.stock;
                setStockDraft(String(Math.max(0, base - 1)));
                setLocalError(null);
              }}
              className="size-10 shrink-0 rounded-xl border-border"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </Button>
            <input
              id={`stock-${product._id}`}
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={stockInput}
              onChange={(event) => {
                setStockDraft(event.target.value);
                setLocalError(null);
              }}
              disabled={saving}
              aria-invalid={!stockValid && stockInput.trim() !== ""}
              className={cn(inputClass, "h-10 min-w-0 px-2 text-center")}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={`Increase stock for ${product.name}`}
              disabled={saving}
              onClick={() => {
                const base = stockValid ? parsedStock : product.stock;
                setStockDraft(String(base + 1));
                setLocalError(null);
              }}
              className="size-10 shrink-0 rounded-xl border-border"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div>
          <label
            htmlFor={`threshold-${product._id}`}
            className="mb-1 block text-[11px] font-medium text-muted-foreground lg:sr-only"
          >
            Low-stock alert threshold
          </label>
          <input
            id={`threshold-${product._id}`}
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={thresholdInput}
            onChange={(event) => {
              setThresholdDraft(event.target.value);
              setLocalError(null);
            }}
            disabled={saving}
            aria-invalid={!thresholdValid && thresholdInput.trim() !== ""}
            className={cn(inputClass, "h-10")}
          />
        </div>

        <Button
          type="button"
          onClick={handleSave}
          disabled={saving || !dirty}
          className="h-10 gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
        >
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {saving ? "Saving..." : "Save stock"}
        </Button>
      </div>

      {localError ? (
        <p
          role="alert"
          className="mt-3 rounded-lg bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive"
        >
          {localError}
        </p>
      ) : null}
    </article>
  );
}

export default function ManagerInventoryPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noStore, setNoStore] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput, 350);
  const [categoryId, setCategoryId] = useState("");
  const [stockStatus, setStockStatus] = useState<StockFilter>("all");
  const [sort, setSort] = useState<string>("stock_asc");
  const [pageState, setPageState] = useState({ page: 1, search: "" });

  const page = pageState.search === debouncedSearch ? pageState.page : 1;
  const setPage = (nextPage: number | ((current: number) => number)) => {
    setPageState((current) => {
      const basePage = current.search === debouncedSearch ? current.page : 1;
      const resolved =
        typeof nextPage === "function" ? nextPage(basePage) : nextPage;
      return { page: resolved, search: debouncedSearch };
    });
  };

  const requestKey = JSON.stringify([
    page,
    debouncedSearch,
    categoryId,
    stockStatus,
    sort,
    refreshKey,
  ]);
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    apiRequest<{ items: Category[] }>("/categories", {
      signal: controller.signal,
    })
      .then((data) => {
        if (active) setCategories(data.items ?? []);
      })
      .catch(() => {
        // Category filter is optional.
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(PAGE_LIMIT));
    params.set("sort", sort);
    if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
    if (categoryId) params.set("categoryId", categoryId);
    if (stockStatus !== "all") params.set("stockStatus", stockStatus);

    apiRequest<PaginatedResult<Product>>(
      `/manager/products?${params.toString()}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!active) return;
        setProducts(data.items ?? []);
        setMeta(data.meta);
        setError(null);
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
        setProducts([]);
        setMeta(null);
        setNoStore(isNoStoreError(requestError));
        setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [page, debouncedSearch, categoryId, stockStatus, sort, refreshKey, requestKey]);

  const filtersActive =
    searchInput.trim() !== "" ||
    categoryId !== "" ||
    stockStatus !== "all" ||
    sort !== "stock_asc";

  const clearFilters = () => {
    setSearchInput("");
    setCategoryId("");
    setStockStatus("all");
    setSort("stock_asc");
    setPage(1);
  };

  const refresh = () => setRefreshKey((value) => value + 1);

  const handleUpdated = (updated: Product) => {
    if (!matchesStockFilter(updated, stockStatus)) {
      refresh();
      return;
    }
    setProducts((current) =>
      current.map((item) => (item._id === updated._id ? updated : item)),
    );
  };

  if (loading) {
    return <InventorySkeleton />;
  }

  if (noStore) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Operations"
          title="Inventory"
          description="Manage stock quantities and low-stock thresholds for your store."
        />
        <EmptyState
          icon={Store}
          title="No store assigned"
          description={
            error ??
            "An administrator must assign an active store before you can manage inventory."
          }
          action={
            <Button
              type="button"
              variant="outline"
              onClick={refresh}
              className={buttonOutlineClass}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Check again
            </Button>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-5">
        <PageHeader
          eyebrow="Operations"
          title="Inventory"
          description="Manage stock quantities and low-stock thresholds for your store."
        />
        <ErrorState
          title="Unable to load inventory"
          message={error}
          onRetry={refresh}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operations"
        title="Inventory"
        description="Adjust stock quantities and low-stock alert thresholds. Changes save directly to your store's products."
        actions={
          <Link
            href="/manager/products"
            className={`inline-flex items-center justify-center ${buttonOutlineClass}`}
          >
            View catalog
          </Link>
        }
      />

      <Panel className="p-4 sm:p-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search inventory..."
              aria-label="Search inventory"
              className={cn(inputClass, "pl-9")}
            />
          </div>

          <div>
            <label htmlFor="inventory-filter-category" className="sr-only">
              Filter by category
            </label>
            <select
              id="inventory-filter-category"
              value={categoryId}
              onChange={(event) => {
                setCategoryId(event.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category._id} value={category._id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inventory-filter-stock" className="sr-only">
              Filter by stock level
            </label>
            <select
              id="inventory-filter-stock"
              value={stockStatus}
              onChange={(event) => {
                setStockStatus(event.target.value as StockFilter);
                setPage(1);
              }}
              className={selectClass}
            >
              <option value="all">All stock levels</option>
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
          </div>

          <div>
            <label htmlFor="inventory-sort" className="sr-only">
              Sort inventory
            </label>
            <select
              id="inventory-sort"
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setPage(1);
              }}
              className={selectClass}
            >
              {INVENTORY_SORTS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>
            {meta
              ? `${formatNumber(meta.totalItems)} product${meta.totalItems === 1 ? "" : "s"} matching`
              : "No products matching"}
          </p>
          {filtersActive ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-semibold text-primary transition-colors hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden="true" />
              Clear filters
            </button>
          ) : null}
        </div>
      </Panel>

      {products.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title={
            filtersActive
              ? "No inventory items match your filters"
              : "No inventory to manage yet"
          }
          description={
            filtersActive
              ? "Try a different stock filter, category or search term."
              : "Add products to your catalog first, then manage their stock levels here."
          }
          action={
            filtersActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={clearFilters}
                className={buttonOutlineClass}
              >
                Clear filters
              </Button>
            ) : (
              <Link
                href="/manager/products/new"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs hover:bg-primary-hover"
              >
                Add product
              </Link>
            )
          }
        />
      ) : (
        <>
          <div className="space-y-3">
            {products.map((product) => (
              <InventoryRow
                key={product._id}
                product={product}
                onUpdated={handleUpdated}
              />
            ))}
          </div>
          {meta ? <Pagination meta={meta} onPageChange={setPage} /> : null}
        </>
      )}
    </div>
  );
}
