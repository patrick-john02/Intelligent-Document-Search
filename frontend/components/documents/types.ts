import type { ClearanceLevelValue } from "@/lib/documentsApi";

export type DocumentFileType = "pdf" | "xlsx" | "docx" | "image" | "other";

export type BackendClearanceLabel =
  | "Public"
  | "Internal"
  | "Confidential"
  | "Secret"
  | "Top Secret";

// Includes "Restricted" for backwards compatibility with legacy bookmark types
export type DocumentClearance = BackendClearanceLabel | "Restricted";
export type DocumentClearanceFilterOption = "All" | BackendClearanceLabel;

export interface ArchiveDocumentVersionSummary {
  id: number;
  versionNumber: number;
  fileName: string;
  fileExtension: string;
  fileSize: string;
  status: string;
  isCurrent: boolean;
  uploadedAt?: string;
  uploadedByName?: string;
}

export interface ArchiveDocument {
  id: string | number;
  title: string;
  orderNo: string;
  seriesYear: number | string;
  category: string;
  clearance: DocumentClearance;
  rawClearance?: ClearanceLevelValue;
  cabinet: string;
  shelf: string;
  folder: string;
  folderId?: string;
  shelfLocation: string;
  ocrAccuracy: number; // 0 when not returned by backend
  fileSize: string;
  pageCount: number;
  fileType: DocumentFileType;
  fileName?: string;
  version: string;
  ingestedDate: string; // ISO date format YYYY-MM-DD
  updatedAt?: string;
  status: "Indexed" | "Processing" | "Archived" | "Failed";
  // Set for documents loaded from the backend (GET /api/documents/all)
  currentVersionId?: number;
  fileExtension?: string; // real extension, e.g. "png"
  ingestionStatus?: string; // raw document_version.status from the pipeline
  docType?: string | null;
  classificationStatus?: string | null;
  needsTextReview?: boolean;
  textVerified?: boolean;
  versions?: ArchiveDocumentVersionSummary[];
  tags: { name: string; score: number }[];
  summary: string;
  uploadedBy?: {
    username?: string;
    name: string;
    division: string;
    office?: string;
    position?: string;
    avatar?: string;
  };
  executiveBrief?: {
    statutoryMandate: string;
    targetEntities: string;
    archivalDisposition: string;
  };
  // Soft Delete Lifecycle
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
  deletionReason?: string;
}

export type DocumentSortOption =
  | "date-desc"
  | "date-asc"
  | "title-asc"
  | "title-desc"
  | "order-asc"
  | "size-desc"
  | "type";

export interface ArchiveFolder {
  id: string;
  name: string;
  parentId: string | null;
  color?: string;
  iconBg?: string;
  createdAt?: string;
  // Soft Delete Lifecycle
  isDeleted?: boolean;
  deletedAt?: string;
  deletedBy?: string;
}

// Snackbar feedback. Severity is explicit so the UI never guesses it from the message text.
export type NoticeSeverity = "success" | "error" | "info";

export interface Notice {
  message: string;
  severity: NoticeSeverity;
}
