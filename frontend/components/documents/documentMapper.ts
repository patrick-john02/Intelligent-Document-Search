import { ApiDocument, ApiDocumentVersion, ClearanceLevelValue } from "@/lib/documentsApi";
import {
  ArchiveDocument,
  ArchiveDocumentVersionSummary,
  BackendClearanceLabel,
  DocumentFileType,
} from "./types";
import { formatFileSize } from "./useArchivingTask";

const UI_CLEARANCE: Record<ClearanceLevelValue, BackendClearanceLabel> = {
  public: "Public",
  internal: "Internal",
  confidential: "Confidential",
  secret: "Secret",
  top_secret: "Top Secret",
};

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "tiff", "bmp", "gif"]);

export function toUiClearance(level: ClearanceLevelValue): BackendClearanceLabel {
  return UI_CLEARANCE[level] ?? "Public";
}

export function deriveIngestionSummary(
  status: ArchiveDocument["status"],
  rawStage: string | undefined
): string {
  if (status === "Failed") {
    return `Ingestion failed: ${(rawStage || "").replace(/^failed:\s*/i, "")}`;
  }
  if (status === "Processing") {
    return `Ingestion in progress (${rawStage || "uploaded"}).`;
  }
  return "";
}

// Current version if flagged, otherwise the highest version number
export function pickCurrentVersion(doc: ApiDocument): ApiDocumentVersion | undefined {
  return (
    doc.versions.find((v) => v.is_current) ??
    [...doc.versions].sort((a, b) => b.version_number - a.version_number)[0]
  );
}

// Pipeline status -> UI badge
function toUiStatus(versionStatus: string | undefined): ArchiveDocument["status"] {
  const s = (versionStatus || "").toLowerCase();
  if (s === "indexed") return "Indexed";
  if (s.startsWith("failed")) return "Failed";
  return "Processing"; // uploaded, extracting, classifying, chunking, embedding...
}

export function toDocumentFileType(ext: string): DocumentFileType {
  const normalized = ext.toLowerCase();
  if (normalized === "pdf") return "pdf";
  if (normalized === "xlsx" || normalized === "xls" || normalized === "csv") return "xlsx";
  if (normalized === "docx" || normalized === "doc") return "docx";
  if (IMAGE_EXTENSIONS.has(normalized)) return "image";
  return "other";
}

// "Cabinet A • Shelf 1 • Binder 01" -> ["Cabinet A", "Shelf 1", "Binder 01"]
export function splitShelfLocation(location: string | null) {
  const parts = (location || "").split("•").map((p) => p.trim());
  return { cabinet: parts[0] || "", shelf: parts[1] || "", folder: parts[2] || "" };
}

function fullName(u: ApiDocument["created_by"]): string {
  if (!u) return "Unknown";
  return [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username;
}

function toVersionSummaries(versions: ApiDocumentVersion[]): ArchiveDocumentVersionSummary[] {
  return [...versions]
    .sort((a, b) => b.version_number - a.version_number)
    .map((v) => ({
      id: v.id,
      versionNumber: v.version_number,
      fileName: v.file_name,
      fileExtension: (v.file_extension || v.file_name.split(".").pop() || "").toLowerCase(),
      fileSize: formatFileSize(v.file_size),
      status: v.status,
      isCurrent: v.is_current,
      uploadedAt: v.uploaded_at ?? undefined,
      uploadedByName: v.uploaded_by ? fullName(v.uploaded_by) : undefined,
    }));
}

export function apiDocumentToArchive(doc: ApiDocument): ArchiveDocument {
  return apiDocumentVersionToArchive(doc, pickCurrentVersion(doc));
}

export function apiDocumentVersionToArchive(
  doc: ApiDocument,
  version: ApiDocumentVersion | undefined
): ArchiveDocument {
  const ext = (version?.file_extension || version?.file_name.split(".").pop() || "").toLowerCase();
  const { cabinet, shelf, folder } = splitShelfLocation(doc.physical_shelf_location);
  const status = toUiStatus(version?.status);
  const updatedDate = (doc.updated_at || "").split("T")[0] || undefined;

  return {
    id: doc.id,
    title: doc.title || version?.file_name || `Document #${doc.id}`,
    orderNo: doc.department_order || "",
    seriesYear: Number((doc.series_years || "").slice(0, 4)) || "",
    category: doc.category?.name || "Uncategorized",
    clearance: toUiClearance(doc.clearance_level),
    rawClearance: doc.clearance_level,
    cabinet,
    shelf,
    folder,
    shelfLocation: doc.physical_shelf_location || "",
    ocrAccuracy:
      typeof version?.ocr_accuracy_score === "number"
        ? Math.round(version.ocr_accuracy_score * 10) / 10
        : 0,
    fileSize: version ? formatFileSize(version.file_size) : "0 Bytes",
    pageCount: 0, // populated if serialized by backend
    fileType: toDocumentFileType(ext),
    fileName: version?.file_name,
    version: version ? `v${version.version_number}.0` : "v1.0",
    ingestedDate: (doc.created_at || "").split("T")[0],
    updatedAt: updatedDate,
    status,
    tags: doc.document_tag_assignments.map((t) => ({
      name: t.document_tag.name,
      score: t.confidence_score,
    })),
    summary: deriveIngestionSummary(status, version?.status),
    uploadedBy: {
      username: doc.created_by?.username,
      name: fullName(doc.created_by),
      division: doc.created_by?.division || doc.created_by?.office || "",
      office: doc.created_by?.office || "",
      position: doc.created_by?.position,
    },
    currentVersionId: version?.id,
    fileExtension: ext,
    ingestionStatus: version?.status,
    docType: version?.doc_type ?? null,
    classificationStatus: version?.classification_status ?? null,
    needsTextReview: version?.needs_text_review,
    textVerified: version?.text_verified,
    versions: toVersionSummaries(doc.versions),
    isDeleted: doc.is_deleted, // server is the source of truth for soft-delete
    deletedAt: doc.is_deleted ? updatedDate : undefined,
  };
}
