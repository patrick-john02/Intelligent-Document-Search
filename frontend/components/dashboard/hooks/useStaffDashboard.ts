"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ApiError } from "@/lib/api";
import {
  BookmarkListItem,
  DashboardAnalytics,
  MyUploadItem,
  RecentCitation,
  RecentDirective,
  createBookmark,
  deleteBookmark,
  getBookmarks,
  getDashboardAnalytics,
  getMyUploads,
  getRecentCitations,
  getRecentDocuments,
} from "@/lib/dashboardApi";

const RECENT_DOCS_LIMIT = 8;
const MY_UPLOADS_LIMIT = 8;
const RECENT_CITATIONS_LIMIT = 6;
const BOOKMARKS_PAGE_SIZE = 25;
const UPLOADS_POLL_INTERVAL_MS = 10_000;

export interface SectionState<T> {
  data: T;
  isLoading: boolean;
  error: string | null;
}

export interface BookmarksSectionState extends SectionState<BookmarkListItem[]> {
  isLoadingMore: boolean;
  hasMore: boolean;
}

export interface DashboardNotice {
  message: string;
  severity: "success" | "info" | "warning" | "error";
}

export interface BookmarkToggleTarget {
  documentId: number;
  title?: string | null;
  departmentOrder?: string | null;
}

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) return "You do not have permission to view this section.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function isActiveUpload(item: MyUploadItem): boolean {
  return item.status === "queued" || item.status === "processing";
}

