"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  type OfficeActivity,
  getAdminOfficeActivity,
} from "@/lib/adminDashboardApi";
import { listDocumentTypes } from "@/lib/archiveReviewApi";
import {
  type DocumentCategory,
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from "@/lib/documentsApi";
import { STALE_TIMES, queryKeys } from "@/lib/queryKeys";

const ADMIN_ROLE_IDS = new Set([1, 3]);

export interface SettingsSectionState<T> {
  data: T;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
}

export interface CategoryMutationResult {
  ok: boolean;
  error?: string;
}

export interface UseOfficeSettingsOptions {
  officeActivityEnabled?: boolean;
}

function formatSettingsError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) return err.message || "Administrator privileges are required for this action.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function formatCategoryMutationError(
  err: unknown,
  action: "create" | "update" | "delete"
): string {
  if (err instanceof ApiError) {
    if (err.status === 403) {
      return "You do not have permission to manage document categories (requires categories:write).";
    }
    if (err.status === 400 || err.status === 409) {
      if (action === "delete") {
        return "This category is currently assigned to one or more archived documents and cannot be deleted.";
      }
      return err.message || "A category with this name already exists.";
    }
    if (err.status === 404) {
      return "This category no longer exists. Refreshing the category list.";
    }
    return err.message || `Failed to ${action} category.`;
  }
  if (err instanceof Error && err.message) return err.message;
  return `Failed to ${action} category.`;
}

