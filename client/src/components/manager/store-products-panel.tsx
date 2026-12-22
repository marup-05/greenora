"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Pagination,
  Panel,
  Skeleton,
  StockBadge,
  buttonOutlineClass,
  buttonPrimaryClass,
  inputClass,
  selectClass,
} from "@/components/manager/manager-ui";
import { apiRequest, getErrorMessage, isNoStoreError } from "@/lib/api";
import { formatCurrency, formatNumber } from "@/lib/format";
import { MANAGER_PRODUCT_SORTS } from "@/lib/manager-constants";
import type {
  Category,
  PaginatedResult,
  PaginationMeta,
  Product,
} from "@/lib/manager-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

type ActiveFilter = "all" | "true" | "false";
type StockFilter = "all" | "in_stock" | "low_stock" | "out_of_stock";

const PAGE_LIMIT = 9;

function StoreProductsSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading products">
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, index) => (
          <Skeleton key={index} className="h-64 w-full rounded-xl" />
        ))}
      </div>
    </div>
  );
}

export function StoreProductsPanel({
  showSectionHeading = false,
}: {
  showSectionHeading?: boolean;
}) {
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
  const [isActive, setIsActive] = useState<ActiveFilter>("all");
  const [stockStatus, setStockStatus] = useState<StockFilter>("all");
  const [sort, setSort] = useState<string>("newest");
  const [pageState, setPageState] = useState({ page: 1, search: "" });

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    isActive,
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
        // Category filter is optional; product listing still works.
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
    if (isActive !== "all") params.set("isActive", isActive);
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
  }, [
    page,
    debouncedSearch,
    categoryId,
    isActive,
    stockStatus,
    sort,
    refreshKey,
    requestKey,
  ]);

  const filtersActive =
    searchInput.trim() !== "" ||
    categoryId !== "" ||
    isActive !== "all" ||
    stockStatus !== "all" ||
    sort !== "newest";

  const clearFilters = () => {
    setSearchInput("");
    setCategoryId("");
    setIsActive("all");
    setStockStatus("all");
    setSort("newest");
    setPage(1);
  };

  const refresh = () => setRefreshKey((value) => value + 1);

  const handleDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);

    try {
      await apiRequest<{ message: string }>(`/products/${deleteTarget._id}`, {
        method: "DELETE",
      });
      toast.success("Product deleted and hidden from the storefront.");
      setDeleteTarget(null);
      if (products.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refresh();
      }
    } catch (deleteError) {
      toast.error(getErrorMessage(deleteError));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {showSectionHeading ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Store products
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              All products assigned to your store with pricing, discounts, stock
              levels and availability.
            </p>
          </div>
          <Link
            href="/manager/products/new"
            className={`inline-flex shrink-0 items-center justify-center ${buttonPrimaryClass}`}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add product
          </Link>
        </div>
      ) : null}

      {loading ? (
        <StoreProductsSkeleton />
      ) : noStore ? (
        <EmptyState
          icon={Store}
          title="No store assigned"
          description={
            error ??
            "An administrator must assign an active store to your manager account before you can manage products."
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
      ) : error ? (
        <ErrorState
          title="Unable to load products"
          message={error}
          onRetry={refresh}
        />
      ) : (
        <>
          <Panel className="p-4 sm:p-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <div className="relative sm:col-span-2 xl:col-span-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="Search products..."
                  aria-label="Search products"
                  className={cn(inputClass, "pl-9")}
                />
              </div>

              <div>
                <label htmlFor="store-product-filter-category" className="sr-only">
                  Filter by category
                </label>
                <select
                  id="store-product-filter-category"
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
                <label htmlFor="store-product-filter-status" className="sr-only">
                  Filter by product status
                </label>
                <select
                  id="store-product-filter-status"
                  value={isActive}
                  onChange={(event) => {
                    setIsActive(event.target.value as ActiveFilter);
                    setPage(1);
                  }}
                  className={selectClass}
                >
                  <option value="all">All statuses</option>
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </select>
              </div>

              <div>
                <label htmlFor="store-product-filter-stock" className="sr-only">
                  Filter by stock status
                </label>
                <select
                  id="store-product-filter-stock"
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
                <label htmlFor="store-product-filter-sort" className="sr-only">
                  Sort products
                </label>
                <select
                  id="store-product-filter-sort"
                  value={sort}
                  onChange={(event) => {
                    setSort(event.target.value);
                    setPage(1);
                  }}
                  className={selectClass}
                >
                  {MANAGER_PRODUCT_SORTS.map((option) => (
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
                  ? `${formatNumber(meta.totalItems)} product${meta.totalItems === 1 ? "" : "s"} found`
                  : "No products found"}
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
              icon={Package}
              title={
                filtersActive
                  ? "No products match your filters"
                  : "No products yet"
              }
              description={
                filtersActive
                  ? "Try adjusting your search or filter options to find what you are looking for."
                  : "Add your first product to start selling in your store."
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
                    className={`inline-flex items-center justify-center ${buttonPrimaryClass}`}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Add product
                  </Link>
                )
              }
            />
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {products.map((product) => {
                  const categoryName =
                    product.category?.name ??
                    (product.categoryId &&
                    typeof product.categoryId === "object"
                      ? product.categoryId.name
                      : "Uncategorized");
                  const hasDiscount = product.discountPercent > 0;

                  return (
                    <article
                      key={product._id}
                      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition-shadow hover:shadow-md"
                    >
                      <div className="relative h-32 bg-surface sm:h-36">
                        {product.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={product.imageUrl}
                            alt={product.name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center text-muted-foreground">
                            <Package className="size-6" aria-hidden="true" />
                          </div>
                        )}
                        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                          <Badge tone={product.isActive ? "green" : "slate"}>
                            {product.isActive ? "Active" : "Inactive"}
                          </Badge>
                          {hasDiscount ? (
                            <Badge tone="orange">
                              {formatNumber(product.discountPercent)}% off
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col p-3">
                        <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-primary">
                          {categoryName}
                        </p>
                        <h3 className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-foreground">
                          {product.name}
                        </h3>

                        <div className="mt-2 flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-1">
                              <span className="text-base font-bold text-foreground tabular-nums">
                                {formatCurrency(product.effectivePrice)}
                              </span>
                              <span className="text-[11px] text-muted-foreground">
                                / {product.unit}
                              </span>
                            </div>
                            {hasDiscount ? (
                              <p className="text-[11px] text-muted-foreground line-through tabular-nums">
                                {formatCurrency(product.price)}
                              </p>
                            ) : null}
                          </div>
                          <StockBadge
                            stock={product.stock}
                            threshold={product.lowStockThreshold}
                          />
                        </div>

                        <p className="mt-1.5 text-[11px] text-muted-foreground">
                          {formatNumber(product.stock)} {product.unit} available
                          · low-stock alert at{" "}
                          {formatNumber(product.lowStockThreshold)}
                        </p>

                        <div className="mt-auto flex items-center gap-1.5 pt-2.5">
                          <Link
                            href={`/manager/products/${product._id}/edit`}
                            className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <Pencil className="size-3" aria-hidden="true" />
                            Edit
                          </Link>
                          {product.isActive ? (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => setDeleteTarget(product)}
                              className="h-8 gap-1 rounded-lg border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 hover:text-red-800"
                            >
                              <Trash2 className="size-3" aria-hidden="true" />
                              Delete
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {meta ? <Pagination meta={meta} onPageChange={setPage} /> : null}
            </>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete product?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be deactivated and hidden from the storefront. Existing order history is preserved, and you can reactivate it later by editing the product.`
            : ""
        }
        confirmLabel="Delete product"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
