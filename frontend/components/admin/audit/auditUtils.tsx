"use client";

import React from "react";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import HourglassEmptyRoundedIcon from "@mui/icons-material/HourglassEmptyRounded";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import HistoryToggleOffRoundedIcon from "@mui/icons-material/HistoryToggleOffRounded";
import RemoveCircleOutlineRoundedIcon from "@mui/icons-material/RemoveCircleOutlineRounded";

import type { ProposalStatus } from "@/lib/adminDashboardApi";
import type { DashboardUploadStatus } from "@/lib/dashboardApi";

export type AuditChipColor = "default" | "primary" | "secondary" | "error" | "info" | "success" | "warning";

export interface StatusMeta {
  label: string;
  color: AuditChipColor;
  icon: React.ReactElement;
}

const TIMESTAMP_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

const DATE_ONLY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export function formatAuditTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return TIMESTAMP_FORMATTER.format(parsed);
}

export function formatAuditDateOnly(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.split("T")[0] || iso;
  return DATE_ONLY_FORMATTER.format(parsed);
}

export function getProcessingStatusMeta(status: DashboardUploadStatus): StatusMeta {
  switch (status) {
    case "indexed":
      return {
        label: "Indexed",
        color: "success",
        icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "processing":
      return {
        label: "Processing",
        color: "info",
        icon: <SyncRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "queued":
      return {
        label: "Queued",
        color: "warning",
        icon: <HourglassEmptyRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "failed":
      return {
        label: "Failed",
        color: "error",
        icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "unknown":
    default:
      return {
        label: "Unknown",
        color: "default",
        icon: <HelpOutlineRoundedIcon sx={{ fontSize: 14 }} />,
      };
  }
}

export function getProposalStatusMeta(status: ProposalStatus | null): StatusMeta {
  switch (status) {
    case "accepted":
      return {
        label: "Accepted",
        color: "success",
        icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "edited":
      return {
        label: "Edited",
        color: "info",
        icon: <EditOutlinedIcon sx={{ fontSize: 14 }} />,
      };
    case "pending":
      return {
        label: "Pending Review",
        color: "warning",
        icon: <HourglassEmptyRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "rejected":
      return {
        label: "Rejected",
        color: "error",
        icon: <CancelOutlinedIcon sx={{ fontSize: 14 }} />,
      };
    case "failed":
      return {
        label: "Alon Failed",
        color: "error",
        icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 14 }} />,
      };
    case "superseded":
      return {
        label: "Superseded",
        color: "default",
        icon: <HistoryToggleOffRoundedIcon sx={{ fontSize: 14 }} />,
      };
    default:
      return {
        label: "No Proposal",
        color: "default",
        icon: <RemoveCircleOutlineRoundedIcon sx={{ fontSize: 14 }} />,
      };
  }
}

export function formatUploadTimeSource(source: "version_upload" | "document_created" | null): string {
  if (source === "version_upload") return "Version upload timestamp";
  if (source === "document_created") return "Document creation timestamp (fallback)";
  return "Not recorded";
}
