import { api, ApiError } from "./api";
import { ClearanceLevelValue } from "./documentsApi";
import {
  deriveIngestionSummary,
  splitShelfLocation,
  toUiClearance,
} from "@/components/documents/documentMapper";
import { ArchiveDocument } from "@/components/documents/types";
import { formatFileSize } from "@/components/documents/useArchivingTask";
import {
  SearchMatchedPassage,
  SearchMatchType,
  SearchProcessingStatus,
  SearchResultItem,
  SearchStatusValue,
  SortOption,
} from "@/components/search/types";

export type ApiSearchFileType = "pdf" | "docx" | "xlsx" | "other";

export interface ApiSearchFilters {
  category_id?: number | null;
  clearance?: ClearanceLevelValue | null;
  cabinet?: string | null;
  file_type?: ApiSearchFileType | null;
  status?: SearchStatusValue | null;
  doc_type?: string | null;
  tag_id?: number | null;
  from_date?: string | null;
  to_date?: string | null;
}

export interface ApiFacetRequest {
  query: string;
  filters: ApiSearchFilters;
}

export interface ApiSearchCriteria extends ApiFacetRequest {
  mode: "keyword";
  sort: SortOption;
  schema_version: 1;
}

/** Lenient read shape returned inside saved searches (tolerates future schema versions). */
export interface ApiSearchCriteriaRead {
  query?: string;
  filters?: ApiSearchFilters;
  mode?: string;
  sort?: string;
  schema_version?: number;
}

export interface ApiSearchRequest extends ApiSearchCriteria {
  page_size: number;
  offset: number;
}

export interface ApiPassage {
  chunk_id: number;
  section_title: string | null;
  page_number: number | null;
  excerpt: string;
}

export interface ApiSearchTag {
  id: number;
  name: string;
  color_code: string | null;
  confidence: number;
}

export interface ApiSearchResult {
  document_id: number;
  version_id: number;
  version_number: number;
  title: string;
  order_no: string | null;
  series_date: string;
  category_id: number;
  category: string;
  clearance: ClearanceLevelValue;
  cabinet: string;
  shelf_location: string | null;
  file_name: string;
  file_extension: string;
  file_size: number;
  file_type: ApiSearchFileType;
  status: SearchStatusValue;
  ingestion_stage: string;
  created_at: string;
  doc_type: string | null;
  match_type: SearchMatchType;
  match_count: number;
  score: number;
  matches: ApiPassage[];
  tags: ApiSearchTag[];
}

export interface ApiFacetOption {
  value: string;
  label: string;
  count: number;
}

export interface ApiFacetResponse {
  total: number;
  facets: Record<string, ApiFacetOption[]>;
}

export interface ApiSearchResponse extends ApiFacetResponse {
  results: ApiSearchResult[];
  next_offset: number | null;
  has_more: boolean;
  effective_mode: "keyword";
}

export interface ApiSavedSearch {
  id: number;
  name: string;
  criteria: ApiSearchCriteriaRead;
  created_at: string;
}

export interface ApiMatchesRequest {
  query: string;
  version_id: number;
  page_size?: number;
  offset?: number;
}

export interface ApiMatchesResponse {
  matches: ApiPassage[];
  next_offset: number | null;
  has_more: boolean;
}

/**
 * Normalizes raw OCR/layout artifacts in search excerpts for display only
 * (strips low-confidence `[?...]` wrappers and softens `|` column separators).
 */
export function formatSearchExcerpt(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";

  return trimmed
    .replace(/\[\?([^\]\n]+?)\??\]/g, "$1")
    .replace(/:\s*\|\s*/g, ": ")
    .replace(/\s*\|\s*/g, " · ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[\s·|]+|[\s·|]+$/g, "")
    .trim();
}

export function apiPassageToMatchedPassage(passage: ApiPassage): SearchMatchedPassage {
  return {
    chunkId: passage.chunk_id,
    sectionTitle: passage.section_title?.trim() || undefined,
    pageNumber: typeof passage.page_number === "number" ? passage.page_number : undefined,
    excerpt: (passage.excerpt ?? "").trim(),
  };
}

function toProcessingStatus(status: SearchStatusValue): SearchProcessingStatus {
  if (status === "indexed") return "Indexed";
  if (status === "failed") return "Failed";
  return "Processing";
}

