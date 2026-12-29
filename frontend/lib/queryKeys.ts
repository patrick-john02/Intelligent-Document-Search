/**
 * Centralized TanStack Query key registry and per-endpoint freshness policy.
 *
 * Different backend endpoints have different staleness tolerances:
 * - Reference data (categories) rarely changes -> longer staleTime.
 * - Summary / feed endpoints tolerate brief staleness (30s-60s) with SWR.
 * - Active asynchronous ingestion (/my-uploads while queued/processing) uses 0ms staleTime + bounded polling.
 * - Binary downloads and auth endpoints are intentionally excluded from this cache.
 */

import type { ApiFacetRequest, ApiSearchRequest } from "./searchApi";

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
  /** GET /api/documents/all when any visible document is still processing. */
  documentsActive: 0,
  /** GET /api/documents/all when all visible documents are in terminal states. */
  documentsSettled: 30 * SECOND,
  /** GET /api/archive/queue — pending and failed archive proposals for review/notifications. */
  archiveReviewQueue: 30 * SECOND,
  /** GET /api/user_management/lists — managed personnel accounts directory. */
  userManagement: 30 * SECOND,
  /** GET /api/admin/dashboard — executive summary KPI counts and period deltas. */
  adminSummary: 30 * SECOND,
  /** GET /api/admin/dashboard/activity-trend — monthly bucketed activity series. */
  adminActivityTrend: 60 * SECOND,
  /** GET /api/admin/dashboard/category-distribution — archive category counts. */
  adminCategoryDistribution: 60 * SECOND,
  /** GET /api/admin/dashboard/review-summary — actionable archive/text/classification review counts. */
  adminReviewSummary: 30 * SECOND,
  /** GET /api/admin/dashboard/recent-ingestions while any version is queued or processing. */
  adminIngestionsActive: 0,
  /** GET /api/admin/dashboard/recent-ingestions once all visible versions are settled. */
  adminIngestionsSettled: 30 * SECOND,
  /** GET /api/admin/dashboard/classification-quality — human vs ensemble agreement. */
  adminClassificationQuality: 60 * SECOND,
  /** GET /api/admin/dashboard/office-activity — personnel and uploads per office. */
  adminOfficeActivity: 60 * SECOND,
  /** GET /api/admin/dashboard/insights — surging cited document categories. */
  adminInsights: 60 * SECOND,
  /** GET /api/admin/settings/runtime — active server runtime pipeline configuration. */
  adminRuntimeSettings: 60 * SECOND,
  /** POST /api/search/documents — ranked page of results + facets. */
  searchResults: 30 * SECOND,
  /** POST /api/search/facets — zero-state category/clearance counts. */
  searchFacets: 60 * SECOND,
  /** GET /api/search/saved — user-owned saved searches. */
  savedSearches: 60 * SECOND,
} as const;

export const CACHE_POLICY = {
  /** Keep unused in-memory entries for 5 minutes before garbage collection. */
  defaultGcTime: 5 * MINUTE,
  /** Poll /dashboard/my-uploads every 10s only while items are queued or processing. */
  myUploadsPollMs: 10 * SECOND,
  /** Poll /admin/dashboard/recent-ingestions every 10s only while items are queued or processing. */
  adminIngestionsPollMs: 10 * SECOND,
  /** Poll /documents/all every 10s only while at least one document is processing. */
  documentsPollMs: 10 * SECOND,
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
  adminDashboard: {
    all: ["admin-dashboard"] as const,
    summary: () => ["admin-dashboard", "summary"] as const,
    activityTrend: (months: number) => ["admin-dashboard", "activity-trend", { months }] as const,
    categoryDistribution: () => ["admin-dashboard", "category-distribution"] as const,
    reviewSummary: () => ["admin-dashboard", "review-summary"] as const,
    recentIngestions: (limit: number) =>
      ["admin-dashboard", "recent-ingestions", { limit }] as const,
    classificationQuality: () => ["admin-dashboard", "classification-quality"] as const,
    officeActivity: () => ["admin-dashboard", "office-activity"] as const,
    insights: (limit: number) => ["admin-dashboard", "insights", { limit }] as const,
  },
  adminSettings: {
    all: ["admin-settings"] as const,
    runtime: () => ["admin-settings", "runtime"] as const,
  },
  documents: {
    all: ["documents"] as const,
    list: () => ["documents", "list"] as const,
    deleted: () => ["documents", "deleted"] as const,
    detail: (documentId: number) => ["documents", "detail", documentId] as const,
  },
  archiveReview: {
    all: ["archive-review"] as const,
    queue: (status: string, limit: number) =>
      ["archive-review", "queue", { status, limit }] as const,
    documentTypes: () => ["archive-review", "document-types"] as const,
  },
  userManagement: {
    all: ["user-management"] as const,
    lists: () => ["user-management", "lists"] as const,
  },
  categories: {
    all: ["categories"] as const,
  },
  search: {
    all: ["search"] as const,
    results: (req: ApiSearchRequest) => ["search", "results", req] as const,
    facets: (req: ApiFacetRequest) => ["search", "facets", req] as const,
    saved: () => ["search", "saved"] as const,
  },
} as const;
