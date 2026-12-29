"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs, { Dayjs } from "dayjs";

import {
  ArchiveDocument,
  DocumentSortOption,
  DocumentClearanceFilterOption,
  Notice,
  NoticeSeverity,
} from "./types";
import { parseSizeInBytes } from "./documentsUtils";
import {
  deleteDocument,
  getAllDocuments,
  getDeletedDocuments,
  listCategories,
  restoreDocument,
} from "@/lib/documentsApi";
import { ApiError } from "@/lib/api";
import { CACHE_POLICY, queryKeys, STALE_TIMES } from "@/lib/queryKeys";
import { apiDocumentToArchive } from "./documentMapper";

export interface DocumentActionResult {
  ok: boolean;
  error?: string;
}

export interface DocumentBreadcrumbItem {
  id: string;
  label: string;
  type: "root" | "category" | "cabinet";
}

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : "Unexpected error";

function mapMutationError(err: unknown, action: "delete" | "restore"): string {
  if (err instanceof ApiError) {
    if (err.status === 403) {
      return action === "delete"
        ? "You do not have permission to move this record to the Retention Vault. Only the uploader or an authorized records administrator can perform this action."
        : "You do not have permission to restore this record.";
    }
    if (err.status === 404) {
      return action === "delete"
        ? "This record was already deleted or no longer exists."
        : "This record is no longer in the Retention Vault.";
    }
  }
  return errorMessage(err);
}

