"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";

import type { RecentIngestion } from "@/lib/adminDashboardApi";
import type { ArchiveProposal } from "@/lib/archiveReviewApi";
import type { ApiDocument } from "@/lib/documentsApi";
import {
  formatAuditDateOnly,
  formatAuditDateTime,
  getDocumentUploaderName,
} from "./useAdminAudit";
import {
  ClearanceBadge,
  ProcessingStatusChip,
  ReviewStatusChip,
} from "./IngestionLedgerSection";

export type AuditInspectTarget =
  | { kind: "ingestion"; record: RecentIngestion }
  | { kind: "decision"; record: ArchiveProposal }
  | { kind: "vault"; record: ApiDocument };

interface AuditRecordDrawerProps {
  target: AuditInspectTarget | null;
  onClose: () => void;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}>
      <Typography variant="caption" sx={{ color: "text.secondary", flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ fontWeight: 600, textAlign: "right", wordBreak: "break-word" }}>
        {value || "—"}
      </Typography>
    </Box>
  );
}

export default function AuditRecordDrawer({ target, onClose }: AuditRecordDrawerProps) {
  const headerTitle = target
    ? target.kind === "ingestion"
      ? target.record.title
      : target.kind === "decision"
        ? target.record.current.title || target.record.file_name
        : target.record.title || "Untitled Document"
    : "";

  const headerSubtitle = target
    ? target.kind === "ingestion"
      ? `Ingestion · Document #${target.record.document_id} · Version #${target.record.version_id}`
      : target.kind === "decision"
        ? `Archive Review Proposal #${target.record.id} · Document #${target.record.document_id}`
        : `Retention Vault · Document #${target.record.id}`
    : "";

  const documentId = target
    ? target.kind === "vault"
      ? target.record.id
      : target.record.document_id
    : null;

  return (
    <Drawer
      anchor="right"
      open={Boolean(target)}
      onClose={onClose}
      aria-label="Audit record details"
      slotProps={{
        paper: {
          sx: {
            width: { xs: "100%", sm: 440 },
            bgcolor: "background.paper",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          },
        },
      }}
    >
      {target && (
        <>
          {/* Header */}
          <Box
            sx={{
              px: 2.5,
              py: 2,
              display: "flex",
              alignItems: "flex-start",
              justifyContent: "space-between",
              gap: 1.5,
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: "background.default",
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.3, wordBreak: "break-word" }}>
                {headerTitle}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.25 }}>
                {headerSubtitle}
              </Typography>
            </Box>

            <Tooltip title="Close details drawer">
              <IconButton
                size="small"
                aria-label="Close audit record details"
                onClick={onClose}
                sx={{ color: "text.secondary", flexShrink: 0 }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>

          {/* Body */}
          <Box sx={{ flex: 1, overflowY: "auto", p: 2.5, display: "flex", flexDirection: "column", gap: 2 }}>
            {target.kind === "ingestion" && (
              <>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <ClearanceBadge level={target.record.clearance_level} />
                  <ProcessingStatusChip status={target.record.processing_status} />
                  <ReviewStatusChip status={target.record.archive_review_status} />
                </Stack>

                <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
                  >
                    Ingestion &amp; Governance Metadata
                  </Typography>
                  <Stack spacing={0.85}>
                    <InfoRow label="Document ID" value={`#${target.record.document_id}`} />
                    <InfoRow label="Version ID" value={`#${target.record.version_id}`} />
                    <InfoRow label="Reference Number" value={target.record.reference_number || "—"} />
                    <InfoRow label="Category" value={target.record.category || "—"} />
                    <InfoRow label="Document Type" value={target.record.document_type || "Unclassified"} />
                    <InfoRow label="Uploader Office" value={target.record.uploader_office || "Unspecified"} />
                    <InfoRow label="Timestamp" value={formatAuditDateTime(target.record.uploaded_at)} />
                    <InfoRow
                      label="Timestamp Source"
                      value={
                        target.record.upload_time_source === "version_upload"
                          ? "Version upload"
                          : target.record.upload_time_source === "document_created"
                            ? "Document record created"
                            : "—"
                      }
                    />
                  </Stack>
                </Paper>

                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <Button
                    size="small"
                    variant="outlined"
                    component={Link}
                    href="/documents"
                    startIcon={<FolderOpenOutlinedIcon sx={{ fontSize: 15 }} />}
                  >
                    Open Document Archive
                  </Button>
                  {target.record.archive_review_status && (
                    <Button
                      size="small"
                      variant="contained"
                      component={Link}
                      href="/archive-review"
                      endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                    >
                      Open Archive Review
                    </Button>
                  )}
                </Stack>
              </>
            )}

            {target.kind === "decision" && (
              <>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <ReviewStatusChip status={target.record.status} />
                  {target.record.needs_human_review && (
                    <Chip
                      size="small"
                      variant="outlined"
                      color="warning"
                      label="Flagged for Human Review"
                      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                    />
                  )}
                </Stack>

                <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
                  >
                    Review Decision Record
                  </Typography>
                  <Stack spacing={0.85}>
                    <InfoRow label="Proposal ID" value={`#${target.record.id}`} />
                    <InfoRow label="Document ID" value={`#${target.record.document_id}`} />
                    <InfoRow label="Version ID" value={`#${target.record.document_version_id}`} />
                    <InfoRow label="File Name" value={target.record.file_name} />
                    <InfoRow label="Document Type" value={target.record.current.document_type || "—"} />
                    <InfoRow label="Department Order" value={target.record.current.department_order || "—"} />
                    <InfoRow
                      label="Shelf Location"
                      value={target.record.current.physical_shelf_location || "—"}
                    />
                    <InfoRow
                      label="Reviewer"
                      value={
                        target.record.reviewed_by_id !== null
                          ? `User ID #${target.record.reviewed_by_id}`
                          : "Awaiting human review"
                      }
                    />
                    <InfoRow label="Created At" value={formatAuditDateTime(target.record.created_at)} />
                    <InfoRow label="Reviewed At" value={formatAuditDateTime(target.record.reviewed_at)} />
                    <InfoRow label="Model" value={target.record.model_name || "—"} />
                  </Stack>
                </Paper>

                {target.record.review_note && (
                  <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 0.5 }}
                    >
                      Reviewer Note
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: "0.82rem", whiteSpace: "pre-wrap" }}>
                      {target.record.review_note}
                    </Typography>
                  </Paper>
                )}

                {target.record.error_message && (
                  <Alert severity="error" sx={{ borderRadius: 1.5, fontSize: "0.78rem" }}>
                    {target.record.error_message}
                  </Alert>
                )}

                <Button
                  size="small"
                  variant="contained"
                  component={Link}
                  href={`/archive-review?proposal=${target.record.id}`}
                  endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                  sx={{ alignSelf: "flex-start" }}
                >
                  Open in Archive Review
                </Button>
              </>
            )}

            {target.kind === "vault" && (
              <>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <ClearanceBadge level={target.record.clearance_level} />
                  <Chip
                    size="small"
                    variant="outlined"
                    color="warning"
                    label="Soft-Deleted (Retention Vault)"
                    sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                  />
                </Stack>

                <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
                  >
                    Retention Vault Record
                  </Typography>
                  <Stack spacing={0.85}>
                    <InfoRow label="Document ID" value={`#${target.record.id}`} />
                    <InfoRow label="Department Order" value={target.record.department_order || "—"} />
                    <InfoRow label="Category" value={target.record.category?.name || "Uncategorized"} />
                    <InfoRow label="Series Date" value={formatAuditDateOnly(target.record.series_years)} />
                    <InfoRow
                      label="Physical Shelf"
                      value={target.record.physical_shelf_location || "—"}
                    />
                    <InfoRow label="Uploaded By" value={getDocumentUploaderName(target.record)} />
                    <InfoRow label="Office" value={target.record.created_by?.office || "—"} />
                    <InfoRow label="Versions Stored" value={String(target.record.versions.length)} />
                    <InfoRow label="Created At" value={formatAuditDateTime(target.record.created_at)} />
                    <InfoRow
                      label="Last Updated"
                      value={formatAuditDateTime(target.record.updated_at)}
                    />
                  </Stack>
                </Paper>

                <Button
                  size="small"
                  variant="outlined"
                  component={Link}
                  href="/documents"
                  startIcon={<FolderOpenOutlinedIcon sx={{ fontSize: 15 }} />}
                  sx={{ alignSelf: "flex-start" }}
                >
                  Manage Restoration in Archive
                </Button>
              </>
            )}

            {/* Temporary Display: Per-Document Access Event History */}
            <Paper
              variant="outlined"
              sx={{
                p: 1.75,
                borderRadius: 1.5,
                borderStyle: "dashed",
                bgcolor: "background.default",
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}
                >
                  Document Access Events
                </Typography>
                <Chip
                  size="small"
                  variant="outlined"
                  icon={<ScheduleOutlinedIcon sx={{ fontSize: 13 }} />}
                  label="Pending Backend API"
                  sx={{ height: 20, fontSize: "0.66rem", fontWeight: 700 }}
                />
              </Stack>
              <Alert severity="info" sx={{ py: 0.25, fontSize: "0.74rem" }}>
                Temporary display: per-document views, downloads, and access denials will populate
                here once <code>GET /api/admin/audit/logs?document_id={documentId ?? "{id}"}</code>{" "}
                is available.
              </Alert>
            </Paper>
          </Box>
        </>
      )}
    </Drawer>
  );
}
