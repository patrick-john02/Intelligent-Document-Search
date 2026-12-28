import React from "react";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import { DocumentClearance, DocumentFileType } from "./types";

// Custom MIME type keeps internal document drags separate from OS file drops ("Files").
export const DOCUMENT_DRAG_MIME = "application/x-archive-document-id";

const PLACEHOLDER_ORDER_VALUES = new Set([
  "auto_extract",
  "pending_extraction",
  "pending review",
  "unassigned",
]);

const INLINE_IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "bmp", "gif"]);

export function isPlaceholderOrderNo(orderNo?: string | null): boolean {
  const normalized = (orderNo ?? "").trim().toLowerCase();
  return !normalized || PLACEHOLDER_ORDER_VALUES.has(normalized);
}

export function formatOrderNo(orderNo?: string | null, fallback = ""): string {
  return isPlaceholderOrderNo(orderNo) ? fallback : (orderNo ?? "").trim();
}

export function isInlineImageExtension(ext?: string | null): boolean {
  return INLINE_IMAGE_EXTENSIONS.has((ext ?? "").toLowerCase());
}

export function canPreviewInline(ext?: string | null): boolean {
  const normalized = (ext ?? "").toLowerCase();
  return normalized === "pdf" || INLINE_IMAGE_EXTENSIONS.has(normalized);
}

export function formatFileFormatLabel(fileExtension?: string | null, fileType?: DocumentFileType): string {
  const ext = (fileExtension || "").toLowerCase();
  switch (ext) {
    case "pdf":
      return "PDF Document (.pdf)";
    case "docx":
      return "Word Document (.docx)";
    case "doc":
      return "Word Document (.doc)";
    case "xlsx":
      return "Excel Spreadsheet (.xlsx)";
    case "xls":
      return "Excel Spreadsheet (.xls)";
    case "csv":
      return "CSV Spreadsheet (.csv)";
    case "txt":
      return "Plain Text (.txt)";
    case "ppt":
    case "pptx":
      return `Presentation (.${ext})`;
    case "png":
    case "jpg":
    case "jpeg":
    case "webp":
    case "tiff":
    case "bmp":
    case "gif":
      return `Image (.${ext})`;
    default:
      if (ext) return `File (.${ext})`;
      if (fileType === "xlsx") return "Excel Spreadsheet (.xlsx)";
      if (fileType === "docx") return "Word Document (.docx)";
      return "PDF Document (.pdf)";
  }
}

export function parseSizeInBytes(sizeStr: string): number {
  const match = sizeStr.match(/([\d.]+)\s*(MB|KB|GB|Bytes)/i);
  if (!match) return 0;
  const num = parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (unit === "GB") return num * 1024 * 1024 * 1024;
  if (unit === "MB") return num * 1024 * 1024;
  if (unit === "KB") return num * 1024;
  return num;
}

export function getClearanceChipColor(
  clearance: DocumentClearance
): "success" | "info" | "warning" | "error" {
  switch (clearance) {
    case "Public":
      return "success";
    case "Internal":
      return "info";
    case "Confidential":
    case "Restricted":
      return "warning";
    case "Secret":
    case "Top Secret":
      return "error";
    default:
      return "info";
  }
}

export function getFileTypeBadge(fileType: DocumentFileType, fileExtension?: string) {
  const ext = (fileExtension || "").toLowerCase();

  if (fileType === "image" || INLINE_IMAGE_EXTENSIONS.has(ext) || ext === "tiff") {
    return {
      label: ext ? ext.toUpperCase() : "Image",
      extension: ext ? `.${ext}` : ".png",
      paletteKey: "secondary" as const,
      icon: <ImageOutlinedIcon sx={{ fontSize: 20, color: "secondary.main" }} />,
    };
  }

  if (fileType === "other" || ext === "txt" || ext === "ppt" || ext === "pptx") {
    return {
      label: ext ? ext.toUpperCase() : "File",
      extension: ext ? `.${ext}` : "",
      paletteKey: "primary" as const,
      icon: <InsertDriveFileOutlinedIcon sx={{ fontSize: 20, color: "text.secondary" }} />,
    };
  }

  switch (fileType) {
    case "xlsx":
      return {
        label: ext === "csv" ? "CSV" : "Excel",
        extension: ext ? `.${ext}` : ".xlsx",
        paletteKey: "success" as const,
        icon: <TableChartRoundedIcon sx={{ fontSize: 20, color: "success.main" }} />,
      };
    case "docx":
      return {
        label: "Word",
        extension: ext ? `.${ext}` : ".docx",
        paletteKey: "info" as const,
        icon: <ArticleRoundedIcon sx={{ fontSize: 20, color: "info.main" }} />,
      };
    case "pdf":
    default:
      return {
        label: "PDF",
        extension: ext ? `.${ext}` : ".pdf",
        paletteKey: "error" as const,
        icon: <PictureAsPdfRoundedIcon sx={{ fontSize: 20, color: "error.main" }} />,
      };
  }
}

export function getInitials(name?: string): string {
  if (!name) return "DOC";
  return name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