export function useStaffDashboard() {
  const [analytics, setAnalytics] = useState<SectionState<DashboardAnalytics | null>>({
    data: null,
    isLoading: true,
    error: null,
  });

  const [recentDocuments, setRecentDocuments] = useState<SectionState<RecentDirective[]>>({
    data: [],
    isLoading: true,
    error: null,
  });

  const [myUploads, setMyUploads] = useState<SectionState<MyUploadItem[]>>({
    data: [],
    isLoading: true,
    error: null,
  });

  const [recentCitations, setRecentCitations] = useState<SectionState<RecentCitation[]>>({
    data: [],
    isLoading: true,
    error: null,
  });

  const [bookmarks, setBookmarks] = useState<BookmarksSectionState>({
    data: [],
    isLoading: true,
    error: null,
    isLoadingMore: false,
    hasMore: false,
  });

  const [pendingBookmarkIds, setPendingBookmarkIds] = useState<Set<number>>(new Set());
  const pendingBookmarkRef = useRef<Set<number>>(new Set());
  const [notice, setNotice] = useState<DashboardNotice | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  const fetchAnalytics = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (!silent) {
      setAnalytics((prev) => ({ ...prev, isLoading: true, error: null }));
    }
    try {
      const data = await getDashboardAnalytics(signal);
      if (!mountedRef.current) return;
      setAnalytics({ data, isLoading: false, error: null });
    } catch (err) {
      if (isAbortError(err) || !mountedRef.current) return;
      setAnalytics((prev) => ({
        ...prev,
        isLoading: false,
        error: formatApiError(err, "Failed to load dashboard metrics."),
      }));
    }
  }, []);

  const fetchRecentDocuments = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (!silent) {
      setRecentDocuments((prev) => ({ ...prev, isLoading: true, error: null }));
    }
    try {
      const data = await getRecentDocuments(RECENT_DOCS_LIMIT, signal);
      if (!mountedRef.current) return;
      setRecentDocuments({
        data: Array.isArray(data) ? data : [],
        isLoading: false,
        error: null,
      });
    } catch (err) {
      if (isAbortError(err) || !mountedRef.current) return;
      setRecentDocuments((prev) => ({
        ...prev,
        isLoading: false,
        error: formatApiError(err, "Failed to load recent directives."),
      }));
    }
  }, []);

  const fetchMyUploads = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (!silent) {
      setMyUploads((prev) => ({ ...prev, isLoading: true, error: null }));
    }
    try {
      const data = await getMyUploads(MY_UPLOADS_LIMIT, signal);
      if (!mountedRef.current) return;
      const rows = Array.isArray(data) ? data : [];
      setMyUploads({ data: rows, isLoading: false, error: null });
      return rows;
    } catch (err) {
      if (isAbortError(err) || !mountedRef.current) return;
      setMyUploads((prev) => ({
        ...prev,
        isLoading: false,
        error: formatApiError(err, "Failed to load your uploads."),
      }));
      return undefined;
    }
  }, []);

  const fetchRecentCitations = useCallback(async (signal?: AbortSignal) => {
    setRecentCitations((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const data = await getRecentCitations(RECENT_CITATIONS_LIMIT, signal);
      if (!mountedRef.current) return;
      setRecentCitations({
        data: Array.isArray(data) ? data : [],
        isLoading: false,
        error: null,
      });
    } catch (err) {
      if (isAbortError(err) || !mountedRef.current) return;
      setRecentCitations((prev) => ({
        ...prev,
        isLoading: false,
        error: formatApiError(err, "Failed to load recent AI citations."),
      }));
    }
  }, []);

  const fetchBookmarks = useCallback(async (signal?: AbortSignal) => {
    setBookmarks((prev) => ({ ...prev, isLoading: true, error: null }));
    try {
      const data = await getBookmarks(BOOKMARKS_PAGE_SIZE, 0, signal);
      if (!mountedRef.current) return;
      const rows = Array.isArray(data) ? data : [];
      setBookmarks({
        data: rows,
        isLoading: false,
        error: null,
        isLoadingMore: false,
        hasMore: rows.length === BOOKMARKS_PAGE_SIZE,
      });
    } catch (err) {
      if (isAbortError(err) || !mountedRef.current) return;
      setBookmarks((prev) => ({
        ...prev,
        isLoading: false,
        isLoadingMore: false,
        error: formatApiError(err, "Failed to load bookmarked directives."),
      }));
    }
  }, []);

  const loadMoreBookmarks = useCallback(async () => {
    if (bookmarks.isLoadingMore || !bookmarks.hasMore) return;
    const nextOffset = bookmarks.data.length;
    setBookmarks((prev) => ({ ...prev, isLoadingMore: true, error: null }));
    try {
      const nextPage = await getBookmarks(BOOKMARKS_PAGE_SIZE, nextOffset);
      if (!mountedRef.current) return;
      const rows = Array.isArray(nextPage) ? nextPage : [];
      setBookmarks((prev) => {
        const existingIds = new Set(prev.data.map((b) => b.document_id));
        const merged = [...prev.data, ...rows.filter((r) => !existingIds.has(r.document_id))];
        return {
          ...prev,
          data: merged,
          isLoadingMore: false,
          hasMore: rows.length === BOOKMARKS_PAGE_SIZE,
        };
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setBookmarks((prev) => ({
        ...prev,
        isLoadingMore: false,
        error: formatApiError(err, "Failed to load more bookmarks."),
      }));
    }
  }, [bookmarks.data.length, bookmarks.hasMore, bookmarks.isLoadingMore]);

  // Initial parallel fetch across all staff dashboard endpoints
  useEffect(() => {
    const controller = new AbortController();
    void Promise.allSettled([
      fetchAnalytics(controller.signal),
      fetchRecentDocuments(controller.signal),
      fetchMyUploads(controller.signal),
      fetchRecentCitations(controller.signal),
      fetchBookmarks(controller.signal),
    ]);
    return () => controller.abort();
  }, [
    fetchAnalytics,
    fetchRecentDocuments,
    fetchMyUploads,
    fetchRecentCitations,
    fetchBookmarks,
  ]);

  const hasActiveUploads = useMemo(
    () => myUploads.data.some(isActiveUpload),
    [myUploads.data]
  );

  // Track previous upload statuses so we refresh analytics/recent docs when an upload finishes indexing
  const prevUploadStatusesRef = useRef<Map<number, MyUploadItem["status"]>>(new Map());
  useEffect(() => {
    const nextMap = new Map<number, MyUploadItem["status"]>();
    for (const item of myUploads.data) {
      nextMap.set(item.version_id, item.status);
    }
    prevUploadStatusesRef.current = nextMap;
  }, [myUploads.data]);

  // Bounded polling only while uploads are queued or processing
  useEffect(() => {
    if (!hasActiveUploads) return;

    let activeController: AbortController | null = null;

    const timer = window.setInterval(async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      activeController?.abort();
      activeController = new AbortController();

      const previousStatuses = prevUploadStatusesRef.current;
      const latest = await fetchMyUploads(activeController.signal, true);
      if (!latest || !mountedRef.current) return;

      const newlyIndexed = latest.some((item) => {
        const prev = previousStatuses.get(item.version_id);
        return item.status === "indexed" && prev !== undefined && prev !== "indexed";
      });

      if (newlyIndexed) {
        void Promise.allSettled([
          fetchAnalytics(undefined, true),
          fetchRecentDocuments(undefined, true),
        ]);
      }
    }, UPLOADS_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      activeController?.abort();
    };
  }, [hasActiveUploads, fetchMyUploads, fetchAnalytics, fetchRecentDocuments]);

  const bookmarkedIds = useMemo(
    () => new Set(bookmarks.data.map((b) => b.document_id)),
    [bookmarks.data]
  );

  const toggleBookmark = useCallback(
    async (target: BookmarkToggleTarget) => {
      const { documentId, title, departmentOrder } = target;
      if (pendingBookmarkRef.current.has(documentId)) return;

      pendingBookmarkRef.current.add(documentId);
      setPendingBookmarkIds(new Set(pendingBookmarkRef.current));

      const currentlyBookmarked = bookmarkedIds.has(documentId);

      try {
        if (currentlyBookmarked) {
          await deleteBookmark(documentId);
          if (!mountedRef.current) return;
          setBookmarks((prev) => ({
            ...prev,
            data: prev.data.filter((b) => b.document_id !== documentId),
          }));
          setNotice({ message: "Removed directive from bookmarks.", severity: "info" });
        } else {
          const created = await createBookmark(documentId);
          if (!mountedRef.current) return;

          if (title) {
            const nextItem: BookmarkListItem = {
              document_id: created.document_id,
              created_at: created.created_at,
              title,
              department_order: departmentOrder || "",
            };
            setBookmarks((prev) => ({
              ...prev,
              data: [
                nextItem,
                ...prev.data.filter((b) => b.document_id !== created.document_id),
              ],
            }));
          } else {
            await fetchBookmarks();
          }

          setNotice({ message: "Directive bookmarked for quick reference.", severity: "success" });
        }
      } catch (err) {
        if (!mountedRef.current) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotice({
            message: "This directive is no longer available or you lack clearance to bookmark it.",
            severity: "warning",
          });
          void fetchRecentDocuments(undefined, true);
        } else {
          setNotice({
            message: formatApiError(
              err,
              currentlyBookmarked
                ? "Could not remove bookmark. Please try again."
                : "Could not bookmark directive. Please try again."
            ),
            severity: "error",
          });
        }
      } finally {
        pendingBookmarkRef.current.delete(documentId);
        if (mountedRef.current) {
          setPendingBookmarkIds(new Set(pendingBookmarkRef.current));
        }
      }
    },
    [bookmarkedIds, fetchBookmarks, fetchRecentDocuments]
  );

  const removeBookmark = useCallback(
    async (documentId: number) => {
      if (pendingBookmarkRef.current.has(documentId)) return;

      pendingBookmarkRef.current.add(documentId);
      setPendingBookmarkIds(new Set(pendingBookmarkRef.current));

      try {
        await deleteBookmark(documentId);
        if (!mountedRef.current) return;
        setBookmarks((prev) => ({
          ...prev,
          data: prev.data.filter((b) => b.document_id !== documentId),
        }));
        setNotice({ message: "Removed directive from bookmarks.", severity: "info" });
      } catch (err) {
        if (!mountedRef.current) return;
        setNotice({
          message: formatApiError(err, "Could not remove bookmark. Please try again."),
          severity: "error",
        });
      } finally {
        pendingBookmarkRef.current.delete(documentId);
        if (mountedRef.current) {
          setPendingBookmarkIds(new Set(pendingBookmarkRef.current));
        }
      }
    },
    []
  );

  return {
    analytics,
    recentDocuments,
    myUploads,
    recentCitations,
    bookmarks,
    bookmarkedIds,
    pendingBookmarkIds,
    hasActiveUploads,
    notice,
    dismissNotice,
    toggleBookmark,
    removeBookmark,
    loadMoreBookmarks,
    refreshAnalytics: () => void fetchAnalytics(),
    refreshRecentDocuments: () => void fetchRecentDocuments(),
    refreshMyUploads: () => void fetchMyUploads(),
    refreshRecentCitations: () => void fetchRecentCitations(),
    refreshBookmarks: () => void fetchBookmarks(),
  };
}
