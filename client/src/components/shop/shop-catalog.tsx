"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  ProductCard,
  ProductCardSkeleton,
} from "@/components/shop/product-card";
import { apiRequest, getErrorMessage } from "@/lib/api";
import type {
  Category,
  PaginatedResult,
  Product,
  Store,
} from "@/lib/manager-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 8;

type SortOption = "newest" | "price_asc" | "price_desc" | "discount_desc";
type StockOption = "" | "true" | "false";

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "newest", label: "Newest first" },
  { value: "price_asc", label: "Price: Low to High" },
  { value: "price_desc", label: "Price: High to Low" },
  { value: "discount_desc", label: "Biggest Discount" },
];

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const inputClass =
  "h-10 w-full rounded-xl border border-input bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/25";

function parsePage(value: string | null): number {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1) return 1;
  return num;
}

function parseSort(value: string | null): SortOption {
  if (
    value === "price_asc" ||
    value === "price_desc" ||
    value === "discount_desc"
  ) {
    return value;
  }
  return "newest";
}

function parseStock(value: string | null): StockOption {
  if (value === "true" || value === "false") return value;
  return "";
}

function buildPageNumbers(current: number, total: number): Array<number | "..."> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const pages: Array<number | "..."> = [1];

  if (current > 3) {
    pages.push("...");
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let page = start; page <= end; page += 1) {
    pages.push(page);
  }

  if (current < total - 2) {
    pages.push("...");
  }

  pages.push(total);
  return pages;
}