export function useOfficeSettings(options?: UseOfficeSettingsOptions) {
  const officeActivityEnabled = options?.officeActivityEnabled ?? false;
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  const isAdmin = Boolean(
    user &&
      (user.is_superuser ||
        (user.system_role_id !== undefined && ADMIN_ROLE_IDS.has(user.system_role_id)))
  );

  const [categorySearch, setCategorySearch] = useState("");
  const [isMutatingCategory, setIsMutatingCategory] = useState(false);

  // 1. Document Categories (live CRUD)
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: listCategories,
    staleTime: STALE_TIMES.categories,
    enabled: isAdmin,
  });

  // 2. Authoritative Document Types (DOC_TYPES)
  const documentTypesQuery = useQuery({
    queryKey: queryKeys.archiveReview.documentTypes(),
    queryFn: listDocumentTypes,
    staleTime: STALE_TIMES.categories,
    enabled: isAdmin,
  });

  // 3. Active Offices Activity (lazy-loaded on Office & Ingestion tab)
  const officeActivityQuery = useQuery({
    queryKey: queryKeys.adminDashboard.officeActivity(),
    queryFn: ({ signal }) => getAdminOfficeActivity(signal),
    staleTime: STALE_TIMES.adminOfficeActivity,
    enabled: isAdmin && officeActivityEnabled,
  });

  const rawCategories = useMemo(
    () => (Array.isArray(categoriesQuery.data) ? categoriesQuery.data : []),
    [categoriesQuery.data]
  );

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return rawCategories;
    return rawCategories.filter((cat) => cat.name.toLowerCase().includes(q));
  }, [rawCategories, categorySearch]);

  const rawDocumentTypes = useMemo(
    () => (Array.isArray(documentTypesQuery.data) ? documentTypesQuery.data : []),
    [documentTypesQuery.data]
  );

  const rawOfficeActivity = useMemo(
    () => (Array.isArray(officeActivityQuery.data) ? officeActivityQuery.data : []),
    [officeActivityQuery.data]
  );

  const handleCreateCategory = useCallback(
    async (rawName: string): Promise<CategoryMutationResult> => {
      const name = rawName.trim();
      if (!name) return { ok: false, error: "Category name is required." };
      if (name.length > 255) {
        return { ok: false, error: "Category name must be 255 characters or fewer." };
      }
      if (rawCategories.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
        return { ok: false, error: `Category "${name}" already exists.` };
      }

      setIsMutatingCategory(true);
      try {
        await createCategory(name);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.adminDashboard.categoryDistribution(),
          }),
        ]);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: formatCategoryMutationError(err, "create") };
      } finally {
        setIsMutatingCategory(false);
      }
    },
    [queryClient, rawCategories]
  );

  const handleRenameCategory = useCallback(
    async (category: DocumentCategory, rawName: string): Promise<CategoryMutationResult> => {
      const name = rawName.trim();
      if (!name) return { ok: false, error: "Category name is required." };
      if (name.length > 255) {
        return { ok: false, error: "Category name must be 255 characters or fewer." };
      }
      if (name === category.name) {
        return { ok: true };
      }
      if (
        rawCategories.some(
          (c) => c.id !== category.id && c.name.trim().toLowerCase() === name.toLowerCase()
        )
      ) {
        return { ok: false, error: `Another category named "${name}" already exists.` };
      }

      setIsMutatingCategory(true);
      try {
        await updateCategory(category.id, name);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
          queryClient.invalidateQueries({ queryKey: queryKeys.documents.all }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.adminDashboard.categoryDistribution(),
          }),
        ]);
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
        }
        return { ok: false, error: formatCategoryMutationError(err, "update") };
      } finally {
        setIsMutatingCategory(false);
      }
    },
    [queryClient, rawCategories]
  );

  const handleDeleteCategory = useCallback(
    async (category: DocumentCategory): Promise<CategoryMutationResult> => {
      setIsMutatingCategory(true);
      try {
        await deleteCategory(category.id);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.categories.all }),
          queryClient.invalidateQueries({
            queryKey: queryKeys.adminDashboard.categoryDistribution(),
          }),
        ]);
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
        }
        return { ok: false, error: formatCategoryMutationError(err, "delete") };
      } finally {
        setIsMutatingCategory(false);
      }
    },
    [queryClient]
  );

  const isAnyFetching =
    categoriesQuery.isFetching ||
    documentTypesQuery.isFetching ||
    officeActivityQuery.isFetching;

  const refreshAll = useCallback(async () => {
    const tasks: Promise<unknown>[] = [
      categoriesQuery.refetch(),
      documentTypesQuery.refetch(),
    ];
    if (officeActivityEnabled || officeActivityQuery.data !== undefined) {
      tasks.push(officeActivityQuery.refetch());
    }
    await Promise.allSettled(tasks);
  }, [categoriesQuery, documentTypesQuery, officeActivityEnabled, officeActivityQuery]);

  const categories: SettingsSectionState<DocumentCategory[]> = {
    data: filteredCategories,
    isLoading: isAuthLoading || (isAdmin && categoriesQuery.isPending),
    isFetching: categoriesQuery.isFetching,
    error: categoriesQuery.error
      ? formatSettingsError(categoriesQuery.error, "Failed to load document categories.")
      : null,
  };

  const documentTypes: SettingsSectionState<string[]> = {
    data: rawDocumentTypes,
    isLoading: isAuthLoading || (isAdmin && documentTypesQuery.isPending),
    isFetching: documentTypesQuery.isFetching,
    error: documentTypesQuery.error
      ? formatSettingsError(documentTypesQuery.error, "Failed to load classification labels.")
      : null,
  };

  const officeActivity: SettingsSectionState<OfficeActivity[]> = {
    data: rawOfficeActivity,
    isLoading:
      isAuthLoading || (isAdmin && officeActivityEnabled && officeActivityQuery.isPending),
    isFetching: officeActivityQuery.isFetching,
    error: officeActivityQuery.error
      ? formatSettingsError(officeActivityQuery.error, "Failed to load active office directory.")
      : null,
  };

  return {
    user,
    isAuthLoading,
    isAdmin,
    isAnyFetching,
    // Categories & Taxonomy
    categories,
    totalCategoriesCount: rawCategories.length,
    categorySearch,
    setCategorySearch,
    isMutatingCategory,
    createCategory: handleCreateCategory,
    renameCategory: handleRenameCategory,
    deleteCategory: handleDeleteCategory,
    refreshCategories: () => void categoriesQuery.refetch(),
    documentTypes,
    refreshDocumentTypes: () => void documentTypesQuery.refetch(),
    // Offices
    officeActivity,
    refreshOfficeActivity: () => void officeActivityQuery.refetch(),
    // Global refresh
    refreshAll,
  };
}
