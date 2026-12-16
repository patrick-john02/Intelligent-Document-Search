import { api } from "./api";

// ---------- Backend response types (mirrors api/views/dashboard.py) ----------

export type DashboardUploadStatus =
  | "queued"
  | "processing"
  | "indexed"
  | "failed"
  | "unknown";

// Matches AnalyticsResponse
export interface DashboardAnalytics {
  archived_documents: number;
  ai_inquiries_resolved: number;
  recent_uploads: number;
}

// Matches RecArcDirSchema (api/schema/document_schema.py)
export interface RecentDirective {
  id?: number | null;
  title?: string | null;
  department_order?: string | null;
  series_years?: string | null; // YYYY-MM-DD
  physical_shelf_location?: string | null;
  category?: { name: string } | null;
}

// Matches UploadResponse
export interface MyUploadItem {
  document_id: number;
  version_id: number;
  file_name: string;
  status: DashboardUploadStatus;
}

// Matches CitationResponse
export interface RecentCitation {
  id: number;
  conversation_id: number;
  message_id: number;
  document_id: number;
  version_id: number;
  title: string;
  page_number: number | null;
  created_at: string; // UTC ISO string
}

// Matches BookmarkResponse
export interface BookmarkResponse {
  document_id: number;
  created_at: string;
}

// Matches BookmarkListItem
export interface BookmarkListItem extends BookmarkResponse {
  title: string;
  department_order: string;
}

// ---------- Helpers ----------

const MAX_LIMIT = 100;
const MAX_DATABASE_ID = 2_147_483_647;

function clampLimit(limit: number): number {
  const n = Math.trunc(limit);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, MAX_LIMIT);
}

function clampOffset(offset: number): number {
  const n = Math.trunc(offset);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, MAX_DATABASE_ID);
}

function assertValidDocumentId(documentId: number): number {
  const id = Math.trunc(documentId);
  if (!Number.isInteger(id) || id <= 0 || id > MAX_DATABASE_ID) {
    throw new Error(`Invalid document ID: ${documentId}`);
  }
  return id;
}

// ---------- Staff Dashboard API calls (prefix: /api/dashboard) ----------

export const getDashboardAnalytics = (signal?: AbortSignal) =>
  api.get<DashboardAnalytics>("/dashboard/analytics", { signal });

export const getRecentDocuments = (limit = 10, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(clampLimit(limit)) });
  return api.get<RecentDirective[]>(`/dashboard/recent-documents?${params}`, { signal });
};

export const getMyUploads = (limit = 10, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(clampLimit(limit)) });
  return api.get<MyUploadItem[]>(`/dashboard/my-uploads?${params}`, { signal });
};

export const getRecentCitations = (limit = 10, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(clampLimit(limit)) });
  return api.get<RecentCitation[]>(`/dashboard/recent-citations?${params}`, { signal });
};

export const getBookmarks = (limit = 25, offset = 0, signal?: AbortSignal) => {
  const params = new URLSearchParams({
    limit: String(clampLimit(limit)),
    offset: String(clampOffset(offset)),
  });
  return api.get<BookmarkListItem[]>(`/dashboard/bookmarks?${params}`, { signal });
};

// POST /api/dashboard/bookmarks expects a strict positive integer document_id
export const createBookmark = (documentId: number) => {
  const id = assertValidDocumentId(documentId);
  return api.post<BookmarkResponse>("/dashboard/bookmarks", { document_id: id });
};

// DELETE /api/dashboard/bookmarks/{document_id} returns 204 No Content
export const deleteBookmark = (documentId: number) => {
  const id = assertValidDocumentId(documentId);
  return api.delete<void>(`/dashboard/bookmarks/${id}`);
};
