import { api } from "./api";
import { ApiDocument, DocumentCategory, listCategories } from "./documentsApi";
import { apiDocumentToArchive, pickCurrentVersion } from "@/components/documents/documentMapper";
import { ArchiveDocument } from "@/components/documents/types";
import {
  SearchFileTypeFilter,
  SearchProcessingStatus,
  SearchResultItem,
} from "@/components/search/types";

/**
 * Optional fields reserved for when GET /api/documents/search is upgraded to
 * return hybrid semantic retrieval metadata alongside DocumentSchema fields.
 */
export interface ApiSearchDocument extends ApiDocument {
  relevance_score?: number | null;
  matched_snippet?: string | null;
  matched_pages?: number[] | null;
}

function toSearchFileType(ext: string): Exclude<SearchFileTypeFilter, "All"> {
  const normalized = ext.toLowerCase().replace(/^\./, "");
  if (normalized === "pdf") return "pdf";
  if (normalized === "docx" || normalized === "doc") return "docx";
  if (normalized === "xlsx" || normalized === "xls" || normalized === "csv") return "xlsx";
  return "other";
}

function toProcessingStatus(archiveStatus: ArchiveDocument["status"]): SearchProcessingStatus {
  if (archiveStatus === "Indexed" || archiveStatus === "Archived") return "Indexed";
  if (archiveStatus === "Failed") return "Failed";
  return "Processing";
}

export function apiSearchDocumentToResult(doc: ApiSearchDocument): SearchResultItem {
  const archive = apiDocumentToArchive(doc);
  const version = pickCurrentVersion(doc);
  const ext = (archive.fileExtension || version?.file_extension || "").toLowerCase();

  return {
    id: doc.id,
    title: archive.title,
    orderNo: archive.orderNo,
    seriesDate: doc.series_years || "",
    seriesYear: archive.seriesYear,
    category: archive.category,
    clearance: archive.clearance,
    cabinet: archive.cabinet,
    shelf: archive.shelf,
    folder: archive.folder,
    shelfLocation: archive.shelfLocation,
    fileName: archive.fileName || version?.file_name || `document-${doc.id}`,
    fileExtension: ext,
    fileType: toSearchFileType(ext),
    fileSize: archive.fileSize,
    version: archive.version,
    currentVersionId: archive.currentVersionId,
    ingestedDate: archive.ingestedDate,
    processingStatus: toProcessingStatus(archive.status),
    ingestionStage: archive.ingestionStatus,
    relevanceScore:
      typeof doc.relevance_score === "number" ? doc.relevance_score : undefined,
    excerptSnippet: doc.matched_snippet?.trim() || "",
    matchedPages: Array.isArray(doc.matched_pages) ? doc.matched_pages : undefined,
    summary: archive.summary || undefined,
    pageCount: archive.pageCount || undefined,
    tags: doc.document_tag_assignments.map((assignment) => ({
      name: assignment.document_tag.name,
      score: assignment.confidence_score,
      colorCode: assignment.document_tag.color_code,
    })),
    uploadedBy: archive.uploadedBy,
  };
}

export function searchResultToArchiveDocument(item: SearchResultItem): ArchiveDocument {
  return {
    id: item.id,
    title: item.title,
    orderNo: item.orderNo,
    seriesYear: item.seriesYear,
    category: item.category,
    clearance: item.clearance,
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

/**
 * Backend search endpoint enforces `min_length=3` on `q`.
 * For queries of 3+ chars we send `q` to the backend; for empty or 1-2 char queries
 * we omit `q` so the backend returns the user's authorized documents without a 422.
 */
export async function searchBackendDocuments(
  query: string,
  signal?: AbortSignal
): Promise<{ items: SearchResultItem[]; usedServerQuery: boolean }> {
  const trimmed = query.trim();
  const useServerQuery = trimmed.length >= 3;
  const endpoint = useServerQuery
    ? `/documents/search?q=${encodeURIComponent(trimmed)}`
    : "/documents/search";

  const rows = await api.get<ApiSearchDocument[]>(endpoint, { signal });
  return {
    items: rows.map(apiSearchDocumentToResult),
    usedServerQuery: useServerQuery,
  };
}

export async function fetchSearchCategories(signal?: AbortSignal): Promise<DocumentCategory[]> {
  return api.get<DocumentCategory[]>("/categories/list", { signal }).catch(() => listCategories());
}
