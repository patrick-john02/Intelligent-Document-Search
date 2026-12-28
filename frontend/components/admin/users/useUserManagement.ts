"use client";

import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { queryKeys, STALE_TIMES } from "@/lib/queryKeys";
import {
  AccountStatusValue,
  ApiManagedUser,
  createManagedUser,
  CreateUserPayload,
  listManagedUsers,
} from "@/lib/userManagementApi";

export type UserStatusFilter = "All" | AccountStatusValue;

export interface UserMetrics {
  total: number;
  active: number;
  disabled: number;
  privileged: number;
}

const DEFAULT_SEEDED_ROLES = ["Staff", "Admin"];

function formatApiError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403 || err.status === 401) {
      return "Super Admin privileges are required to access User Management.";
    }
    if (Array.isArray(err.data?.detail)) {
      const parts = err.data.detail
        .map((item: { msg?: string; loc?: unknown[] }) => {
          const field = Array.isArray(item.loc) ? item.loc[item.loc.length - 1] : null;
          return field && item.msg ? `${String(field)}: ${item.msg}` : item.msg;
        })
        .filter(Boolean);
      if (parts.length > 0) return parts.join("; ");
    }
    return err.message;
  }
  return err instanceof Error ? err.message : "Could not reach the server.";
}

export function getFullName(u: Pick<ApiManagedUser, "first_name" | "middle_name" | "last_name" | "username">): string {
  const parts = [u.first_name, u.middle_name, u.last_name].map((p) => (p || "").trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : u.username;
}

export function getUserInitials(u: Pick<ApiManagedUser, "first_name" | "last_name" | "username">): string {
  const first = u.first_name?.trim()?.[0] || "";
  const last = u.last_name?.trim()?.[0] || "";
  return (first + last).toUpperCase() || u.username.slice(0, 2).toUpperCase();
}

export function useUserManagement() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  // Backend currently restricts /api/user_management/* to is_superuser accounts.
  // Gating the query prevents non-superuser admins from hitting the backend 401 logout loop.
  const isAuthorized = Boolean(user?.is_superuser);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRole, setSelectedRole] = useState<string>("All");
  const [selectedStatus, setSelectedStatus] = useState<UserStatusFilter>("All");
  const [selectedOffice, setSelectedOffice] = useState<string>("All");

  const usersQuery = useQuery({
    queryKey: queryKeys.userManagement.lists(),
    queryFn: ({ signal }) => listManagedUsers(signal),
    enabled: !isAuthLoading && isAuthorized,
    staleTime: STALE_TIMES.userManagement,
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserPayload) => createManagedUser(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.userManagement.all });
    },
  });

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

  const metrics = useMemo<UserMetrics>(() => {
    let active = 0;
    let disabled = 0;
    let privileged = 0;

    users.forEach((u) => {
      if (u.account_status === "active" && u.is_active) active += 1;
      else disabled += 1;
      if (u.is_superuser || u.system_role.toLowerCase() === "admin") {
        privileged += 1;
      }
    });

    return { total: users.length, active, disabled, privileged };
  }, [users]);

  const availableRoles = useMemo(() => {
    const set = new Set<string>(DEFAULT_SEEDED_ROLES);
    users.forEach((u) => {
      const role = u.system_role.trim();
      if (role) set.add(role);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [users]);

  const availableOffices = useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      const office = u.office.trim();
      if (office) set.add(office);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const matchesSearch =
        !q ||
        getFullName(u).toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        String(u.employee_number).toLowerCase().includes(q) ||
        u.office.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q) ||
        u.position.toLowerCase().includes(q);

      const matchesRole =
        selectedRole === "All" ||
        (selectedRole === "__SUPERUSER__"
          ? u.is_superuser
          : u.system_role.toLowerCase() === selectedRole.toLowerCase());

      const matchesStatus =
        selectedStatus === "All" || u.account_status === selectedStatus;

      const matchesOffice =
        selectedOffice === "All" || u.office.trim() === selectedOffice;

      return matchesSearch && matchesRole && matchesStatus && matchesOffice;
    });
  }, [users, searchQuery, selectedRole, selectedStatus, selectedOffice]);

  const isFilterActive = Boolean(
    searchQuery.trim() ||
      selectedRole !== "All" ||
      selectedStatus !== "All" ||
      selectedOffice !== "All"
  );

  const activeFilterCount =
    (selectedRole !== "All" ? 1 : 0) +
    (selectedStatus !== "All" ? 1 : 0) +
    (selectedOffice !== "All" ? 1 : 0);

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedRole("All");
    setSelectedStatus("All");
    setSelectedOffice("All");
  }, []);

  const refreshUsers = useCallback(async () => {
    await usersQuery.refetch();
  }, [usersQuery]);

  return {
    isAuthLoading,
    isAuthorized,
    users,
    filteredUsers,
    metrics,
    availableRoles,
    availableOffices,
    isLoading: usersQuery.isPending,
    isFetching: usersQuery.isFetching,
    error: usersQuery.error ? formatApiError(usersQuery.error) : null,
    searchQuery,
    setSearchQuery,
    selectedRole,
    setSelectedRole,
    selectedStatus,
    setSelectedStatus,
    selectedOffice,
    setSelectedOffice,
    isFilterActive,
    activeFilterCount,
    resetFilters,
    refreshUsers,
    createUser: createMutation.mutateAsync,
    isCreatingUser: createMutation.isPending,
    formatError: formatApiError,
  };
}
