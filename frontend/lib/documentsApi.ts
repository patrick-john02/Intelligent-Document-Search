import { api, API_SOURCE, ApiError, authorizedFetch } from "./api";

// Matches ClearanceLevel enum in api/models/enums/docs.py
export type ClearanceLevelValue = "public" | "internal" | "confidential" | "secret" | "top_secret";

export const CLEARANCE_OPTIONS: { value: ClearanceLevelValue; label: string }[] = [
  { value: "public", label: "Public" },
  { value: "internal", label: "Internal" },
  { value: "confidential", label: "Confidential" },
  { value: "secret", label: "Secret" },
  { value: "top_secret", label: "Top Secret" },
];

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MiB (matches backend MAX_UPLOAD_BYTES)

export const ALLOWED_UPLOAD_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "ppt",
  "xlsx",
  "xls",
  "txt",
  "csv",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "tiff",
  "bmp",
] as const;

export const UPLOAD_ACCEPT_ATTRIBUTE = ALLOWED_UPLOAD_EXTENSIONS.map((ext) => `.${ext}`).join(",");

export interface DocumentCategory {
  id: number;
  name: string;
  created_at: string;
}

export interface UploadMetadata {
  title: string;
  departmentOrder: string;
  seriesDate: string; // YYYY-MM-DD
  physicalShelfLocation: string;
  categoryId: number;
  clearanceLevel: ClearanceLevelValue;
}

// Matches DocumentUploadResponseSchema
export interface UploadedDocument {
  id: number;
  filename: string;
  checksum: string;
  status: string;
  version_id: number | null;
}

export const listCategories = () => api.get<DocumentCategory[]>("/categories/list");

// POST /api/categories/create (Form param: name; requires MANAGE_CATEGORIES)
export const createCategory = (name: string) => {
  const form = new FormData();
  form.append("name", name.trim());
  return api.post<DocumentCategory>("/categories/create", form);
};

// PATCH /api/categories/{id}/update (Form param: name; requires MANAGE_CATEGORIES)
export const updateCategory = (categoryId: number, name: string) => {
  const form = new FormData();
  form.append("name", name.trim());
  return api.patch<DocumentCategory>(`/categories/${categoryId}/update`, form);
};

// PATCH /api/categories/{id}/delete (204 No Content; 409 if category is in use)
export const deleteCategory = (categoryId: number) =>
  api.patch<void>(`/categories/${categoryId}/delete`);

// POST /api/documents/upload (multipart form; field names must match the FastAPI Form(...) params)
export const uploadDocument = (file: File, meta: UploadMetadata) => {
  const form = new FormData();
  form.append("file", file);
  form.append("title", meta.title);
  form.append("department_order", meta.departmentOrder);
  form.append("series_years", meta.seriesDate);
  form.append("physical_shelf_locations", meta.physicalShelfLocation);
  form.append("document_category_id", String(meta.categoryId));
  form.append("clearance_level", meta.clearanceLevel);
  return api.post<UploadedDocument>("/documents/upload", form);
};

// ---------- Document list / detail / download ----------

// Matches CreatedBySchema
export interface ApiUser {
  username: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  position: string;
  office: string;
  division: string;
}

// Matches DocumentVersionSchema (storage_path intentionally omitted per D13)
export interface ApiDocumentVersion {
  id: number;
  document_id: number;
  file_name: string;
  file_extension: string;
  file_size: number;
  version_number: number;
  status: string; // uploaded | extracting | classifying | chunking | embedding | indexed | failed: ...
  is_current: boolean;
  uploaded_by: ApiUser | null;
  // Optional metadata exposed when serialized by backend
  uploaded_at?: string | null;
  ocr_accuracy_score?: number | null;
  doc_type?: string | null;
  classification_status?: string | null;
  classification_confidence?: number | null;
  needs_text_review?: boolean;
  text_verified?: boolean;
}

// Matches DocumentSchema
export interface ApiDocument {
  id: number;
  title: string | null;
  department_order: string | null;
  series_years: string; // YYYY-MM-DD
  physical_shelf_location: string | null;
  versions: ApiDocumentVersion[];
  status: { name: string } | null;
  is_deleted: boolean;
  document_tag_assignments: {
    confidence_score: number;
    document_tag: { name: string; color_code: string };
  }[];
  category: { name: string } | null;
  created_by: ApiUser | null;
  clearance_level: ClearanceLevelValue;
  created_at: string;
  updated_at: string | null;
}

export const getAllDocuments = () => api.get<ApiDocument[]>("/documents/all");

export const getDocument = (documentId: number, signal?: AbortSignal) =>
  api.get<ApiDocument>(`/documents/${documentId}`, { signal });

// Matches DocumentUpdateSchema in api/schema/document_schema.py
export interface DocumentUpdatePayload {
  title?: string;
  department_order?: string;
  physical_shelf_location?: string;
  document_status_id?: number | null;
  document_category_id?: number;
  clearance_level?: ClearanceLevelValue;
}

// PATCH /api/documents/{id}/update: owner or WRITE_DOCUMENTS within clearance scope
export const updateDocument = (documentId: number, payload: DocumentUpdatePayload) =>
  api.patch<DocumentUpdatePayload>(`/documents/${documentId}/update`, payload);

// ---------- Soft delete / Retention Vault ----------

// Matches DocumentDeleteSchema
export interface DocumentMutationResult {
  message: string;
  id: number;
}

// GET /api/documents/deleted-records (all deleted docs for admins, own docs otherwise)
export const getDeletedDocuments = () => api.get<ApiDocument[]>("/documents/deleted-records");

// DELETE /api/documents/{id}/delete: soft-deletes (sets is_deleted); owner or admin only
export const deleteDocument = (documentId: number) =>
  api.delete<DocumentMutationResult>(`/documents/${documentId}/delete`);

// POST /api/documents/{id}/deleted-records?title=...: restores a soft-deleted document
export const restoreDocument = (documentId: number, title: string) =>
  api.post<DocumentMutationResult>(
    `/documents/${documentId}/deleted-records?title=${encodeURIComponent(title)}`
  );

// The download endpoint returns a file (not JSON) and needs the auth header,
// so it can't be a plain <a href>. Fetch it as a Blob instead.
export async function downloadDocumentVersion(versionId: number): Promise<Blob> {
  const response = await authorizedFetch(`${API_SOURCE}/documents/version/${versionId}/download`);

  if (!response.ok) {
    let message = response.statusText || "Download failed";
    try {
      const data = await response.json();
      message = data.detail || message;
    } catch {
      /* body was not JSON */
    }
    throw new ApiError(response.status, message);
  }
  return response.blob();
}

// Triggers a browser "save file" for a Blob
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
