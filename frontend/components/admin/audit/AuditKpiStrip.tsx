"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import RuleFolderOutlinedIcon from "@mui/icons-material/RuleFolderOutlined";
import VerifiedOutlinedIcon from "@mui/icons-material/VerifiedOutlined";

import type {
  ClassificationQuality,
  RecentIngestion,
  ReviewSummary,
} from "@/lib/adminDashboardApi";
import type { ArchiveDocument } from "@/components/documents/types";
import type { AuditSectionState } from "./useAdminAudit";

interface AuditKpiStripProps {
  reviewSummary: AuditSectionState<ReviewSummary | null>;
  classificationQuality: AuditSectionState<ClassificationQuality | null>;
  recentIngestions: AuditSectionState<RecentIngestion[]>;
  retentionVault: AuditSectionState<ArchiveDocument[]>;
}

interface KpiCardSpec {
  label: string;
  value: string;
  caption: string;
  isLoading: boolean;
  hasError: boolean;
  paletteKey: "warning" | "success" | "info" | "error" | "primary";
  icon: React.ReactElement;
}

export default function AuditKpiStrip({
  reviewSummary,
  classificationQuality,
  recentIngestions,
  retentionVault,
}: AuditKpiStripProps) {
  const rs = reviewSummary.data;
  const cq = classificationQuality.data;
  const ingestions = recentIngestions.data;
  const activeCount = ingestions.filter(
    (item) => item.processing_status === "queued" || item.processing_status === "processing"
  ).length;
  const failedCount = ingestions.filter((item) => item.processing_status === "failed").length;

  const agreementDisplay =
    cq && cq.agreement_percent !== null ? `${Math.round(cq.agreement_percent)}%` : "No data";

  const cards: KpiCardSpec[] = [
    {
      label: "Needs Attention",
      value: rs ? String(rs.total_needing_attention) : "—",
      caption: reviewSummary.error
        ? "Summary unavailable"
        : rs
          ? `${rs.pending_archive_review} archive · ${rs.failed_archiving} failed · ${rs.classification_review + rs.text_review} verify`
          : "Pending compliance actions",
      isLoading: reviewSummary.isLoading,
      hasError: Boolean(reviewSummary.error),
      paletteKey: rs && rs.total_needing_attention > 0 ? "warning" : "success",
      icon: <RuleFolderOutlinedIcon sx={{ fontSize: 19 }} />,
    },
    {
      label: "Classification Agreement",
      value: classificationQuality.error ? "—" : agreementDisplay,
      caption: classificationQuality.error
        ? "Metrics unavailable"
        : cq && cq.compared_versions > 0
          ? `${cq.matches} of ${cq.compared_versions} compared (${cq.reviewed_versions} reviewed)`
          : "No verified comparisons yet",
      isLoading: classificationQuality.isLoading,
      hasError: Boolean(classificationQuality.error),
      paletteKey: "success",
      icon: <VerifiedOutlinedIcon sx={{ fontSize: 19 }} />,
    },
    {
      label: "Ingestions Tracked",
      value: recentIngestions.error ? "—" : String(ingestions.length),
      caption: recentIngestions.error
        ? "Ledger unavailable"
        : activeCount > 0 || failedCount > 0
          ? `${activeCount} in progress · ${failedCount} failed (latest 50)`
          : "All tracked versions settled (latest 50)",
      isLoading: recentIngestions.isLoading,
      hasError: Boolean(recentIngestions.error),
      paletteKey: failedCount > 0 ? "error" : "info",
      icon: <FactCheckOutlinedIcon sx={{ fontSize: 19 }} />,
    },
    {
      label: "Retention Vault",
      value: retentionVault.error ? "—" : String(retentionVault.data.length),
      caption: retentionVault.error
        ? "Vault unavailable"
        : "Soft-deleted records held for recovery",
      isLoading: retentionVault.isLoading,
      hasError: Boolean(retentionVault.error),
      paletteKey: "primary",
      icon: <DeleteOutlineRoundedIcon sx={{ fontSize: 19 }} />,
    },
  ];

  return (
    <Box
      component="section"
      aria-label="Audit and compliance summary metrics"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
        gap: 1.5,
      }}
    >
      {cards.map((card) => (
        <Paper
          key={card.label}
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: card.hasError ? "error.main" : "divider",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="caption"
              sx={{
                color: "text.secondary",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                display: "block",
              }}
            >
              {card.label}
            </Typography>

            {card.isLoading ? (
              <Skeleton variant="text" width={64} height={36} sx={{ my: 0.25 }} />
            ) : (
              <Typography
                variant="h5"
                sx={{
                  fontWeight: 800,
                  lineHeight: 1.3,
                  my: 0.25,
                  color: card.hasError ? "error.main" : "text.primary",
                }}
              >
                {card.value}
              </Typography>
            )}

            <Typography
              variant="caption"
              sx={{
                color: card.hasError ? "error.main" : "text.secondary",
                fontSize: "0.72rem",
                display: "block",
              }}
            >
              {card.caption}
            </Typography>
          </Box>

          <Stack
            aria-hidden="true"
            sx={{
              width: 36,
              height: 36,
              borderRadius: 1.5,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              bgcolor: (theme) =>
                alpha(theme.palette[card.hasError ? "error" : card.paletteKey].main, 0.1),
              color: card.hasError ? "error.main" : `${card.paletteKey}.main`,
            }}
          >
            {card.icon}
          </Stack>
        </Paper>
      ))}
    </Box>
  );
}
