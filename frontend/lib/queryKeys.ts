/**
 * Centralized TanStack Query key registry and per-endpoint freshness policy.
 *
 * Different backend endpoints have different staleness tolerances:
 * - Reference data (categories) rarely changes -> longer staleTime.
 * - Summary / feed endpoints tolerate brief staleness (30s-60s) with SWR.
 * - Active asynchronous ingestion (/my-uploads while queued/processing) uses 0ms staleTime + bounded polling.
 * - Binary downloads and auth endpoints are intentionally excluded from this cache.
 */

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

export const STALE_TIMES = {
  /** Default fallback for queries that do not specify an explicit policy. */
  default: 30 * SECOND,
  /** GET /api/categories/list — reference data that rarely changes. */
  categories: 10 * MINUTE,
  /** GET /api/dashboard/analytics — summary KPI counts. */
  dashboardAnalytics: 30 * SECOND,
  /** GET /api/dashboard/recent-documents — recent accessible directives. */
  recentDocuments: 30 * SECOND,
  /** GET /api/dashboard/bookmarks — user-owned bookmarks (mutated directly by client). */
  bookmarks: 60 * SECOND,
  /** GET /api/dashboard/recent-citations — user's recent verified AI citations. */
  recentCitations: 30 * SECOND,
  /** GET /api/dashboard/my-uploads when at least one upload is queued or processing. */
  myUploadsActive: 0,
  /** GET /api/dashboard/my-uploads when all visible uploads are in terminal states. */
  myUploadsSettled: 30 * SECOND,
  /** GET /api/documents/{id} — document detail metadata used by preview modal. */
  documentDetail: 60 * SECOND,
} as const;

export const CACHE_POLICY = {
  /** Keep unused in-memory entries for 5 minutes before garbage collection. */
  defaultGcTime: 5 * MINUTE,
  /** Poll /dashboard/my-uploads every 10s only while items are queued or processing. */
  myUploadsPollMs: 10 * SECOND,
} as const;

export const queryKeys = {
  dashboard: {
    all: ["dashboard"] as const,
    analytics: () => ["dashboard", "analytics"] as const,
    recentDocuments: (limit: number) => ["dashboard", "recent-documents", { limit }] as const,
    myUploads: (limit: number) => ["dashboard", "my-uploads", { limit }] as const,
    recentCitations: (limit: number) => ["dashboard", "recent-citations", { limit }] as const,
    bookmarks: (pageSize: number) => ["dashboard", "bookmarks", { pageSize }] as const,
  },
  documents: {
    all: ["documents"] as const,
    detail: (documentId: number) => ["documents", "detail", documentId] as const,
  },
  categories: {
    all: ["categories"] as const,
  },
} as const;
