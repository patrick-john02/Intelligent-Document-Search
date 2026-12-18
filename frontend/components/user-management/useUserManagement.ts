"use client";

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import { ApiError } from "@/lib/api";
import { STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import {
  AccountStatus,
  CreateUserPayload,
  ManagedUser,
  ResetPasswordResponse,
  RevokeSessionsResponse,
  UpdateUserPayload,
  createUser,
  listUsers,
  resetUserPassword,
  revokeUserSessions,
  setUserStatus,
  updateUser,
} from "@/lib/userManagementApi";
import { UserRoleKind, getFullName, getRoleKind } from "./userFormatters";

export type UserDirectoryTab = "all" | "active" | "disabled";
export type RoleFilterValue = "all" | UserRoleKind;

export interface UserDirectoryCounts {
  all: number;
  active: number;
  disabled: number;
}

export interface UserDirectoryKpis {
  total: number;
  active: number;
  disabled: number;
  adminOfficers: number;
}

const USERS_LIST_KEY = queryKeys.userManagement.list();

export function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) return "Admin privileges are required to manage user accounts.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useUserManagement() {
  const { user: currentUser, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  const effectiveRole = getDefaultRole(currentUser);
  const isAuthorized = Boolean(
    currentUser && (effectiveRole === "admin" || effectiveRole === "developer")
  );

  // Local filter & pagination state
  const [tab, setTabState] = useState<UserDirectoryTab>("all");
  const [query, setQueryState] = useState<string>("");
  const [role, setRoleState] = useState<RoleFilterValue>("all");
  const [office, setOfficeState] = useState<string>("all");
  const [page, setPage] = useState<number>(0);
  const [rowsPerPage, setRowsPerPageState] = useState<number>(25);

  const setTab = useCallback((next: UserDirectoryTab) => {
    setTabState(next);
    setPage(0);
  }, []);

  const setQuery = useCallback((next: string) => {
    setQueryState(next);
    setPage(0);
  }, []);

  const setRole = useCallback((next: RoleFilterValue) => {
    setRoleState(next);
    setPage(0);
  }, []);

  const setOffice = useCallback((next: string) => {
    setOfficeState(next);
    setPage(0);
  }, []);

  const setRowsPerPage = useCallback((next: number) => {
    setRowsPerPageState(next);
    setPage(0);
  }, []);

  const clearFilters = useCallback(() => {
    setTabState("all");
    setQueryState("");
    setRoleState("all");
    setOfficeState("all");
    setPage(0);
  }, []);

  // List query
  const usersQuery = useQuery({
    queryKey: USERS_LIST_KEY,
    queryFn: ({ signal }) => listUsers(signal),
    staleTime: STALE_TIMES.managedUsers,
    enabled: isAuthorized,
  });

  const invalidateUsers = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.userManagement.all });
  }, [queryClient]);

  // Mutations (no optimistic updates; invalidate directory on success)
  const createMutation = useMutation<ManagedUser, unknown, CreateUserPayload>({
    mutationFn: (payload) => createUser(payload),
    onSuccess: invalidateUsers,
  });

  const updateMutation = useMutation<
    ManagedUser,
    unknown,
    { id: number; payload: UpdateUserPayload }
  >({
    mutationFn: ({ id, payload }) => updateUser(id, payload),
    onSuccess: invalidateUsers,
  });

  const statusMutation = useMutation<
    ManagedUser,
    unknown,
    { id: number; status: AccountStatus }
  >({
    mutationFn: ({ id, status }) => setUserStatus(id, status),
    onSuccess: invalidateUsers,
  });

  const resetPasswordMutation = useMutation<ResetPasswordResponse, unknown, number>({
    mutationFn: (id) => resetUserPassword(id),
    onSuccess: invalidateUsers,
  });

  const revokeSessionsMutation = useMutation<RevokeSessionsResponse, unknown, number>({
    mutationFn: (id) => revokeUserSessions(id),
    onSuccess: invalidateUsers,
  });

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

  // Derived unfiltered counts & KPIs (stable while searching/filtering)
  const { counts, kpis } = useMemo(() => {
    let active = 0;
    let disabled = 0;
    let adminOfficers = 0;

    for (const u of users) {
      if (u.account_status === "active") {
        active += 1;
      } else {
        disabled += 1;
      }
      if (getRoleKind(u) === "admin") {
        adminOfficers += 1;
      }
    }

    return {
      counts: {
        all: users.length,
        active,
        disabled,
      } satisfies UserDirectoryCounts,
      kpis: {
        total: users.length,
        active,
        disabled,
        adminOfficers,
      } satisfies UserDirectoryKpis,
    };
  }, [users]);

  // Unique sorted office options, excluding empty values
  const officeOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const u of users) {
      const trimmed = u.office?.trim();
      if (trimmed) unique.add(trimmed);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [users]);

  // Filtered directory (AND across tab, role, office, and search query)
  const filteredUsers = useMemo(() => {
    const trimmedQuery = query.trim().toLowerCase();

    return users.filter((u) => {
      if (tab !== "all" && u.account_status !== tab) {
        return false;
      }
      if (role !== "all" && getRoleKind(u) !== role) {
        return false;
      }
      if (office !== "all" && u.office.trim() !== office) {
        return false;
      }
      if (trimmedQuery) {
        const fullName = getFullName(u).toLowerCase();
        const matches =
          fullName.includes(trimmedQuery) ||
          u.username.toLowerCase().includes(trimmedQuery) ||
          u.email.toLowerCase().includes(trimmedQuery) ||
          u.employee_number.toLowerCase().includes(trimmedQuery);
        if (!matches) return false;
      }
      return true;
    });
  }, [users, tab, role, office, query]);

  const maxPage = Math.max(0, Math.ceil(filteredUsers.length / rowsPerPage) - 1);
  const safePage = Math.min(page, maxPage);

  const pagedUsers = useMemo(() => {
    const start = safePage * rowsPerPage;
    return filteredUsers.slice(start, start + rowsPerPage);
  }, [filteredUsers, safePage, rowsPerPage]);

  const hasActiveFilters =
    tab !== "all" || query.trim() !== "" || role !== "all" || office !== "all";

  const isLoading = isAuthLoading || (isAuthorized && usersQuery.isPending);
  const isRefreshing = usersQuery.isFetching && !usersQuery.isPending;
  const error = usersQuery.error
    ? formatApiError(usersQuery.error, "Failed to load user directory.")
    : null;

  const refresh = useCallback(() => {
    void usersQuery.refetch();
  }, [usersQuery]);

  return {
    currentUser,
    effectiveRole,
    isAuthLoading,
    isAuthorized,
    users,
    filteredUsers,
    pagedUsers,
    counts,
    kpis,
    officeOptions,
    isLoading,
    isRefreshing,
    error,
    refresh,
    // Filters & pagination
    tab,
    setTab,
    query,
    setQuery,
    role,
    setRole,
    office,
    setOffice,
    page: safePage,
    setPage,
    rowsPerPage,
    setRowsPerPage,
    hasActiveFilters,
    clearFilters,
    // Mutations
    createUser: createMutation.mutateAsync,
    isCreating: createMutation.isPending,
    updateUser: updateMutation.mutateAsync,
    isUpdating: updateMutation.isPending,
    setUserStatus: statusMutation.mutateAsync,
    isUpdatingStatus: statusMutation.isPending,
    resetUserPassword: resetPasswordMutation.mutateAsync,
    isResettingPassword: resetPasswordMutation.isPending,
    revokeUserSessions: revokeSessionsMutation.mutateAsync,
    isRevokingSessions: revokeSessionsMutation.isPending,
  };
}
