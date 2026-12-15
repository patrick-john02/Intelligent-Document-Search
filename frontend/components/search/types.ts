import { DocumentClearance, DocumentClearanceFilterOption } from "@/components/documents/types";

export type SearchMode = "smart" | "keyword";

export type SortOption = "relevance" | "newest" | "oldest" | "title";

export type SearchViewLayout = "cards" | "split";

export type SearchFileTypeFilter = "All" | "pdf" | "docx" | "xlsx" | "other";

export type SearchProcessingStatus = "Indexed" | "Processing" | "Failed";

export type SearchStatusFilter = "All" | SearchProcessingStatus;

export type BackendRequestState = "idle" | "loading" | "success" | "error";

export interface SearchDocumentTag {
  name: string;
  score: number;
  colorCode?: string;
}

/**
 * Normalized document record returned by the backend search endpoint.
 * Backend processing status (Indexed / Processing / Failed) is preserved explicitly
 * and never conflated with client UI state.
 */
export interface SearchResultItem {
  id: number;
  title: string;
  orderNo: string;
  seriesDate: string; // YYYY-MM-DD from backend
  seriesYear: number | string;
  category: string;
  clearance: DocumentClearance;
  cabinet: string;
  shelf: string;
  folder: string;
  shelfLocation: string;
  fileName: string;
  fileExtension: string;
  fileType: Exclude<SearchFileTypeFilter, "All">;
  fileSize: string;
  version: string;
  currentVersionId?: number;
  ingestedDate: string;
  processingStatus: SearchProcessingStatus;
  ingestionStage?: string;
  /** Only set when supplied by a backend semantic/hybrid search endpoint. */
  relevanceScore?: number;
  /** Matched passage returned by backend retrieval, or empty when metadata-only. */
  excerptSnippet: string;
  matchedPages?: number[];
  summary?: string;
  pageCount?: number;
  tags: SearchDocumentTag[];
  uploadedBy?: {
    username?: string;
    name: string;
    division: string;
    position?: string;
  };
}

/** Client-side URL-synced search & filter parameters. */
export interface SearchQueryState {
  query: string;
  mode: SearchMode;
  category: string;
  clearance: DocumentClearanceFilterOption;
  fileType: SearchFileTypeFilter;
  cabinet: string;
  status: SearchStatusFilter;
  fromDate: string; // YYYY-MM-DD or ""
  toDate: string; // YYYY-MM-DD or ""
  sort: SortOption;
  view: SearchViewLayout;
  page: number;
  browseAll: boolean;
}

export interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}
