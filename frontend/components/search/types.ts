import { DocumentClearance } from "@/components/documents/types";
import { ClearanceLevelValue } from "@/lib/documentsApi";

export type SearchMode = "smart" | "keyword";

export type SortOption = "relevance" | "newest" | "oldest" | "title";

export type SearchViewLayout = "cards" | "split";

export type SearchFileTypeFilter = "All" | "pdf" | "docx" | "xlsx" | "other";

export type SearchProcessingStatus = "Indexed" | "Processing" | "Failed";

export type SearchStatusValue = "indexed" | "processing" | "failed";

export type SearchStatusFilter = "All" | SearchStatusValue;

export type SearchClearanceFilter = "All" | ClearanceLevelValue;

export type SearchMatchType = "exact_reference" | "metadata" | "keyword" | "browse";

export type BackendRequestState = "idle" | "loading" | "success" | "error";

export interface SearchDocumentTag {
  name: string;
  score: number;
  colorCode?: string;
}

export interface SearchMatchedPassage {
  chunkId: number;
  sectionTitle?: string;
  pageNumber?: number;
  excerpt: string;
}

/**
 * Normalized document record returned by POST /api/search/documents.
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
  rawClearance: ClearanceLevelValue;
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
  /** Unbounded backend ranking score used for server-side sorting only. */
  relevanceScore?: number;
  matchType: SearchMatchType;
  matchCount: number;
  /** Matched passage returned by backend full-text retrieval, or empty when metadata/browse. */
  excerptSnippet: string;
  /** All matched passages returned on this search result (up to 3 initially). */
  matches: SearchMatchedPassage[];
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
  categoryId: number | null;
  legacyCategoryName: string | null;
  clearance: SearchClearanceFilter;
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
