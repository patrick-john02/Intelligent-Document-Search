"use client";

import React from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import GppMaybeOutlinedIcon from "@mui/icons-material/GppMaybeOutlined";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";

import type { ClassificationQuality, ReviewSummary } from "@/lib/adminDashboardApi";
import { AUDIT_INGESTIONS_LIMIT, type AuditSectionState } from "./useAdminAudit";

interface AuditKpiStripProps {
  reviewSummary: AuditSectionState<ReviewSummary | null>;
  classificationQuality: AuditSectionState<ClassificationQuality | null>;
  clearanceBreakdown: { total: number; restricted: number };
  isIngestionsCapped?: boolean;
  ingestionsLoading: boolean;
  ingestionsError: string | null;
  vaultCount: number;
  vaultLoading: boolean;
  vaultError: string | null;
  onSelectTab?: (tabIndex: 0 | 1 | 2 | 3) => void;
}

export default function AuditKpiStrip({
  reviewSummary,
  classificationQuality,
  clearanceBreakdown,
  isIngestionsCapped = false,
  ingestionsLoading,
  ingestionsError,
  vaultCount,
  vaultLoading,
  vaultError,
  onSelectTab,
}: AuditKpiStripProps) {
  const attentionCount = reviewSummary.data?.total_needing_attention ?? 0;
  const attentionBreakdown = reviewSummary.data
    ? `${reviewSummary.data.pending_archive_review} archive · ${reviewSummary.data.failed_archiving} failed · ${reviewSummary.data.classification_review + reviewSummary.data.text_review} QA`
    : "Pending archive, failed & QA checks";

  const agreementPct = classificationQuality.data?.agreement_percent;
  const agreementDisplay =
    agreementPct !== null && agreementPct !== undefined ? `${Math.round(agreementPct)}%` : "—";
  const agreementCaption = classificationQuality.data
    ? classificationQuality.data.compared_versions > 0
      ? `${classificationQuality.data.matches}/${classificationQuality.data.compared_versions} verified matches`
      : "No compared human verifications yet"
    : "Human vs. ensemble verification";

  const cards: {
    label: string;
    value: string;
    caption: string;
    isLoading: boolean;
    hasError: boolean;
    paletteKey: "warning" | "success" | "primary" | "info";
    icon: React.ReactElement;
    href?: string;
    onClick?: () => void;
    actionLabel?: string;
  }[] = [
    {
      label: "Needs Attention",
      value: reviewSummary.error ? "—" : String(attentionCount),
      caption: reviewSummary.error ? "Unavailable — retry below" : attentionBreakdown,
      isLoading: reviewSummary.isLoading,
      hasError: Boolean(reviewSummary.error),
      paletteKey: "warning",
      icon: <GppMaybeOutlinedIcon sx={{ fontSize: 19 }} />,
      href: "/archive-review",
      actionLabel: "Open Archive Review queue",
    },
    {
      label: "Classification Agreement",
      value: classificationQuality.error ? "—" : agreementDisplay,
      caption: classificationQuality.error ? "Unavailable — retry below" : agreementCaption,
      isLoading: classificationQuality.isLoading,
      hasError: Boolean(classificationQuality.error),
      paletteKey: "success",
      icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 19 }} />,
      onClick: onSelectTab ? () => onSelectTab(1) : undefined,
      actionLabel: "View Review Decisions tab",
    },
    {
      label: "Recent Ingestions",
      value: ingestionsError
        ? "—"
        : `${clearanceBreakdown.total}${isIngestionsCapped ? "+" : ""}`,
      caption: ingestionsError
        ? "Unavailable — retry below"
        : isIngestionsCapped
          ? `Latest ${AUDIT_INGESTIONS_LIMIT} · ${clearanceBreakdown.restricted} confidential+`
          : `${clearanceBreakdown.restricted} confidential or higher`,
      isLoading: ingestionsLoading,
      hasError: Boolean(ingestionsError),
      paletteKey: "primary",
      icon: <FactCheckOutlinedIcon sx={{ fontSize: 19 }} />,
      onClick: onSelectTab ? () => onSelectTab(0) : undefined,
      actionLabel: "View Ingestion and Clearance tab",
    },
    {
      label: "Retention Vault",
      value: vaultError ? "—" : String(vaultCount),
      caption: vaultError ? "Unavailable — retry below" : "Soft-deleted records retained",
      isLoading: vaultLoading,
      hasError: Boolean(vaultError),
      paletteKey: "info",
      icon: <DeleteSweepOutlinedIcon sx={{ fontSize: 19 }} />,
      onClick: onSelectTab ? () => onSelectTab(2) : undefined,
      actionLabel: "View Retention Vault tab",
    },
  ];

  return (
    <Box
      component="section"
      aria-label="Audit and compliance overview metrics"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
        gap: 1.5,
      }}
    >
      {cards.map((card) => {
        const isInteractive = Boolean(card.href || card.onClick);
        const cardSx = {
          p: 2,
          borderRadius: 2,
          bgcolor: "background.paper",
          borderColor: card.hasError ? "error.light" : "divider",
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 1.5,
          textAlign: "left" as const,
          textDecoration: "none",
          color: "inherit",
          width: "100%",
          ...(isInteractive && {
            cursor: "pointer",
            transition: "border-color 0.15s ease, background-color 0.15s ease",
            "&:hover": {
              borderColor: "primary.main",
              bgcolor: "action.hover",
            },
            "&:focus-visible": {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: 2,
            },
          }),
        };

        const inner = (
          <>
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
                <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25 }}>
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
                bgcolor: (theme) => alpha(theme.palette[card.paletteKey].main, 0.1),
                color: `${card.paletteKey}.main`,
              }}
            >
              {card.icon}
            </Stack>
          </>
        );

        if (card.href) {
          return (
            <Paper
              key={card.label}
              component={Link}
              href={card.href}
              aria-label={card.actionLabel}
              variant="outlined"
              sx={cardSx}
            >
              {inner}
            </Paper>
          );
        }

        if (card.onClick) {
          return (
            <Paper
              key={card.label}
              component="button"
              type="button"
              onClick={card.onClick}
              aria-label={card.actionLabel}
              variant="outlined"
              sx={cardSx}
            >
              {inner}
            </Paper>
          );
        }

        return (
          <Paper key={card.label} variant="outlined" sx={cardSx}>
            {inner}
          </Paper>
        );
      })}
    </Box>
  );
}
