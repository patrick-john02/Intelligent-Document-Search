"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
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
import { CACHE_POLICY, STALE_TIMES, queryKeys } from "@/lib/queryKeys";

const RECENT_DOCS_LIMIT = 8;
const MY_UPLOADS_LIMIT = 8;
const RECENT_CITATIONS_LIMIT = 6;
const BOOKMARKS_PAGE_SIZE = 25;

const ANALYTICS_QUERY_KEY = queryKeys.dashboard.analytics();
const RECENT_DOCS_QUERY_KEY = queryKeys.dashboard.recentDocuments(RECENT_DOCS_LIMIT);
const MY_UPLOADS_QUERY_KEY = queryKeys.dashboard.myUploads(MY_UPLOADS_LIMIT);
const RECENT_CITATIONS_QUERY_KEY = queryKeys.dashboard.recentCitations(RECENT_CITATIONS_LIMIT);
const BOOKMARKS_QUERY_KEY = queryKeys.dashboard.bookmarks(BOOKMARKS_PAGE_SIZE);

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

type BookmarksInfiniteData = InfiniteData<BookmarkListItem[], number>;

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
  const queryClient = useQueryClient();

  const [pendingBookmarkIds, setPendingBookmarkIds] = useState<Set<number>>(new Set());
  const pendingBookmarkRef = useRef<Set<number>>(new Set());
  const [notice, setNotice] = useState<DashboardNotice | null>(null);

  const dismissNotice = useCallback(() => setNotice(null), []);

  // 1. Summary KPI analytics (30s staleTime)
  const analyticsQuery = useQuery({
    queryKey: ANALYTICS_QUERY_KEY,
    queryFn: ({ signal }) => getDashboardAnalytics(signal),
    staleTime: STALE_TIMES.dashboardAnalytics,
  });

  // 2. Recent accessible directives (30s staleTime)
  const recentDocsQuery = useQuery({
    queryKey: RECENT_DOCS_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const data = await getRecentDocuments(RECENT_DOCS_LIMIT, signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.recentDocuments,
  });

  // 3. My uploads: 0ms staleTime + 10s bounded polling while queued/processing; 30s once settled
  const myUploadsQuery = useQuery({
    queryKey: MY_UPLOADS_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const data = await getMyUploads(MY_UPLOADS_LIMIT, signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: (query) =>
      query.state.data?.some(isActiveUpload)
        ? STALE_TIMES.myUploadsActive
        : STALE_TIMES.myUploadsSettled,
    refetchInterval: (query) =>
      query.state.data?.some(isActiveUpload) ? CACHE_POLICY.myUploadsPollMs : false,
    refetchIntervalInBackground: false,
  });

  // 4. Verified AI citations (30s staleTime)
  const recentCitationsQuery = useQuery({
    queryKey: RECENT_CITATIONS_QUERY_KEY,
    queryFn: async ({ signal }) => {
      const data = await getRecentCitations(RECENT_CITATIONS_LIMIT, signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.recentCitations,
  });

  // 5. Bookmarked directives with offset pagination (60s staleTime)
  const bookmarksQuery = useInfiniteQuery({
    queryKey: BOOKMARKS_QUERY_KEY,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const data = await getBookmarks(BOOKMARKS_PAGE_SIZE, pageParam, signal);
      return Array.isArray(data) ? data : [];
    },
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < BOOKMARKS_PAGE_SIZE) return undefined;
      return allPages.reduce((sum, page) => sum + page.length, 0);
    },
    staleTime: STALE_TIMES.bookmarks,
  });

  const uploadsList = useMemo(() => myUploadsQuery.data ?? [], [myUploadsQuery.data]);
  const hasActiveUploads = useMemo(() => uploadsList.some(isActiveUpload), [uploadsList]);

  // When an upload transitions from active -> indexed, invalidate analytics & recent documents
  const prevUploadStatusesRef = useRef<Map<number, MyUploadItem["status"]>>(new Map());
  useEffect(() => {
    const previousStatuses = prevUploadStatusesRef.current;
    const newlyIndexed = uploadsList.some((item) => {
      const prev = previousStatuses.get(item.version_id);
      return item.status === "indexed" && prev !== undefined && prev !== "indexed";
    });

    const nextMap = new Map<number, MyUploadItem["status"]>();
    for (const item of uploadsList) {
      nextMap.set(item.version_id, item.status);
    }
    prevUploadStatusesRef.current = nextMap;

    if (newlyIndexed) {
      void queryClient.invalidateQueries({ queryKey: ANALYTICS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: RECENT_DOCS_QUERY_KEY });
    }
  }, [uploadsList, queryClient]);

  // Flatten paginated bookmark pages while deduplicating by document_id
  const bookmarkItems = useMemo(() => {
    const pages = bookmarksQuery.data?.pages ?? [];
    const seen = new Set<number>();
    const flattened: BookmarkListItem[] = [];
    for (const page of pages) {
      for (const item of page) {
        if (!seen.has(item.document_id)) {
          seen.add(item.document_id);
          flattened.push(item);
        }
      }
    }
    return flattened;
  }, [bookmarksQuery.data]);

  const bookmarkedIds = useMemo(
    () => new Set(bookmarkItems.map((b) => b.document_id)),
    [bookmarkItems]
  );

  // Shared lock helper so rapid clicks never trigger duplicate POST/DELETE calls
  const lockBookmarkId = useCallback((documentId: number): boolean => {
    if (pendingBookmarkRef.current.has(documentId)) return false;
    pendingBookmarkRef.current.add(documentId);
    setPendingBookmarkIds(new Set(pendingBookmarkRef.current));
    return true;
  }, []);

  const unlockBookmarkId = useCallback((documentId: number) => {
    pendingBookmarkRef.current.delete(documentId);
    setPendingBookmarkIds(new Set(pendingBookmarkRef.current));
  }, []);

  const deleteBookmarkMutation = useMutation({
    mutationFn: (documentId: number) => deleteBookmark(documentId),
  });

  const createBookmarkMutation = useMutation({
    mutationFn: (documentId: number) => createBookmark(documentId),
  });

  const removeBookmark = useCallback(
    async (documentId: number) => {
      if (!lockBookmarkId(documentId)) return;
      try {
        await deleteBookmarkMutation.mutateAsync(documentId);
        queryClient.setQueryData<BookmarksInfiniteData>(BOOKMARKS_QUERY_KEY, (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            pages: prev.pages.map((page) =>
              page.filter((b) => b.document_id !== documentId)
            ),
          };
        });
        setNotice({ message: "Removed directive from bookmarks.", severity: "info" });
      } catch (err) {
        setNotice({
          message: formatApiError(err, "Could not remove bookmark. Please try again."),
          severity: "error",
        });
      } finally {
        unlockBookmarkId(documentId);
      }
    },
    [deleteBookmarkMutation, lockBookmarkId, queryClient, unlockBookmarkId]
  );

  const toggleBookmark = useCallback(
    async (target: BookmarkToggleTarget) => {
      const { documentId, title, departmentOrder } = target;
      if (bookmarkedIds.has(documentId)) {
        await removeBookmark(documentId);
        return;
      }

      if (!lockBookmarkId(documentId)) return;
      try {
        const created = await createBookmarkMutation.mutateAsync(documentId);
        if (title) {
          const nextItem: BookmarkListItem = {
            document_id: created.document_id,
            created_at: created.created_at,
            title,
            department_order: departmentOrder || "",
          };
          queryClient.setQueryData<BookmarksInfiniteData>(BOOKMARKS_QUERY_KEY, (prev) => {
            if (!prev) {
              return { pages: [[nextItem]], pageParams: [0] };
            }
            const [firstPage = [], ...restPages] = prev.pages;
            const dedupedFirst = [
              nextItem,
              ...firstPage.filter((b) => b.document_id !== created.document_id),
            ];
            const dedupedRest = restPages.map((page) =>
              page.filter((b) => b.document_id !== created.document_id)
            );
            return { ...prev, pages: [dedupedFirst, ...dedupedRest] };
          });
        } else {
          void queryClient.invalidateQueries({ queryKey: BOOKMARKS_QUERY_KEY });
        }
        setNotice({ message: "Directive bookmarked for quick reference.", severity: "success" });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setNotice({
            message: "This directive is no longer available or you lack clearance to bookmark it.",
            severity: "warning",
          });
          void queryClient.invalidateQueries({ queryKey: RECENT_DOCS_QUERY_KEY });
        } else {
          setNotice({
            message: formatApiError(err, "Could not bookmark directive. Please try again."),
            severity: "error",
          });
        }
      } finally {
        unlockBookmarkId(documentId);
      }
    },
    [
      bookmarkedIds,
      createBookmarkMutation,
      lockBookmarkId,
      queryClient,
      removeBookmark,
      unlockBookmarkId,
    ]
  );

  const loadMoreBookmarks = useCallback(() => {
    if (bookmarksQuery.hasNextPage && !bookmarksQuery.isFetchingNextPage) {
      void bookmarksQuery.fetchNextPage();
    }
  }, [bookmarksQuery]);

  // Preserve the exact SectionState contract consumed by presentational staff cards.
  // Using isPending ensures cached SWR data renders immediately without a skeleton flash.
  const analytics: SectionState<DashboardAnalytics | null> = {
    data: analyticsQuery.data ?? null,
    isLoading: analyticsQuery.isPending,
    error: analyticsQuery.error
      ? formatApiError(analyticsQuery.error, "Failed to load dashboard metrics.")
      : null,
  };

  const recentDocuments: SectionState<RecentDirective[]> = {
    data: recentDocsQuery.data ?? [],
    isLoading: recentDocsQuery.isPending,
    error: recentDocsQuery.error
      ? formatApiError(recentDocsQuery.error, "Failed to load recent directives.")
      : null,
  };

  const myUploads: SectionState<MyUploadItem[]> = {
    data: uploadsList,
    isLoading: myUploadsQuery.isPending,
    error: myUploadsQuery.error
      ? formatApiError(myUploadsQuery.error, "Failed to load your uploads.")
      : null,
  };

  const recentCitations: SectionState<RecentCitation[]> = {
    data: recentCitationsQuery.data ?? [],
    isLoading: recentCitationsQuery.isPending,
    error: recentCitationsQuery.error
      ? formatApiError(recentCitationsQuery.error, "Failed to load recent AI citations.")
      : null,
  };

  const bookmarks: BookmarksSectionState = {
    data: bookmarkItems,
    isLoading: bookmarksQuery.isPending,
    isLoadingMore: bookmarksQuery.isFetchingNextPage,
    hasMore: Boolean(bookmarksQuery.hasNextPage),
    error: bookmarksQuery.error
      ? formatApiError(bookmarksQuery.error, "Failed to load bookmarked directives.")
      : null,
  };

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
    refreshAnalytics: () => void analyticsQuery.refetch(),
    refreshRecentDocuments: () => void recentDocsQuery.refetch(),
    refreshMyUploads: () => void myUploadsQuery.refetch(),
    refreshRecentCitations: () => void recentCitationsQuery.refetch(),
    refreshBookmarks: () => void bookmarksQuery.refetch(),
  };
}