export function useDocumentsManager() {
  const queryClient = useQueryClient();

  const [optimisticDocs, setOptimisticDocs] = useState<ArchiveDocument[]>([]);
  const [mutatingDocIds, setMutatingDocIds] = useState<Set<string | number>>(() => new Set());
  const [selectedDocId, setSelectedDocId] = useState<string | number | null>(null);
  const [selectedDocOverride, setSelectedDocOverride] = useState<ArchiveDocument | null>(null);

  // View & Filter State
  const [viewMode, setViewMode] = useState<"grid" | "list" | "cabinet">("grid");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedCabinet, setSelectedCabinet] = useState("All");
  const [selectedFileType, setSelectedFileType] = useState<string>("All");
  const [selectedClearance, setSelectedClearance] = useState<DocumentClearanceFilterOption>("All");
  const [sortBy, setSortBy] = useState<DocumentSortOption>("date-desc");
  const [fromDate, setFromDate] = useState<Dayjs | null>(null);
  const [toDate, setToDate] = useState<Dayjs | null>(null);
  const [isDeletedMode, setIsDeletedMode] = useState<boolean>(false);

  // Snackbar feedback
  const [notice, setNotice] = useState<Notice | null>(null);
  const notify = useCallback(
    (message: string, severity: NoticeSeverity = "success") => setNotice({ message, severity }),
    []
  );
  const dismissNotice = useCallback(() => setNotice(null), []);

  const setDocMutating = useCallback((id: string | number, active: boolean) => {
    setMutatingDocIds((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  // ---------- Server Queries (TanStack Query, cleared automatically on logout/user switch) ----------

  const activeQuery = useQuery({
    queryKey: queryKeys.documents.list(),
    queryFn: getAllDocuments,
    select: (items) => items.map(apiDocumentToArchive),
    staleTime: STALE_TIMES.documentsSettled,
    refetchInterval: (query) => {
      const data = query.state.data;
      const hasProcessing = Array.isArray(data)
        ? data.some((doc) => {
            const current = doc.versions.find((v) => v.is_current) ?? doc.versions[0];
            const status = (current?.status || "").toLowerCase();
            return Boolean(status && status !== "indexed" && !status.startsWith("failed"));
          })
        : false;
      return hasProcessing ? CACHE_POLICY.documentsPollMs : false;
    },
    refetchIntervalInBackground: false,
  });

  const deletedQuery = useQuery({
    queryKey: queryKeys.documents.deleted(),
    queryFn: getDeletedDocuments,
    select: (items) => items.map(apiDocumentToArchive),
    staleTime: STALE_TIMES.documentsSettled,
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: listCategories,
    staleTime: STALE_TIMES.categories,
  });

  // Drop optimistic entries once the server list contains their document ID
  const serverActiveDocs = useMemo(() => activeQuery.data ?? [], [activeQuery.data]);
  const serverDeletedDocs = useMemo(() => deletedQuery.data ?? [], [deletedQuery.data]);

  const activeDocuments = useMemo(() => {
    const serverIds = new Set(serverActiveDocs.map((d) => String(d.id)));
    const pendingOptimistic = optimisticDocs.filter((d) => !serverIds.has(String(d.id)));
    return [...pendingOptimistic, ...serverActiveDocs];
  }, [optimisticDocs, serverActiveDocs]);

  const documents = useMemo(
    () => [...activeDocuments, ...serverDeletedDocs],
    [activeDocuments, serverDeletedDocs]
  );

  const isLoadingDocuments = isDeletedMode ? deletedQuery.isPending : activeQuery.isPending;
  const documentsError = activeQuery.error ? errorMessage(activeQuery.error) : null;
  const vaultError = deletedQuery.error ? errorMessage(deletedQuery.error) : null;
  const activeViewError = isDeletedMode ? vaultError : documentsError;

  const refreshDocuments = useCallback(async () => {
    await Promise.all([activeQuery.refetch(), deletedQuery.refetch()]);
  }, [activeQuery, deletedQuery]);

  // Selected document derives cleanly from fresh server data, preserving richer detail versions
  const selectedDoc = useMemo(() => {
    if (selectedDocId === null) return null;
    const fresh = documents.find((d) => String(d.id) === String(selectedDocId));
    const override =
      selectedDocOverride && String(selectedDocOverride.id) === String(selectedDocId)
        ? selectedDocOverride
        : null;
    if (fresh && override) {
      return {
        ...fresh,
        versions: fresh.versions && fresh.versions.length > 0 ? fresh.versions : override.versions,
      };
    }
    return fresh ?? override;
  }, [documents, selectedDocId, selectedDocOverride]);

  const setSelectedDoc = useCallback((doc: ArchiveDocument | null) => {
    setSelectedDocId(doc ? doc.id : null);
    setSelectedDocOverride(doc);
  }, []);

  // ---------- URL Sync for Category / Cabinet Navigation ----------

  const syncLocationToUrl = useCallback(
    (category: string, cabinet: string, pushToHistory = true) => {
      if (typeof window === "undefined") return;
      const params = new URLSearchParams(window.location.search);
      params.delete("folder"); // remove legacy mock folder param if present
      if (category !== "All") params.set("category", category);
      else params.delete("category");

      if (cabinet !== "All") params.set("cabinet", cabinet);
      else params.delete("cabinet");

      const qs = params.toString() ? `?${params.toString()}` : "";
      const newUrl = `${window.location.pathname}${qs}`;
      if (pushToHistory) {
        window.history.pushState({ category, cabinet }, "", newUrl);
      } else {
        window.history.replaceState({ category, cabinet }, "", newUrl);
      }
    },
    []
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const readFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      setSelectedCategory(params.get("category") || "All");
      setSelectedCabinet(params.get("cabinet") || "All");
      const vaultParam = params.get("vault");
      if (vaultParam === "1" || vaultParam === "true") {
        setIsDeletedMode(true);
      } else if (vaultParam === "0" || vaultParam === "false") {
        setIsDeletedMode(false);
      }
    };

    readFromUrl();
    window.addEventListener("popstate", readFromUrl);
    return () => window.removeEventListener("popstate", readFromUrl);
  }, []);

  const navigateToScope = useCallback(
    (nextCategory: string, nextCabinet: string) => {
      setSelectedCategory(nextCategory);
      setSelectedCabinet(nextCabinet);
      syncLocationToUrl(nextCategory, nextCabinet, true);
    },
    [syncLocationToUrl]
  );

  const handleSelectCategory = useCallback(
    (category: string) => {
      navigateToScope(category, "All");
    },
    [navigateToScope]
  );

  const handleSelectCabinet = useCallback(
    (cabinet: string) => {
      navigateToScope("All", cabinet);
    },
    [navigateToScope]
  );

  const navigateToRoot = useCallback(() => {
    navigateToScope("All", "All");
    setSelectedFileType("All");
  }, [navigateToScope]);

  // ---------- Derived Archive Collections ----------

  const visibleDocuments = useMemo(
    () => (isDeletedMode ? serverDeletedDocs : activeDocuments),
    [isDeletedMode, serverDeletedDocs, activeDocuments]
  );

  const totalDeletedCount = serverDeletedDocs.length;

  const categories = useMemo(
    () => (categoriesQuery.data ?? []).map((c) => c.name),
    [categoriesQuery.data]
  );

  const availableCabinets = useMemo(() => {
    const names = new Set<string>();
    activeDocuments.forEach((doc) => {
      const cab = doc.cabinet.trim();
      if (cab) names.add(cab);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [activeDocuments]);

  const clearanceCounts = useMemo<Record<DocumentClearanceFilterOption, number>>(() => {
    const countOf = (clearance: DocumentClearanceFilterOption) =>
      visibleDocuments.filter((d) => d.clearance === clearance).length;
    return {
      All: visibleDocuments.length,
      Public: countOf("Public"),
      Internal: countOf("Internal"),
      Confidential: countOf("Confidential"),
      Secret: countOf("Secret"),
      "Top Secret": countOf("Top Secret"),
    };
  }, [visibleDocuments]);

  const breadcrumbTrail = useMemo<DocumentBreadcrumbItem[]>(() => {
    const trail: DocumentBreadcrumbItem[] = [
      { id: "root", label: isDeletedMode ? "Retention Vault" : "All Documents", type: "root" },
    ];
    if (selectedCategory !== "All") {
      trail.push({ id: `cat:${selectedCategory}`, label: selectedCategory, type: "category" });
    } else if (selectedCabinet !== "All") {
      trail.push({ id: `cab:${selectedCabinet}`, label: selectedCabinet, type: "cabinet" });
    }
    return trail;
  }, [isDeletedMode, selectedCategory, selectedCabinet]);

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = visibleDocuments.filter((doc) => {
      const matchesSearch =
        !query ||
        doc.title.toLowerCase().includes(query) ||
        doc.orderNo.toLowerCase().includes(query) ||
        doc.shelfLocation.toLowerCase().includes(query) ||
        (doc.fileName || "").toLowerCase().includes(query) ||
        doc.category.toLowerCase().includes(query) ||
        doc.summary.toLowerCase().includes(query);

      const matchesCategory = selectedCategory === "All" || doc.category === selectedCategory;
      const matchesCabinet =
        selectedCabinet === "All" ||
        (selectedCabinet === "__UNASSIGNED__"
          ? !doc.cabinet.trim()
          : doc.cabinet.trim() === selectedCabinet);
      const matchesFileType = selectedFileType === "All" || doc.fileType === selectedFileType;
      const matchesClearance =
        selectedClearance === "All" || doc.clearance === selectedClearance;

      const docDate = dayjs(doc.ingestedDate);
      const matchesFromDate =
        !fromDate || (docDate.isValid() && !docDate.isBefore(fromDate.startOf("day")));
      const matchesToDate =
        !toDate || (docDate.isValid() && !docDate.isAfter(toDate.endOf("day")));

      return (
        matchesSearch &&
        matchesCategory &&
        matchesCabinet &&
        matchesFileType &&
        matchesClearance &&
        matchesFromDate &&
        matchesToDate
      );
    });

    return [...matches].sort((a, b) => {
      switch (sortBy) {
        case "date-desc":
          return new Date(b.ingestedDate).getTime() - new Date(a.ingestedDate).getTime();
        case "date-asc":
          return new Date(a.ingestedDate).getTime() - new Date(b.ingestedDate).getTime();
        case "title-asc":
          return a.title.localeCompare(b.title);
        case "title-desc":
          return b.title.localeCompare(a.title);
        case "order-asc":
          return a.orderNo.localeCompare(b.orderNo);
        case "size-desc":
          return parseSizeInBytes(b.fileSize) - parseSizeInBytes(a.fileSize);
        case "type":
          return (a.fileExtension || a.fileType).localeCompare(b.fileExtension || b.fileType);
        default:
          return new Date(b.ingestedDate).getTime() - new Date(a.ingestedDate).getTime();
      }
    });
  }, [
    visibleDocuments,
    searchQuery,
    selectedCategory,
    selectedCabinet,
    selectedFileType,
    selectedClearance,
    fromDate,
    toDate,
    sortBy,
  ]);

  const isFilterActive = useMemo(
    () =>
      Boolean(
        searchQuery.trim().length > 0 ||
          selectedCategory !== "All" ||
          selectedCabinet !== "All" ||
          selectedFileType !== "All" ||
          selectedClearance !== "All" ||
          fromDate ||
          toDate
      ),
    [
      searchQuery,
      selectedCategory,
      selectedCabinet,
      selectedFileType,
      selectedClearance,
      fromDate,
      toDate,
    ]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== "All") count += 1;
    if (selectedCabinet !== "All") count += 1;
    if (selectedFileType !== "All") count += 1;
    if (selectedClearance !== "All") count += 1;
    if (fromDate || toDate) count += 1;
    return count;
  }, [selectedCategory, selectedCabinet, selectedFileType, selectedClearance, fromDate, toDate]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategory("All");
    setSelectedCabinet("All");
    setSelectedFileType("All");
    setSelectedClearance("All");
    setFromDate(null);
    setToDate(null);
    syncLocationToUrl("All", "All", false);
  }, [syncLocationToUrl]);

  // ---------- Server-Persisted Document Actions ----------

  const handleDeleteDocument = useCallback(
    async (
      doc: ArchiveDocument,
      options?: { suppressErrorToast?: boolean }
    ): Promise<DocumentActionResult> => {
      if (typeof doc.id !== "number") {
        const msg = "This record is still being archived. Try again once it finishes.";
        if (!options?.suppressErrorToast) notify(msg, "info");
        return { ok: false, error: msg };
      }
      if (mutatingDocIds.has(doc.id)) return { ok: false };

      setDocMutating(doc.id, true);
      try {
        await deleteDocument(doc.id);
        setOptimisticDocs((prev) => prev.filter((d) => d.id !== doc.id));
        setSelectedDocId((prev) => (prev === doc.id ? null : prev));
        setSelectedDocOverride((prev) => (prev?.id === doc.id ? null : prev));
        notify(`Moved "${doc.title}" to the Retention Vault`);
        await queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
        return { ok: true };
      } catch (err) {
        const msg = mapMutationError(err, "delete");
        if (err instanceof ApiError && err.status === 404) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
        }
        if (!options?.suppressErrorToast) {
          notify(`Could not move "${doc.title}": ${msg}`, "error");
        }
        return { ok: false, error: msg };
      } finally {
        setDocMutating(doc.id, false);
      }
    },
    [mutatingDocIds, notify, queryClient, setDocMutating]
  );

  const handleRestoreDocument = useCallback(
    async (doc: ArchiveDocument): Promise<DocumentActionResult> => {
      if (typeof doc.id !== "number") return { ok: false };
      if (mutatingDocIds.has(doc.id)) return { ok: false };

      setDocMutating(doc.id, true);
      try {
        await restoreDocument(doc.id, doc.title);
        setSelectedDocId((prev) => (prev === doc.id ? null : prev));
        setSelectedDocOverride((prev) => (prev?.id === doc.id ? null : prev));
        notify(`Restored "${doc.title}" to the active archive`);
        await queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
        return { ok: true };
      } catch (err) {
        const msg = mapMutationError(err, "restore");
        if (err instanceof ApiError && err.status === 404) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
        }
        notify(`Could not restore "${doc.title}": ${msg}`, "error");
        return { ok: false, error: msg };
      } finally {
        setDocMutating(doc.id, false);
      }
    },
    [mutatingDocIds, notify, queryClient, setDocMutating]
  );

  const handleArchivingComplete = useCallback(
    (newDocs: ArchiveDocument[]) => {
      setOptimisticDocs((prev) => {
        const incomingIds = new Set(newDocs.map((d) => String(d.id)));
        return [...newDocs, ...prev.filter((d) => !incomingIds.has(String(d.id)))];
      });
      if (newDocs.length > 0) {
        setSelectedDoc(newDocs[0]);
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
    },
    [queryClient, setSelectedDoc]
  );

  return {
    documents,
    isLoadingDocuments,
    documentsError,
    vaultError,
    activeViewError,
    mutatingDocIds,
    refreshDocuments,
    visibleDocuments,
    categories,
    availableCabinets,
    breadcrumbTrail,
    selectedDoc,
    setSelectedDoc,
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory: handleSelectCategory,
    selectedCabinet,
    setSelectedCabinet: handleSelectCabinet,
    selectedFileType,
    setSelectedFileType,
    selectedClearance,
    setSelectedClearance,
    sortBy,
    setSortBy,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    isDeletedMode,
    setIsDeletedMode,
    totalDeletedCount,
    clearanceCounts,
    filteredDocuments,
    isFilterActive,
    activeFilterCount,
    notice,
    notify,
    dismissNotice,
    navigateToRoot,
    handleRestoreDocument,
    handleDeleteDocument,
    handleResetFilters,
    handleArchivingComplete,
  };
}
