"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  RefreshCw,
  Search,
  Store,
  UserX,
  Users,
} from "lucide-react";
import {
  Badge,
  buttonOutlineClass,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  inputClass,
  PageHeader,
  Pagination,
  Panel,
  selectClass,
  Skeleton,
  StoreStatusBadge,
} from "@/components/manager/manager-ui";
import { Button } from "@/components/ui/button";
import type { AdminManagerItem, PaginatedResult } from "@/lib/admin-types";
import { apiRequest, getErrorMessage } from "@/lib/api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | "true" | "false";

function getInitials(name: string | null, email: string | null): string {
  const source = name?.trim() || email?.trim() || "M";
  return source
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function ManagersSkeleton() {
  return (
    <div className="space-y-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <Skeleton key={index} className="h-16 w-full rounded-xl" />
      ))}
    </div>
  );
}

export default function AdminManagersPage() {
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 300);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [data, setData] = useState<PaginatedResult<AdminManagerItem> | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [pendingTarget, setPendingTarget] = useState<AdminManagerItem | null>(
    null,
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [reloadTick, setReloadTick] = useState(0);

  const loadManagers = useCallback(
    async (
      currentPage: number,
      search: string,
      isActive: StatusFilter,
    ) => {
      setRefreshing(true);
      setError(null);

      const params = new URLSearchParams({
        role: "MANAGER",
        page: String(currentPage),
        limit: "12",
      });
      if (search) params.set("search", search);
      if (isActive !== "ALL") params.set("isActive", isActive);

      try {
        const result = await apiRequest<PaginatedResult<AdminManagerItem>>(
          `/admin/users?${params.toString()}`,
        );
        setData(result);
      } catch (err) {
        setError(getErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({
      role: "MANAGER",
      page: String(page),
      limit: "12",
    });
    if (debouncedSearch) params.set("search", debouncedSearch);
    if (statusFilter !== "ALL") params.set("isActive", statusFilter);

    apiRequest<PaginatedResult<AdminManagerItem>>(
      `/admin/users?${params.toString()}`,
    )
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, statusFilter, reloadTick]);

  const handleConfirmToggleStatus = async () => {
    if (!pendingTarget) return;
    const nextIsActive = !pendingTarget.isActive;
    setUpdatingId(pendingTarget.id);

    try {
      await apiRequest<{ user: AdminManagerItem }>(
        `/admin/users/${pendingTarget.id}/status`,
        {
          method: "PATCH",
          body: { isActive: nextIsActive },
        },
      );

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === pendingTarget.id
              ? { ...item, isActive: nextIsActive }
              : item,
          ),
        };
      });

      toast.success(
        nextIsActive
          ? `${pendingTarget.name ?? "Manager"} account reactivated.`
          : `${pendingTarget.name ?? "Manager"} account deactivated and sessions revoked.`,
      );
      setPendingTarget(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdatingId(null);
    }
  };

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Access Control"
        title="Manage Store Managers"
        description="Review all store manager accounts, their assigned stores, and control account access. Deactivated managers are blocked immediately by the API and signed out."
        actions={
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void loadManagers(page, debouncedSearch, statusFilter)
            }
            disabled={loading || refreshing}
            className={buttonOutlineClass}
          >
            <RefreshCw
              className={cn("size-4", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            Refresh
          </Button>
        }
      />

      <Panel>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                setPage(1);
              }}
              placeholder="Search managers by name or email..."
              aria-label="Search store managers"
              className={cn(inputClass, "pl-10")}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as StatusFilter);
              setPage(1);
            }}
            aria-label="Filter by account status"
            className={selectClass}
          >
            <option value="ALL">All statuses</option>
            <option value="true">Active only</option>
            <option value="false">Deactivated only</option>
          </select>
        </div>

        <div className="mt-5">
          {loading ? (
            <ManagersSkeleton />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                setLoading(true);
                setError(null);
                setReloadTick((t) => t + 1);
              }}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No store managers found"
              description={
                debouncedSearch || statusFilter !== "ALL"
                  ? "No store manager accounts match your current search or filter."
                  : "Registered store managers will appear here once they create an account."
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <th className="pb-3 pr-4">Manager</th>
                      <th className="pb-3 pr-4">Assigned Store</th>
                      <th className="pb-3 pr-4">Account Status</th>
                      <th className="pb-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {items.map((manager) => (
                      <tr
                        key={manager.id}
                        className="transition-colors hover:bg-surface/60"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
                              {getInitials(manager.name, manager.email)}
                              {manager.image ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={manager.image}
                                  alt=""
                                  className="absolute inset-0 size-full object-cover"
                                />
                              ) : null}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-foreground">
                                {manager.name ?? "Unnamed Manager"}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {manager.email ?? "No email"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 pr-4">
                          {manager.store ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                                <Store
                                  className="size-3.5 text-muted-foreground"
                                  aria-hidden="true"
                                />
                                {manager.store.name}
                              </span>
                              <StoreStatusBadge status={manager.store.status} />
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Unassigned
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          {manager.isActive ? (
                            <Badge tone="green">Active</Badge>
                          ) : (
                            <Badge tone="red">Deactivated</Badge>
                          )}
                        </td>
                        <td className="py-3.5 text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={updatingId === manager.id}
                            onClick={() => setPendingTarget(manager)}
                            className={cn(
                              "h-9 gap-1.5 rounded-lg px-3 text-xs font-semibold",
                              manager.isActive
                                ? "border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                : "border-primary/30 text-primary hover:bg-primary-soft hover:text-primary",
                            )}
                          >
                            {manager.isActive ? (
                              <>
                                <UserX className="size-3.5" aria-hidden="true" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <CheckCircle2
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Activate
                              </>
                            )}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3 md:hidden">
                {items.map((manager) => (
                  <div
                    key={manager.id}
                    className="rounded-xl border border-border bg-surface/40 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-bold text-primary">
                          {getInitials(manager.name, manager.email)}
                          {manager.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={manager.image}
                              alt=""
                              className="absolute inset-0 size-full object-cover"
                            />
                          ) : null}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground">
                            {manager.name ?? "Unnamed Manager"}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {manager.email ?? "No email"}
                          </p>
                        </div>
                      </div>
                      {manager.isActive ? (
                        <Badge tone="green">Active</Badge>
                      ) : (
                        <Badge tone="red">Deactivated</Badge>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3">
                      <div className="text-xs">
                        {manager.store ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                            <Store
                              className="size-3.5 text-muted-foreground"
                              aria-hidden="true"
                            />
                            {manager.store.name}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">
                            Unassigned
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updatingId === manager.id}
                        onClick={() => setPendingTarget(manager)}
                        className={cn(
                          "h-8 gap-1.5 rounded-lg px-3 text-xs font-semibold",
                          manager.isActive
                            ? "border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            : "border-primary/30 text-primary hover:bg-primary-soft hover:text-primary",
                        )}
                      >
                        {manager.isActive ? "Deactivate" : "Activate"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {data?.meta ? (
                <Pagination
                  meta={data.meta}
                  onPageChange={setPage}
                  disabled={loading || refreshing}
                />
              ) : null}
            </>
          )}
        </div>
      </Panel>

      <ConfirmDialog
        open={Boolean(pendingTarget)}
        title={
          pendingTarget?.isActive
            ? "Deactivate store manager?"
            : "Activate store manager?"
        }
        description={
          pendingTarget?.isActive
            ? `${pendingTarget.name ?? pendingTarget.email ?? "This manager"} will be signed out immediately and blocked from accessing the Manager Dashboard and APIs until reactivated.`
            : `${pendingTarget?.name ?? pendingTarget?.email ?? "This manager"} will regain access to their account and assigned store dashboard.`
        }
        confirmLabel={pendingTarget?.isActive ? "Deactivate" : "Activate"}
        destructive={Boolean(pendingTarget?.isActive)}
        loading={Boolean(updatingId)}
        onConfirm={() => void handleConfirmToggleStatus()}
        onCancel={() => {
          if (!updatingId) setPendingTarget(null);
        }}
      />
    </div>
  );
}