export function ShopCatalog() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const prefersReducedMotion = useReducedMotion();

  const [searchInput, setSearchInput] = useState(
    () => searchParams.get("search") ?? "",
  );
  const [categoryId, setCategoryId] = useState(
    () => searchParams.get("categoryId") ?? "",
  );
  const [storeId, setStoreId] = useState(
    () => searchParams.get("storeId") ?? "",
  );
  const [minPrice, setMinPrice] = useState(
    () => searchParams.get("minPrice") ?? "",
  );
  const [maxPrice, setMaxPrice] = useState(
    () => searchParams.get("maxPrice") ?? "",
  );
  const [inStock, setInStock] = useState<StockOption>(() =>
    parseStock(searchParams.get("inStock")),
  );
  const [sort, setSort] = useState<SortOption>(() =>
    parseSort(searchParams.get("sort")),
  );
  const [page, setPage] = useState(() => parsePage(searchParams.get("page")));
  const [showFilters, setShowFilters] = useState(false);

  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);
  const debouncedMinPrice = useDebouncedValue(minPrice.trim(), 350);
  const debouncedMaxPrice = useDebouncedValue(maxPrice.trim(), 350);

  const [categories, setCategories] = useState<Category[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [filtersMetaError, setFiltersMetaError] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [meta, setMeta] = useState<PaginatedResult<Product>["meta"]>({
    currentPage: 1,
    limit: PAGE_SIZE,
    totalItems: 0,
    totalProducts: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const requestKey = `${page}:${sort}:${debouncedSearch}:${categoryId}:${storeId}:${debouncedMinPrice}:${debouncedMaxPrice}:${inStock}:${reloadToken}`;

  const priceRangeError = useMemo(() => {
    if (debouncedMinPrice !== "") {
      const minVal = Number(debouncedMinPrice);
      if (!Number.isFinite(minVal) || minVal < 0) {
        return "Minimum price must be a non-negative number.";
      }
    }
    if (debouncedMaxPrice !== "") {
      const maxVal = Number(debouncedMaxPrice);
      if (!Number.isFinite(maxVal) || maxVal < 0) {
        return "Maximum price must be a non-negative number.";
      }
    }
    if (
      debouncedMinPrice !== "" &&
      debouncedMaxPrice !== "" &&
      Number(debouncedMinPrice) > Number(debouncedMaxPrice)
    ) {
      return "Minimum price cannot be greater than maximum price.";
    }
    return null;
  }, [debouncedMinPrice, debouncedMaxPrice]);

  const loading = !priceRangeError && loadedKey !== requestKey;

  // Fetch active categories and stores for filter dropdowns/chips.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    Promise.all([
      apiRequest<{ items: Category[] }>("/categories", {
        signal: controller.signal,
      }),
      apiRequest<{ items: Store[] }>("/stores?limit=50", {
        signal: controller.signal,
      }),
    ])
      .then(([catData, storeData]) => {
        if (!active) return;
        setCategories(catData.items ?? []);
        setStores(storeData.items ?? []);
        setFiltersMetaError(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        setFiltersMetaError(getErrorMessage(requestError));
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  // Keep URL query string synchronized with active filters & pagination.
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (categoryId) params.set("categoryId", categoryId);
    if (storeId) params.set("storeId", storeId);
    if (debouncedMinPrice) params.set("minPrice", debouncedMinPrice);
    if (debouncedMaxPrice) params.set("maxPrice", debouncedMaxPrice);
    if (inStock) params.set("inStock", inStock);
    if (sort !== "newest") params.set("sort", sort);
    if (page > 1) params.set("page", String(page));

    const nextQuery = params.toString();
    const currentQuery = searchParams.toString();
    if (nextQuery !== currentQuery) {
      router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
        scroll: false,
      });
    }
  }, [
    debouncedSearch,
    categoryId,
    storeId,
    debouncedMinPrice,
    debouncedMaxPrice,
    inStock,
    sort,
    page,
    pathname,
    router,
    searchParams,
  ]);

  // Fetch paginated products from the existing public GET /api/v1/products API.
  useEffect(() => {
    if (priceRangeError) {
      return;
    }

    const controller = new AbortController();
    let active = true;

    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(PAGE_SIZE));
    params.set("sort", sort);
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (categoryId) params.set("categoryId", categoryId);
    if (storeId) params.set("storeId", storeId);
    if (debouncedMinPrice) params.set("minPrice", debouncedMinPrice);
    if (debouncedMaxPrice) params.set("maxPrice", debouncedMaxPrice);
    if (inStock) params.set("inStock", inStock);

    apiRequest<PaginatedResult<Product>>(`/products?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!active) return;
        const items = data.items ?? [];
        const nextMeta = data.meta ?? {
          currentPage: page,
          limit: PAGE_SIZE,
          totalItems: items.length,
          totalProducts: items.length,
          totalPages: items.length > 0 ? 1 : 0,
          hasNextPage: false,
          hasPrevPage: page > 1,
        };

        setProducts(items);
        setMeta(nextMeta);
        setError(null);
      })
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) {
          return;
        }
        if (!active) return;
        const message = getErrorMessage(requestError);
        setError(message);
        toast.error(message);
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
    sort,
    debouncedSearch,
    categoryId,
    storeId,
    debouncedMinPrice,
    debouncedMaxPrice,
    inStock,
    priceRangeError,
    requestKey,
  ]);

  const handleFilterChange = useCallback((updater: () => void) => {
    updater();
    setPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchInput("");
    setCategoryId("");
    setStoreId("");
    setMinPrice("");
    setMaxPrice("");
    setInStock("");
    setSort("newest");
    setPage(1);
  }, []);

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      categoryId ||
      storeId ||
      minPrice.trim() ||
      maxPrice.trim() ||
      inStock ||
      sort !== "newest",
  );

  const activeFilterCount = [
    categoryId,
    storeId,
    minPrice.trim() || maxPrice.trim(),
    inStock,
  ].filter(Boolean).length;

  const totalProducts = meta.totalProducts ?? meta.totalItems ?? 0;
  const totalPages = meta.totalPages ?? 0;
  const currentPage = meta.currentPage ?? page;
  const rangeStart = totalProducts === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(currentPage * PAGE_SIZE, totalProducts);

  const pageNumbers = useMemo(
    () => buildPageNumbers(currentPage, totalPages),
    [currentPage, totalPages],
  );

  return (
    <main className="min-h-[calc(100vh-4rem)] bg-surface">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Header */}
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: EASE }}
          className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
              <ShoppingBag className="size-3.5" aria-hidden="true" />
              Fresh Grocery Catalog
            </span>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Shop Greenora
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Browse fresh groceries from active partner stores across Greenora.
            </p>
          </div>

          {!loading && !error ? (
            <p className="text-sm font-medium text-muted-foreground tabular-nums">
              {totalProducts === 0
                ? "No products found"
                : `Showing ${rangeStart}–${rangeEnd} of ${totalProducts} ${
                    totalProducts === 1 ? "product" : "products"
                  }`}
            </p>
          ) : null}
        </motion.div>

        {/* Search & Filter Bar */}
        <section
          aria-label="Search and filter products"
          className="mb-6 space-y-4 rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-5"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(event) => {
                  setSearchInput(event.target.value);
                  setPage(1);
                }}
                placeholder="Search groceries by product name..."
                aria-label="Search products"
                className={cn(inputClass, "h-11 pr-9 pl-10")}
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => handleFilterChange(() => setSearchInput(""))}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              <div className="w-full sm:w-48">
                <label htmlFor="shop-sort" className="sr-only">
                  Sort products
                </label>
                <select
                  id="shop-sort"
                  value={sort}
                  onChange={(event) =>
                    handleFilterChange(() =>
                      setSort(parseSort(event.target.value)),
                    )
                  }
                  className={cn(inputClass, "h-11")}
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => setShowFilters((prev) => !prev)}
                aria-expanded={showFilters}
                className="h-11 shrink-0 gap-2 rounded-xl px-3.5 text-sm font-medium md:hidden"
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                Filters
                {activeFilterCount > 0 ? (
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                ) : null}
              </Button>
            </div>
          </div>

          {/* Quick Category Pills */}
          {categories.length > 0 ? (
            <div
              role="group"
              aria-label="Filter by category"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                onClick={() => handleFilterChange(() => setCategoryId(""))}
                aria-pressed={categoryId === ""}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  categoryId === ""
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                All Categories
              </button>
              {categories.map((category) => {
                const selected = categoryId === category._id;
                return (
                  <button
                    key={category._id}
                    type="button"
                    onClick={() =>
                      handleFilterChange(() =>
                        setCategoryId(selected ? "" : category._id),
                      )
                    }
                    aria-pressed={selected}
                    className={cn(
                      "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground",
                    )}
                  >
                    {category.name}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Advanced Filters */}
          <div
            className={cn(
              "grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-5",
              showFilters ? "grid" : "hidden md:grid",
            )}
          >
            <div>
              <label
                htmlFor="shop-category"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Category
              </label>
              <select
                id="shop-category"
                value={categoryId}
                onChange={(event) =>
                  handleFilterChange(() => setCategoryId(event.target.value))
                }
                className={inputClass}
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
              <label
                htmlFor="shop-store"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Store
              </label>
              <select
                id="shop-store"
                value={storeId}
                onChange={(event) =>
                  handleFilterChange(() => setStoreId(event.target.value))
                }
                className={inputClass}
              >
                <option value="">All stores</option>
                {stores.map((store) => (
                  <option key={store._id} value={store._id}>
                    {store.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="shop-min-price"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Min price (৳)
              </label>
              <input
                id="shop-min-price"
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                value={minPrice}
                onChange={(event) =>
                  handleFilterChange(() => setMinPrice(event.target.value))
                }
                placeholder="0"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="shop-max-price"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Max price (৳)
              </label>
              <input
                id="shop-max-price"
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                value={maxPrice}
                onChange={(event) =>
                  handleFilterChange(() => setMaxPrice(event.target.value))
                }
                placeholder="Any"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="shop-stock"
                className="mb-1 block text-xs font-medium text-muted-foreground"
              >
                Availability
              </label>
              <select
                id="shop-stock"
                value={inStock}
                onChange={(event) =>
                  handleFilterChange(() =>
                    setInStock(parseStock(event.target.value)),
                  )
                }
                className={inputClass}
              >
                <option value="">All items</option>
                <option value="true">In stock only</option>
                <option value="false">Out of stock</option>
              </select>
            </div>
          </div>

          {priceRangeError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {priceRangeError}
            </p>
          ) : null}

          {filtersMetaError ? (
            <p className="text-xs text-amber-700">
              Some filter options could not be loaded: {filtersMetaError}
            </p>
          ) : null}

          {hasActiveFilters ? (
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
                Reset all filters
              </Button>
            </div>
          ) : null}
        </section>

        {/* Results */}
        {loading ? (
          <div
            className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            aria-busy="true"
            aria-label="Loading products"
          >
            {Array.from({ length: PAGE_SIZE }).map((_, index) => (
              <ProductCardSkeleton key={index} />
            ))}
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center rounded-2xl border border-destructive/25 bg-card px-6 py-16 text-center shadow-xs"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <AlertCircle className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              Unable to load products
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {error}
            </p>
            <Button
              type="button"
              onClick={() => setReloadToken((token) => token + 1)}
              className="mt-5 gap-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Try again
            </Button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 py-16 text-center shadow-xs">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-soft text-primary">
              <ShoppingBag className="size-6" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              {hasActiveFilters
                ? "No matching products found"
                : "No products available yet"}
            </h2>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {hasActiveFilters
                ? "Try adjusting your search, category, store, price range, or availability filters."
                : "Check back soon as partner stores add fresh groceries to Greenora."}
            </p>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleClearFilters}
                className="mt-5 gap-2 rounded-xl"
              >
                <X className="size-4" aria-hidden="true" />
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product, index) => (
                <ProductCard key={product._id} product={product} index={index} />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 ? (
              <nav
                aria-label="Shop pagination"
                className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-xs sm:flex-row sm:px-5"
              >
                <p className="text-xs font-medium text-muted-foreground tabular-nums">
                  Page <strong className="text-foreground">{currentPage}</strong>{" "}
                  of <strong className="text-foreground">{totalPages}</strong>{" "}
                  ({totalProducts}{" "}
                  {totalProducts === 1 ? "product" : "products"})
                </p>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!meta.hasPrevPage && currentPage <= 1}
                    onClick={() => {
                      setPage((prev) => Math.max(1, prev - 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-9 gap-1 rounded-lg px-3 text-xs font-semibold"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                    Previous
                  </Button>

                  {pageNumbers.map((item, index) =>
                    item === "..." ? (
                      <span
                        key={`ellipsis-${index}`}
                        className="px-2 text-xs text-muted-foreground"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setPage(item);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        aria-current={item === currentPage ? "page" : undefined}
                        className={cn(
                          "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          item === currentPage
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-muted",
                        )}
                      >
                        {item}
                      </button>
                    ),
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!meta.hasNextPage && currentPage >= totalPages}
                    onClick={() => {
                      setPage((prev) => Math.min(totalPages, prev + 1));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-9 gap-1 rounded-lg px-3 text-xs font-semibold"
                  >
                    Next
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </nav>
            ) : null}
          </>
        )}
      </div>
    </main>
  );
}