export function apiSearchResultToItem(r: ApiSearchResult): SearchResultItem {
  const split = splitShelfLocation(r.shelf_location);
  const processingStatus = toProcessingStatus(r.status);
  const ingestionStage = r.ingestion_stage ?? r.status;
  const passages = Array.isArray(r.matches) ? r.matches : [];
  const mappedMatches = passages
    .map(apiPassageToMatchedPassage)
    .filter((passage) => Boolean(passage.excerpt));
  const matchedPagesSet = new Set<number>();
  for (const passage of mappedMatches) {
    if (typeof passage.pageNumber === "number") {
      matchedPagesSet.add(passage.pageNumber);
    }
  }
  const matchedPages = Array.from(matchedPagesSet).sort((a, b) => a - b);

  return {
    id: r.document_id,
    title: r.title || r.file_name || `Document #${r.document_id}`,
    orderNo: r.order_no || "",
    seriesDate: r.series_date || "",
    seriesYear: Number((r.series_date || "").slice(0, 4)) || "",
    category: r.category || "Uncategorized",
    clearance: toUiClearance(r.clearance),
    rawClearance: r.clearance,
    cabinet: r.cabinet || split.cabinet,
    shelf: split.shelf,
    folder: split.folder,
    shelfLocation: r.shelf_location || "",
    fileName: r.file_name || `document-${r.document_id}`,
    fileExtension: (r.file_extension || "").toLowerCase(),
    fileType: r.file_type,
    fileSize: formatFileSize(r.file_size ?? 0),
    version: `v${r.version_number ?? 1}.0`,
    currentVersionId: r.version_id,
    // Backend stores naive timestamps; slice date portion without UTC conversion.
    ingestedDate: (r.created_at || "").split("T")[0],
    processingStatus,
    ingestionStage,
    relevanceScore: typeof r.score === "number" ? r.score : 0,
    matchType: r.match_type ?? "browse",
    matchCount: typeof r.match_count === "number" ? r.match_count : 0,
    excerptSnippet: mappedMatches[0]?.excerpt ?? "",
    matches: mappedMatches,
    matchedPages: matchedPages.length > 0 ? matchedPages : undefined,
    summary: deriveIngestionSummary(processingStatus, ingestionStage) || undefined,
    tags: (r.tags ?? []).map((t) => ({
      name: t.name,
      score: t.confidence,
      colorCode: t.color_code ?? undefined,
    })),
    uploadedBy: undefined,
  };
}

export function searchResultToArchiveDocument(item: SearchResultItem): ArchiveDocument {
  return {
    id: item.id,
    title: item.title,
    orderNo: item.orderNo,
    seriesYear: item.seriesYear,
    category: item.category,
    clearance: toUiClearance(item.rawClearance),
    cabinet: item.cabinet,
    shelf: item.shelf,
    folder: item.folder,
    shelfLocation: item.shelfLocation,
    ocrAccuracy: 0,
    fileSize: item.fileSize,
    pageCount: item.pageCount || 0,
    fileType: item.fileType === "other" ? "pdf" : item.fileType,
    fileName: item.fileName,
    fileExtension: item.fileExtension,
    version: item.version,
    currentVersionId: item.currentVersionId,
    ingestedDate: item.ingestedDate,
    status: item.processingStatus,
    ingestionStatus: item.ingestionStage,
    tags: item.tags.map((t) => ({ name: t.name, score: t.score })),
    summary: item.summary || item.excerptSnippet || "",
    uploadedBy: item.uploadedBy,
  };
}

interface FastApiValidationIssue {
  msg?: unknown;
}

export function searchErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return "Your session has expired. Please sign in again.";
    }
    if (err.status === 403) {
      return "You do not have permission to search these records.";
    }
    if (err.status === 422) {
      const detail = (err.data as { detail?: unknown } | null)?.detail;
      if (Array.isArray(detail)) {
        const messages = detail
          .map((item) => {
            if (typeof item === "string") return item;
            const msg = (item as FastApiValidationIssue | null)?.msg;
            return typeof msg === "string" ? msg.replace(/^Value error,\s*/i, "") : "";
          })
          .filter(Boolean);
        if (messages.length > 0) {
          return messages.join("; ");
        }
      } else if (typeof detail === "string" && detail.trim()) {
        return detail;
      }
      return "Invalid search parameters. Adjust your search or filters and try again.";
    }
    if (err.status === 409) {
      return typeof err.message === "string" && err.message.trim()
        ? err.message
        : "This request conflicts with an existing record.";
    }
    return typeof err.message === "string" && err.message.trim()
      ? err.message
      : `Search request failed (${err.status}).`;
  }
  return "Unable to reach the archive search service. Please check your connection and try again.";
}

export async function searchDocuments(
  req: ApiSearchRequest,
  signal?: AbortSignal
): Promise<ApiSearchResponse> {
  return api.post<ApiSearchResponse>("/search/documents", req, { signal });
}

export async function fetchSearchFacets(
  req: ApiFacetRequest,
  signal?: AbortSignal
): Promise<ApiFacetResponse> {
  return api.post<ApiFacetResponse>("/search/facets", req, { signal });
}

export async function fetchDocumentMatches(
  documentId: number,
  req: ApiMatchesRequest,
  signal?: AbortSignal
): Promise<ApiMatchesResponse> {
  return api.post<ApiMatchesResponse>(`/search/documents/${documentId}/matches`, req, { signal });
}

export async function listSavedSearches(signal?: AbortSignal): Promise<ApiSavedSearch[]> {
  return api.get<ApiSavedSearch[]>("/search/saved?limit=100&offset=0", { signal });
}

export async function createSavedSearch(payload: {
  name: string;
  criteria: ApiSearchCriteria;
}): Promise<ApiSavedSearch> {
  return api.post<ApiSavedSearch>("/search/saved", payload);
}

export async function renameSavedSearch(id: number, name: string): Promise<ApiSavedSearch> {
  return api.patch<ApiSavedSearch>(`/search/saved/${id}`, { name });
}

export async function updateSavedSearchCriteria(
  id: number,
  criteria: ApiSearchCriteria
): Promise<ApiSavedSearch> {
  return api.patch<ApiSavedSearch>(`/search/saved/${id}`, { criteria });
}

export async function deleteSavedSearch(id: number): Promise<void> {
  await api.delete<void>(`/search/saved/${id}`);
}
