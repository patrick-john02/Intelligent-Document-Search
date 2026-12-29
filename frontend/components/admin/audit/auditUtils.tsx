"use client";

import React from "react";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import HistoryToggleOffRoundedIcon from "@mui/icons-material/HistoryToggleOffRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import RemoveCircleOutlineRoundedIcon from "@mui/icons-material/RemoveCircleOutlineRounded";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";

import type {
  ClearanceLevel,
  ProposalStatus,
  UploadTimeSource,
} from "@/lib/adminDashboardApi";
import type { DashboardUploadStatus } from "@/lib/dashboardApi";
import type { ApiDocument } from "@/lib/documentsApi";

export type AuditChipColor =
  | "default"
  | "primary"
  | "secondary"
  | "error"
  | "info"
  | "success"
  | "warning";

export interface StatusMeta {
  label: string;
  color: AuditChipColor;
  icon: React.ReactElement;
}

export const CLEARANCE_LABELS: Record<ClearanceLevel, string> = {
  public: "Public",
  internal: "Internal",
  confidential: "Confidential",
  secret: "Secret",
  top_secret: "Top Secret",
};

export const CLEARANCE_COLORS: Record<
  ClearanceLevel,
  "default" | "info" | "warning" | "error" | "secondary"
> = {
  public: "default",
  internal: "info",
  confidential: "warning",
  secret: "secondary",
  top_secret: "error",
};

export const PROCESSING_STATUS_LABELS: Record<DashboardUploadStatus, string> = {
  queued: "Queued",
  processing: "Processing",
  indexed: "Indexed",
  failed: "Failed",
  unknown: "Unknown",
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: "Pending Review",
  accepted: "Accepted",
  edited: "Accepted (Edited)",
  rejected: "Rejected",
  failed: "Failed",
  superseded: "Superseded",
};

const REPORTING_TIMEZONE = "Asia/Manila";
const HAS_TIMEZONE_SUFFIX = /(?:Z|[+-]\d{2}:?\d{2})$/i;
const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: REPORTING_TIMEZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const DATE_ONLY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: REPORTING_TIMEZONE,
  month: "short",
  day: "numeric",
  year: "numeric",
});

/**
 * Backend stores naive Asia/Manila datetimes for DocumentModel/ArchiveProposal
 * and timezone-aware timestamps for DocumentVersion.uploaded_at.
 * Normalize naive datetime strings with +08:00 so audit timestamps stay consistent
 * with backend reporting regardless of viewer browser timezone.
 */
function parseBackendDate(iso: string): Date | null {
  const trimmed = iso.trim();
  if (!trimmed) return null;
  const normalized = DATE_ONLY_PATTERN.test(trimmed)
    ? `${trimmed}T00:00:00+08:00`
    : HAS_TIMEZONE_SUFFIX.test(trimmed)
      ? trimmed
      : `${trimmed.replace(" ", "T")}+08:00`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatAuditDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = parseBackendDate(iso);
  if (!parsed) return iso;
  return TIMESTAMP_FORMATTER.format(parsed);
}

export function formatAuditDateOnly(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = parseBackendDate(iso);
  if (!parsed) return iso.split("T")[0] || iso;
  return DATE_ONLY_FORMATTER.format(parsed);
}

export function getDocumentUploaderName(doc: ApiDocument): string {
  const creator = doc.created_by;
  if (!creator) return "Unknown uploader";
  const fullName = [creator.first_name, creator.last_name].filter(Boolean).join(" ").trim();
  return fullName || creator.username || "Unknown uploader";
}

export function getClearanceMeta(level: ClearanceLevel): StatusMeta {
  const icon =
    level === "public" ? (
      <PublicOutlinedIcon sx={{ fontSize: 13 }} />
    ) : level === "internal" ? (
      <ShieldOutlinedIcon sx={{ fontSize: 13 }} />
    ) : (
      <LockOutlinedIcon sx={{ fontSize: 13 }} />
    );

  return {
    label: CLEARANCE_LABELS[level],
    color: CLEARANCE_COLORS[level],
    icon,
  };
}

export function getProcessingStatusMeta(status: DashboardUploadStatus): StatusMeta {
  switch (status) {
    case "indexed":
      return {
        label: PROCESSING_STATUS_LABELS.indexed,
        color: "success",
        icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "processing":
      return {
        label: PROCESSING_STATUS_LABELS.processing,
        color: "info",
        icon: <SyncRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "queued":
      return {
        label: PROCESSING_STATUS_LABELS.queued,
        color: "warning",
        icon: <HourglassTopRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "failed":
      return {
        label: PROCESSING_STATUS_LABELS.failed,
        color: "error",
        icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "unknown":
    default:
      return {
        label: PROCESSING_STATUS_LABELS.unknown,
        color: "default",
        icon: <HelpOutlineRoundedIcon sx={{ fontSize: 13 }} />,
      };
  }
}

export function getProposalStatusMeta(status: ProposalStatus | null): StatusMeta {
  switch (status) {
    case "accepted":
      return {
        label: PROPOSAL_STATUS_LABELS.accepted,
        color: "success",
        icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "edited":
      return {
        label: PROPOSAL_STATUS_LABELS.edited,
        color: "info",
        icon: <EditOutlinedIcon sx={{ fontSize: 13 }} />,
      };
    case "pending":
      return {
        label: PROPOSAL_STATUS_LABELS.pending,
        color: "warning",
        icon: <HourglassTopRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "rejected":
      return {
        label: PROPOSAL_STATUS_LABELS.rejected,
        color: "error",
        icon: <CancelOutlinedIcon sx={{ fontSize: 13 }} />,
      };
    case "failed":
      return {
        label: PROPOSAL_STATUS_LABELS.failed,
        color: "error",
        icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 13 }} />,
      };
    case "superseded":
      return {
        label: PROPOSAL_STATUS_LABELS.superseded,
        color: "default",
        icon: <HistoryToggleOffRoundedIcon sx={{ fontSize: 13 }} />,
      };
    default:
      return {
        label: "Not queued",
        color: "default",
        icon: <RemoveCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />,
      };
  }
}

export function formatUploadTimeSource(source: UploadTimeSource | null): string {
  if (source === "version_upload") return "Version upload";
  if (source === "document_created") return "Document record created";
  return "—";
}
