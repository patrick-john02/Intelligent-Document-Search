"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import FolderSharedOutlinedIcon from "@mui/icons-material/FolderSharedOutlined";
import FormatQuoteRoundedIcon from "@mui/icons-material/FormatQuoteRounded";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import TrendingDownRoundedIcon from "@mui/icons-material/TrendingDownRounded";
import TrendingFlatRoundedIcon from "@mui/icons-material/TrendingFlatRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";

import type {
  AdminDashboardSummary,
  ClassificationQuality,
  CountChange,
} from "@/lib/adminDashboardApi";
import {
  formatPeriodDeltaText,
  getChangeColorToken,
} from "@/components/dashboard/admin/formatUtils";
import type {
  AnalyticsHorizonMonths,
  AnalyticsSectionState,
  PeriodTrendTotals,
} from "./useAdminAnalytics";

interface AnalyticsKpiStripProps {
  summary: AnalyticsSectionState<AdminDashboardSummary | null>;
  classificationQuality: AnalyticsSectionState<ClassificationQuality | null>;
  trendTotals: PeriodTrendTotals;
  trendLoading: boolean;
  trendError: string | null;
  months: AnalyticsHorizonMonths;
  onRetrySummary: () => void;
  onRetryQuality: () => void;
}

function TrendDeltaLine({
  change,
  unitLabel,
}: {
  change: CountChange | null | undefined;
  unitLabel: string;
}) {
  const pct = change?.change_percent ?? null;
  const color = getChangeColorToken(pct);
  const text = formatPeriodDeltaText(change, unitLabel);

  const icon =
    pct === null || pct === 0 ? (
      <TrendingFlatRoundedIcon sx={{ fontSize: 14, flexShrink: 0 }} aria-hidden="true" />
    ) : pct > 0 ? (
      <TrendingUpRoundedIcon sx={{ fontSize: 14, flexShrink: 0 }} aria-hidden="true" />
    ) : (
      <TrendingDownRoundedIcon sx={{ fontSize: 14, flexShrink: 0 }} aria-hidden="true" />
    );

  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", color, mt: 0.25 }}>
      {icon}
      <Typography variant="caption" sx={{ color, fontWeight: 700, fontSize: "0.72rem" }}>
        {text}
      </Typography>
    </Stack>
  );
}

export default function AnalyticsKpiStrip({
  summary,
  classificationQuality,
  trendTotals,
  trendLoading,
  trendError,
  months,
  onRetrySummary,
  onRetryQuality,
}: AnalyticsKpiStripProps) {
  const groundingValue = trendError
    ? "—"
    : trendTotals.groundingRatePercent !== null
      ? `${trendTotals.groundingRatePercent}%`
      : "—";

  const groundingCaption = trendError
    ? "Trend unavailable"
    : `${trendTotals.citedReplies.toLocaleString()} cited / ${trendTotals.aiInquiries.toLocaleString()} inquiries (${months}M)`;

  const agreementPct = classificationQuality.data?.agreement_percent;
  const personnelCaption = classificationQuality.error
    ? "Quality metric unavailable"
    : agreementPct !== null && agreementPct !== undefined
      ? `ML agreement: ${agreementPct.toFixed(1)}% (${classificationQuality.data?.matches ?? 0}/${classificationQuality.data?.compared_versions ?? 0})`
      : "No compared human verifications yet";

  return (
    <Box component="section" aria-label="Usage analytics key performance indicators">
      {(summary.error || classificationQuality.error) && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<RefreshRoundedIcon fontSize="small" />}
              onClick={() => {
                if (summary.error) onRetrySummary();
                if (classificationQuality.error) onRetryQuality();
              }}
            >
              Retry
            </Button>
          }
        >
          {[summary.error, classificationQuality.error].filter(Boolean).join(" · ")}
        </Alert>
      )}

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
          gap: 1.5,
        }}
      >
        {/* Card 1: Indexed Archive Volume */}
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: summary.error ? "error.light" : "divider",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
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
              Indexed Archive
            </Typography>
            {summary.isLoading ? (
              <Skeleton variant="text" width={72} height={36} sx={{ my: 0.25 }} />
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25 }}>
                {summary.data ? summary.data.total_digitalized.toLocaleString() : "—"}
              </Typography>
            )}
            {summary.isLoading ? (
              <Skeleton variant="text" width={150} height={18} />
            ) : (
              <TrendDeltaLine change={summary.data?.document_records_created} unitLabel="docs" />
            )}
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
              bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
              color: "primary.main",
            }}
          >
            <FolderSharedOutlinedIcon sx={{ fontSize: 19 }} />
          </Stack>
        </Paper>

        {/* Card 2: Monthly AI Inquiries */}
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: summary.error ? "error.light" : "divider",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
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
              Monthly AI Inquiries
            </Typography>
            {summary.isLoading ? (
              <Skeleton variant="text" width={72} height={36} sx={{ my: 0.25 }} />
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25 }}>
                {summary.data ? summary.data.monthly_ai_queries.toLocaleString() : "—"}
              </Typography>
            )}
            {summary.isLoading ? (
              <Skeleton variant="text" width={150} height={18} />
            ) : (
              <TrendDeltaLine change={summary.data?.ai_inquiries} unitLabel="inquiries" />
            )}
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
              bgcolor: (theme) => alpha(theme.palette.warning.main, 0.12),
              color: "warning.main",
            }}
          >
            <AutoAwesomeOutlinedIcon sx={{ fontSize: 19 }} />
          </Stack>
        </Paper>

        {/* Card 3: Citation Grounding Rate (Selected Horizon) */}
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: trendError ? "error.light" : "divider",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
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
              Citation Grounding ({months}M)
            </Typography>
            {trendLoading ? (
              <Skeleton variant="text" width={72} height={36} sx={{ my: 0.25 }} />
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25 }}>
                {groundingValue}
              </Typography>
            )}
            <Typography
              variant="caption"
              sx={{
                color: trendError ? "error.main" : "text.secondary",
                fontSize: "0.72rem",
                display: "block",
              }}
            >
              {trendLoading ? <Skeleton width={140} /> : groundingCaption}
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
              bgcolor: (theme) => alpha(theme.palette.success.main, 0.1),
              color: "success.main",
            }}
          >
            <FormatQuoteRoundedIcon sx={{ fontSize: 19 }} />
          </Stack>
        </Paper>

        {/* Card 4: Active Personnel & Classification Quality */}
        <Paper
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: summary.error ? "error.light" : "divider",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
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
              Active Personnel
            </Typography>
            {summary.isLoading ? (
              <Skeleton variant="text" width={64} height={36} sx={{ my: 0.25 }} />
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25 }}>
                {summary.data ? summary.data.active_personnel.toLocaleString() : "—"}
              </Typography>
            )}
            <Typography
              variant="caption"
              sx={{
                color: classificationQuality.error ? "error.main" : "text.secondary",
                fontSize: "0.72rem",
                display: "block",
              }}
            >
              {classificationQuality.isLoading ? <Skeleton width={140} /> : personnelCaption}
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
              bgcolor: (theme) => alpha(theme.palette.info.main, 0.1),
              color: "info.main",
            }}
          >
            <PeopleAltOutlinedIcon sx={{ fontSize: 19 }} />
          </Stack>
        </Paper>
      </Box>
    </Box>
  );
}
