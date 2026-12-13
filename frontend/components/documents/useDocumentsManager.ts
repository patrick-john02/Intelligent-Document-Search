"use client";

import { useState, useCallback, useEffect, useMemo } from "react";
import dayjs, { Dayjs } from "dayjs";
import { alpha } from "@mui/material/styles";

import {
  ArchiveDocument,
  ArchiveFolder,
  DocumentSortOption,
  DocumentClearanceFilterOption,
  Notice,
  NoticeSeverity,
} from "./types";
import { INITIAL_FOLDERS } from "./mockData";
import { parseSizeInBytes } from "./documentsUtils";
import {
  ApiDocument,
  deleteDocument,
  getAllDocuments,
  getDeletedDocuments,
  restoreDocument,
} from "@/lib/documentsApi";
import { ApiError } from "@/lib/api";
import { apiDocumentToArchive } from "./documentMapper";

const STATUS_POLL_MS = 10000;

export interface DocumentActionResult {
  ok: boolean;
  error?: string;
}

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Unexpected error");

function mapMutationError(err: unknown, action: "delete" | "restore"): string {
  if (err instanceof ApiError) {
    if (err.status === 403) {
      return action === "delete"
        ? "You do not have permission to move this record to the Retention Vault. Only the uploader or an administrator can perform this action."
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

// Folders have no backend yet, so a document's folderId only lives in this session.
// Carry it over when server data replaces the local copy.
const keepFolder = (doc: ArchiveDocument, old?: ArchiveDocument): ArchiveDocument =>
  old ? { ...doc, folderId: old.folderId } : doc;

export function useDocumentsManager() {
  const [documents, setDocuments] = useState<ArchiveDocument[]>([]);
  const [isLoadingDocuments, setIsLoadingDocuments] = useState(true);
  const [documentsError, setDocumentsError] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [mutatingDocIds, setMutatingDocIds] = useState<Set<string | number>>(() => new Set());
  const [folders, setFolders] = useState<ArchiveFolder[]>(INITIAL_FOLDERS);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<ArchiveDocument | null>(null);

  const setDocMutating = useCallback((id: string | number, active: boolean) => {
    setMutatingDocIds((prev) => {
      const next = new Set(prev);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  // Snackbar feedback
  const [notice, setNotice] = useState<Notice | null>(null);
  const notify = useCallback(
    (message: string, severity: NoticeSeverity = "success") => setNotice({ message, severity }),
    []
  );
  const dismissNotice = useCallback(() => setNotice(null), []);

  // Load active documents and Retention Vault independently so a vault failure never blocks active records.
  const refreshDocuments = useCallback(
    () =>
      Promise.all([
        getAllDocuments(),
        getDeletedDocuments()
          .then((items) => {
            setVaultError(null);
            return items;
          })
          .catch((err): ApiDocument[] => {
            setVaultError(errorMessage(err));
            return [];
          }),
      ])
        .then(([active, deleted]) => {
          const fresh = [...active, ...deleted].map(apiDocumentToArchive);

          setDocuments((prev) => {
            const local = new Map(prev.map((d) => [d.id, d]));
            return fresh.map((d) => keepFolder(d, local.get(d.id)));
          });
          setSelectedDoc((prev) => {
            if (!prev) return null;
            const match = fresh.find((d) => d.id === prev.id);
            return match ? keepFolder(match, prev) : null;
          });
          setDocumentsError(null);
        })
        .catch((err) => setDocumentsError(errorMessage(err)))
        .finally(() => setIsLoadingDocuments(false)),
    []
  );

  useEffect(() => {
    void refreshDocuments();
  }, [refreshDocuments]);

  // Poll while uploads are still going through OCR / chunking / embedding
  const hasProcessing = documents.some((d) => d.status === "Processing");
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(() => void refreshDocuments(), STATUS_POLL_MS);
    return () => clearInterval(timer);
  }, [hasProcessing, refreshDocuments]);
  const [viewMode, setViewMode] = useState<"grid" | "list" | "cabinet">("grid");

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedCabinet, setSelectedCabinet] = useState("All");
  const [selectedFileType, setSelectedFileType] = useState<string>("All");
  const [selectedClearance, setSelectedClearance] = useState<DocumentClearanceFilterOption>("All");
  const [sortBy, setSortBy] = useState<DocumentSortOption>("date-desc");
  const [fromDate, setFromDate] = useState<Dayjs | null>(null);
  const [toDate, setToDate] = useState<Dayjs | null>(null);

  // Soft-delete toggle mode
  const [isDeletedMode, setIsDeletedMode] = useState<boolean>(false);

  // ---------- Visibility rules (the single source of truth for "active" vs "vault") ----------

  const folderById = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);

  // True when the folder or any of its ancestors is soft-deleted.
  // Deleting a folder hides everything under it without rewriting each document's own
  // deleted state, so restoring the folder can't resurrect individually deleted records.
  const isFolderHidden = useCallback(
    (folderId: string | null | undefined) => {
      const visited = new Set<string>();
      let id = folderId ?? null;
      while (id && !visited.has(id)) {
        visited.add(id); // guards against a parentId cycle
        const folder = folderById.get(id);
        if (!folder) return false;
        if (folder.isDeleted) return true;
        id = folder.parentId;
      }
      return false;
    },
    [folderById]
  );

  // Active mode: not deleted and not inside a deleted folder.
  // Vault mode: documents deleted on the server, and folders deleted directly.
  const visibleDocuments = useMemo(
    () =>
      documents.filter((d) =>
        isDeletedMode ? Boolean(d.isDeleted) : !d.isDeleted && !isFolderHidden(d.folderId)
      ),
    [documents, isDeletedMode, isFolderHidden]
  );
  const visibleFolders = useMemo(
    () => folders.filter((f) => (isDeletedMode ? Boolean(f.isDeleted) : !isFolderHidden(f.id))),
    [folders, isDeletedMode, isFolderHidden]
  );

  // Soft-deleted counts
  const deletedDocCount = useMemo(
    () => documents.filter((d) => Boolean(d.isDeleted)).length,
    [documents]
  );
  const deletedFolderCount = useMemo(
    () => folders.filter((f) => Boolean(f.isDeleted)).length,
    [folders]
  );
  const totalDeletedCount = deletedDocCount + deletedFolderCount;

  // Clearance counts
  const clearanceCounts = useMemo(() => {
    const countOf = (clearance: string) =>
      visibleDocuments.filter((d) => d.clearance === clearance).length;
    return {
      All: visibleDocuments.length,
      Public: countOf("Public"),
      Internal: countOf("Internal"),
      Restricted: countOf("Restricted"),
      Confidential: countOf("Confidential"),
    };
  }, [visibleDocuments]);

  // Folder navigation helper with URL query sync
  const navigateToFolder = useCallback((folderId: string | null, pushToHistory = true) => {
    setCurrentFolderId(folderId);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (folderId) {
        params.set("folder", folderId);
      } else {
        params.delete("folder");
      }
      const queryString = params.toString() ? `?${params.toString()}` : "";
      const newUrl = `${window.location.pathname}${queryString}`;

      if (pushToHistory) {
        window.history.pushState({ folderId }, "", newUrl);
      } else {
        window.history.replaceState({ folderId }, "", newUrl);
      }
    }
  }, []);

  // Sync folder navigation with browser Back/Forward buttons & URL on load
  useEffect(() => {
    if (typeof window === "undefined") return;

    const params = new URLSearchParams(window.location.search);
    const initialFolder = params.get("folder");
    if (initialFolder) {
      setCurrentFolderId(initialFolder);
    }

    const handlePopState = (event: PopStateEvent) => {
      const currentParams = new URLSearchParams(window.location.search);
      const folderFromUrl =
        currentParams.get("folder") || (event.state && event.state.folderId) || null;
      setCurrentFolderId(folderFromUrl);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Current Active Folder Object
  const currentFolder = useMemo(() => {
    return folders.find((f) => f.id === currentFolderId) || null;
  }, [folders, currentFolderId]);

  // Breadcrumbs Trail
  const breadcrumbTrail = useMemo(() => {
    const trail: { id: string | null; name: string }[] = [{ id: null, name: "Home" }];
    if (!currentFolderId) return trail;

    const path: { id: string; name: string }[] = [];
    let curr = folders.find((f) => f.id === currentFolderId);

    while (curr) {
      path.unshift({ id: curr.id, name: curr.name });
      curr = curr.parentId ? folders.find((f) => f.id === curr?.parentId) : undefined;
    }

    return [...trail, ...path];
  }, [currentFolderId, folders]);

  // Filtered & Sorted documents
  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = visibleDocuments.filter((doc) => {
      const matchesSearch =
        !query ||
        doc.title.toLowerCase().includes(query) ||
        doc.orderNo.toLowerCase().includes(query) ||
        doc.shelfLocation.toLowerCase().includes(query) ||
        doc.summary.toLowerCase().includes(query);

      const matchesCategory = selectedCategory === "All" || doc.category === selectedCategory;
      const matchesCabinet = selectedCabinet === "All" || doc.cabinet === selectedCabinet;
      const matchesFileType = selectedFileType === "All" || doc.fileType === selectedFileType;
      const matchesClearance =
        selectedClearance === "All" || doc.clearance === selectedClearance;

      const docDate = dayjs(doc.ingestedDate);
      const matchesFromDate =
        !fromDate || docDate.isAfter(fromDate.startOf("day").subtract(1, "second"));
      const matchesToDate = !toDate || docDate.isBefore(toDate.endOf("day").add(1, "second"));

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
          return a.fileType.localeCompare(b.fileType);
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

  const isSearchActive = searchQuery.trim().length > 0;

  // Subfolders of the active folder
  const currentSubfolders = useMemo(() => {
    if (isSearchActive) {
      const q = searchQuery.toLowerCase();
      return visibleFolders.filter((f) => f.name.toLowerCase().includes(q));
    }
    return visibleFolders.filter((f) => f.parentId === currentFolderId);
  }, [visibleFolders, currentFolderId, isSearchActive, searchQuery]);

  const currentFiles = useMemo(() => {
    if (
      isSearchActive ||
      selectedCategory !== "All" ||
      selectedCabinet !== "All" ||
      selectedFileType !== "All" ||
      selectedClearance !== "All" ||
      fromDate ||
      toDate
    ) {
      return filteredDocuments;
    }
    return filteredDocuments.filter((d) => (d.folderId ?? null) === currentFolderId);
  }, [
    filteredDocuments,
    currentFolderId,
    isSearchActive,
    selectedCategory,
    selectedCabinet,
    selectedFileType,
    selectedClearance,
    fromDate,
    toDate,
  ]);

  // Item Count in a folder
  const getFolderItemCount = useCallback(
    (folderId: string) =>
      visibleFolders.filter((f) => f.parentId === folderId).length +
      visibleDocuments.filter((d) => d.folderId === folderId).length,
    [visibleFolders, visibleDocuments]
  );

  // ---------- Folder actions ----------
  // Folders are frontend-only until a folders API exists; these only change local state.

  const handleCreateFolder = useCallback(
    (name: string, color: string) => {
      const newFolder: ArchiveFolder = {
        id: `folder-${Date.now()}`,
        name,
        parentId: currentFolderId,
        color,
        iconBg: alpha(color, 0.12),
        createdAt: dayjs().format("YYYY-MM-DD"),
      };
      setFolders((prev) => [...prev, newFolder]);
      notify(`Created folder "${name}"`);
    },
    [currentFolderId, notify]
  );

  const handleRenameFolder = useCallback(
    (folder: ArchiveFolder, newName: string) => {
      setFolders((prev) => prev.map((f) => (f.id === folder.id ? { ...f, name: newName } : f)));
      notify(`Renamed folder to "${newName}"`);
    },
    [notify]
  );

  // True when `folderId` is `ancestorId` itself or somewhere below it
  const isInsideFolder = useCallback(
    (folderId: string | null, ancestorId: string) => {
      const visited = new Set<string>();
      let id = folderId;
      while (id && !visited.has(id)) {
        if (id === ancestorId) return true;
        visited.add(id);
        id = folderById.get(id)?.parentId ?? null;
      }
      return false;
    },
    [folderById]
  );

  // Only the folder is flagged; its subfolders and documents are hidden by `isFolderHidden`.
  const handleDeleteFolder = useCallback(
    (folder: ArchiveFolder) => {
      setFolders((prev) =>
        prev.map((f) =>
          f.id === folder.id
            ? { ...f, isDeleted: true, deletedAt: dayjs().format("YYYY-MM-DD") }
            : f
        )
      );
      if (isInsideFolder(currentFolderId, folder.id)) {
        navigateToFolder(folder.parentId, false);
      }
      notify(`Moved folder "${folder.name}" to the Retention Vault`);
    },
    [currentFolderId, isInsideFolder, navigateToFolder, notify]
  );

  // Records deleted individually stay deleted: they keep their own server-side state.
  const handleRestoreFolder = useCallback(
    (folder: ArchiveFolder) => {
      setFolders((prev) =>
        prev.map((f) =>
          f.id === folder.id ? { ...f, isDeleted: false, deletedAt: undefined } : f
        )
      );
      notify(`Restored folder "${folder.name}" to the active archive`);
    },
    [notify]
  );

  // ---------- Document actions (persisted through the API) ----------
  // The UI changes only after the server confirms, so the screen never shows a state the
  // database doesn't have. Who deleted it and when is the server's job, not the client's.

  const setDocumentDeleted = useCallback((id: ArchiveDocument["id"], isDeleted: boolean) => {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, isDeleted } : d)));
  }, []);

  const handleDeleteDocument = useCallback(
    async (doc: ArchiveDocument): Promise<DocumentActionResult> => {
      if (typeof doc.id !== "number") {
        const msg = "This record is still being archived. Try again once it finishes.";
        notify(msg, "info");
        return { ok: false, error: msg };
      }
      if (mutatingDocIds.has(doc.id)) return { ok: false };

      setDocMutating(doc.id, true);
      try {
        await deleteDocument(doc.id);
        setDocumentDeleted(doc.id, true);
        setSelectedDoc((prev) => (prev?.id === doc.id ? null : prev));
        notify(`Moved "${doc.title}" to the Retention Vault`);
        void refreshDocuments();
        return { ok: true };
      } catch (err) {
        const msg = mapMutationError(err, "delete");
        if (err instanceof ApiError && err.status === 404) {
          void refreshDocuments();
        }
        notify(`Could not move "${doc.title}": ${msg}`, "error");
        return { ok: false, error: msg };
      } finally {
        setDocMutating(doc.id, false);
      }
    },
    [mutatingDocIds, notify, refreshDocuments, setDocMutating, setDocumentDeleted]
  );

  const handleRestoreDocument = useCallback(
    async (doc: ArchiveDocument): Promise<DocumentActionResult> => {
      if (typeof doc.id !== "number") return { ok: false };
      if (mutatingDocIds.has(doc.id)) return { ok: false };

      setDocMutating(doc.id, true);
      try {
        await restoreDocument(doc.id, doc.title);
        setDocumentDeleted(doc.id, false);
        notify(`Restored "${doc.title}" to the active archive`);
        void refreshDocuments();
        return { ok: true };
      } catch (err) {
        const msg = mapMutationError(err, "restore");
        if (err instanceof ApiError && err.status === 404) {
          void refreshDocuments();
        }
        notify(`Could not restore "${doc.title}": ${msg}`, "error");
        return { ok: false, error: msg };
      } finally {
        setDocMutating(doc.id, false);
      }
    },
    [mutatingDocIds, notify, refreshDocuments, setDocMutating, setDocumentDeleted]
  );

  const handleMoveDocumentToFolder = useCallback(
    (docId: ArchiveDocument["id"], targetFolderId: string | null) => {
      const targetDoc = documents.find((d) => String(d.id) === String(docId));
      if (!targetDoc || targetDoc.isDeleted) return;
      if ((targetDoc.folderId ?? null) === targetFolderId) return;

      const targetFolder = targetFolderId ? folderById.get(targetFolderId) : null;
      if (targetFolderId && (!targetFolder || targetFolder.isDeleted)) return;

      const nextFolderId = targetFolderId ?? undefined;
      setDocuments((prev) =>
        prev.map((d) => (d.id === targetDoc.id ? { ...d, folderId: nextFolderId } : d))
      );
      setSelectedDoc((prev) =>
        prev && prev.id === targetDoc.id ? { ...prev, folderId: nextFolderId } : prev
      );
      notify(`Moved "${targetDoc.title}" to "${targetFolder ? targetFolder.name : "Home"}"`);
    },
    [documents, folderById, notify]
  );

  const handleResetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedCategory("All");
    setSelectedCabinet("All");
    setSelectedFileType("All");
    setSelectedClearance("All");
    setFromDate(null);
    setToDate(null);
  }, []);

  const isFilterActive = useMemo(
    () =>
      Boolean(
        isSearchActive ||
          selectedCategory !== "All" ||
          selectedCabinet !== "All" ||
          selectedFileType !== "All" ||
          selectedClearance !== "All" ||
          fromDate ||
          toDate
      ),
    [isSearchActive, selectedCategory, selectedCabinet, selectedFileType, selectedClearance, fromDate, toDate]
  );

  // Background Archiving Ingestion Callback
  const handleArchivingComplete = useCallback(
    (newDocs: ArchiveDocument[]) => {
      const docsWithFolder = newDocs.map((d) => ({
        ...d,
        folderId: currentFolderId || undefined,
      }));
      setDocuments((prev) => [...docsWithFolder, ...prev]);
      if (docsWithFolder.length > 0) {
        setSelectedDoc(docsWithFolder[0]);
      }
      // replace the optimistic entries with real data from the backend
      void refreshDocuments();
    },
    [currentFolderId, refreshDocuments]
  );

  // Raw setters are deliberately not exported: every change goes through a handler,
  // so document state can't drift from the server.
  return {
    documents,
    isLoadingDocuments,
    documentsError,
    vaultError,
    mutatingDocIds,
    refreshDocuments,
    folders,
    visibleDocuments,
    visibleFolders,
    currentFolderId,
    currentFolder,
    breadcrumbTrail,
    selectedDoc,
    setSelectedDoc,
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedCabinet,
    setSelectedCabinet,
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
    deletedDocCount,
    deletedFolderCount,
    totalDeletedCount,
    clearanceCounts,
    filteredDocuments,
    currentSubfolders,
    currentFiles,
    getFolderItemCount,
    isFilterActive,
    notice,
    notify,
    dismissNotice,
    navigateToFolder,
    handleCreateFolder,
    handleRenameFolder,
    handleDeleteFolder,
    handleRestoreFolder,
    handleRestoreDocument,
    handleDeleteDocument,
    handleMoveDocumentToFolder,
    handleResetFilters,
    handleArchivingComplete,
  };
}
