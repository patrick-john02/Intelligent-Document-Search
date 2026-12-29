"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import HubOutlinedIcon from "@mui/icons-material/HubOutlined";
import MemoryOutlinedIcon from "@mui/icons-material/MemoryOutlined";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";

import type {
  AdminDashboardSummary,
  ReviewSummary,
  RuntimeSettingsResponse,
} from "@/lib/adminDashboardApi";
import type { HealthSectionState, PipelineBreakdown } from "./useDatabaseHealth";

interface DatabaseKpiStripProps {
  summary: HealthSectionState<AdminDashboardSummary | null>;
  runtime: HealthSectionState<RuntimeSettingsResponse | null>;
  expectedDimensions: number | null;
  reviewSummary: HealthSectionState<ReviewSummary | null>;
  pipelineBreakdown: PipelineBreakdown;
  ingestionsLoading: boolean;
  ingestionsError: string | null;
  onSelectTab: (tab: 0 | 1 | 2) => void;
}

export default function DatabaseKpiStrip({
  summary,
  runtime,
  expectedDimensions,
  reviewSummary,
  pipelineBreakdown,
  ingestionsLoading,
  ingestionsError,
  onSelectTab,
}: DatabaseKpiStripProps) {
  const ai = runtime.data?.ai_pipeline;
  const activeCount = pipelineBreakdown.processing + pipelineBreakdown.queued;
  const failedCount = pipelineBreakdown.failed;
  const failedArchiving = reviewSummary.data?.failed_archiving ?? 0;

  const pipelinePalette: "error" | "info" | "success" =
    failedCount > 0 || failedArchiving > 0
      ? "error"
      : activeCount > 0
        ? "info"
        : "success";

  const pipelineValue = ingestionsError
    ? "—"
    : failedCount > 0
      ? `${failedCount} Failed`
      : activeCount > 0
        ? `${activeCount} Active`
        : `${pipelineBreakdown.indexed}/${pipelineBreakdown.total}`;

  const pipelineCaption = ingestionsError
    ? "Unavailable — retry below"
    : failedArchiving > 0
      ? `${pipelineBreakdown.indexed} indexed · ${failedArchiving} failed Alon runs`
      : `${pipelineBreakdown.indexed} indexed · ${activeCount} queued/processing`;

  const providerLabel = ai
    ? ai.embedding_provider === "cloudflare"
      ? "Cloudflare"
      : "Ollama"
    : "—";

  const cards: {
    label: string;
    value: string;
    caption: string;
    isLoading: boolean;
    hasError: boolean;
    paletteKey: "primary" | "info" | "success" | "warning" | "error";
    icon: React.ReactElement;
    onClick: () => void;
    actionLabel: string;
  }[] = [
    {
      label: "Indexed Documents",
      value: summary.error ? "—" : String(summary.data?.total_digitalized ?? 0),
      caption: summary.error
        ? "Unavailable — retry below"
        : `+${summary.data?.document_records_created.current ?? 0} created this period`,
      isLoading: summary.isLoading,
      hasError: Boolean(summary.error),
      paletteKey: "primary",
      icon: <StorageOutlinedIcon sx={{ fontSize: 19 }} />,
      onClick: () => onSelectTab(1),
      actionLabel: "Inspect archive indexing coverage",
    },
    {
      label: "Embedding Engine",
      value: runtime.error
        ? "—"
        : expectedDimensions
          ? `${providerLabel} · ${expectedDimensions}d`
          : providerLabel,
      caption: runtime.error
        ? "Unavailable — retry below"
        : ai?.embedding_model || "Configured vector embedding model",
      isLoading: runtime.isLoading,
      hasError: Boolean(runtime.error),
      paletteKey: "info",
      icon: <HubOutlinedIcon sx={{ fontSize: 19 }} />,
      onClick: () => onSelectTab(0),
      actionLabel: "Inspect vector and embedding topology",
    },
    {
      label: "Reranker & Tools",
      value: runtime.error
        ? "—"
        : ai
          ? ai.reranker_enabled
            ? "Active"
            : "Disabled"
          : "—",
      caption: runtime.error
        ? "Unavailable — retry below"
        : ai
          ? `${ai.reranker_provider} · tools: ${ai.tools_source}`
          : "Retrieval reranker and tool routing",
      isLoading: runtime.isLoading,
      hasError: Boolean(runtime.error),
      paletteKey: ai?.reranker_enabled ? "success" : "warning",
      icon: <MemoryOutlinedIcon sx={{ fontSize: 19 }} />,
      onClick: () => onSelectTab(0),
      actionLabel: "Inspect retrieval reranker settings",
    },
    {
      label: "Indexing Pipeline",
      value: pipelineValue,
      caption: pipelineCaption,
      isLoading: ingestionsLoading,
      hasError: Boolean(ingestionsError),
      paletteKey: pipelinePalette,
      icon:
        pipelinePalette === "error" ? (
          <ErrorOutlineRoundedIcon sx={{ fontSize: 19 }} />
        ) : pipelinePalette === "info" ? (
          <SyncRoundedIcon sx={{ fontSize: 19 }} />
        ) : (
          <CheckCircleOutlineRoundedIcon sx={{ fontSize: 19 }} />
        ),
      onClick: () => onSelectTab(1),
      actionLabel: "Inspect recent indexing pipeline records",
    },
  ];

  return (
    <Box
      component="section"
      aria-label="Vector and database health overview metrics"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
        gap: 1.5,
      }}
    >
      {cards.map((card) => (
        <Paper
          key={card.label}
          component="button"
          type="button"
          onClick={card.onClick}
          aria-label={card.actionLabel}
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: card.hasError ? "error.light" : "divider",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 1.5,
            textAlign: "left",
            color: "inherit",
            width: "100%",
            cursor: "pointer",
            transition: "border-color 0.15s ease, background-color 0.15s ease",
            "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
            "&:focus-visible": {
              outline: "2px solid",
              outlineColor: "primary.main",
              outlineOffset: 2,
            },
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
              <Skeleton variant="text" width={88} height={34} sx={{ my: 0.25 }} />
            ) : (
              <Typography
                variant="h5"
                noWrap
                sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25, fontSize: "1.3rem" }}
              >
                {card.value}
              </Typography>
            )}

            <Typography
              variant="caption"
              noWrap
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
        </Paper>
      ))}
    </Box>
  );
}
