"use client";

import React, { useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import { BarChart } from "@mui/x-charts/BarChart";
import { LineChart } from "@mui/x-charts/LineChart";

import BarChartOutlinedIcon from "@mui/icons-material/BarChartOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import ShowChartRoundedIcon from "@mui/icons-material/ShowChartRounded";
import TableRowsOutlinedIcon from "@mui/icons-material/TableRowsOutlined";

import type { ActivityTrend } from "@/lib/adminDashboardApi";
import { formatMonthBucketLabel } from "@/components/dashboard/admin/formatUtils";
import {
  type AnalyticsHorizonMonths,
  type AnalyticsSectionState,
  type PeriodTrendTotals,
  computeGroundingRate,
  exportTrendBucketsCsv,
} from "./useAdminAnalytics";

type TrendViewMode = "bar" | "line" | "table";

interface UsageTrendSectionProps {
  section: AnalyticsSectionState<ActivityTrend | null>;
  totals: PeriodTrendTotals;
  months: AnalyticsHorizonMonths;
  onChangeMonths: (months: AnalyticsHorizonMonths) => void;
  onRetry: () => void;
}

const HORIZON_OPTIONS: AnalyticsHorizonMonths[] = [3, 6, 12, 24];
const CHART_MARGIN = { left: 0, right: 12, top: 16, bottom: 0 };
const CHART_GRID = { horizontal: true };
const Y_AXIS_CONFIG = [{ width: 44 }];

export default function UsageTrendSection({
  section,
  totals,
  months,
  onChangeMonths,
  onRetry,
}: UsageTrendSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const palette = theme.vars ? theme.vars.palette : theme.palette;

  const [viewMode, setViewMode] = useState<TrendViewMode>("bar");

  const seriesColors = useMemo(
    () => [palette.primary.main, palette.warning.main, palette.success.main],
    [palette.primary.main, palette.warning.main, palette.success.main]
  );

  const buckets = useMemo(() => section.data?.buckets ?? [], [section.data]);

  const spansMultipleYears = useMemo(() => {
    const years = new Set(buckets.map((b) => b.month_start.slice(0, 4)));
    return years.size > 1;
  }, [buckets]);

  const labels = useMemo(
    () => buckets.map((bucket) => formatMonthBucketLabel(bucket.month_start, spansMultipleYears)),
    [buckets, spansMultipleYears]
  );

  const combinedTotal = totals.documentsCreated + totals.aiInquiries + totals.citedReplies;

  const barXAxis = useMemo(
    () => [
      {
        scaleType: "band" as const,
        categoryGapRatio: 0.4,
        data: labels,
        height: 28,
      },
    ],
    [labels]
  );

  const lineXAxis = useMemo(
    () => [
      {
        scaleType: "point" as const,
        data: labels,
        height: 28,
      },
    ],
    [labels]
  );

  const barSeries = useMemo(
    () => [
      {
        id: "documents-created",
        label: "Documents Created",
        data: buckets.map((b) => b.document_records_created),
        stack: "usage",
      },
      {
        id: "ai-inquiries",
        label: "AI Inquiries",
        data: buckets.map((b) => b.ai_inquiries),
        stack: "usage",
      },
      {
        id: "cited-replies",
        label: "Cited Replies",
        data: buckets.map((b) => b.cited_replies),
        stack: "usage",
      },
    ],
    [buckets]
  );

  const lineSeries = useMemo(
    () => [
      {
        id: "documents-created",
        label: "Documents Created",
        data: buckets.map((b) => b.document_records_created),
        showMark: buckets.length <= 12,
      },
      {
        id: "ai-inquiries",
        label: "AI Inquiries",
        data: buckets.map((b) => b.ai_inquiries),
        showMark: buckets.length <= 12,
      },
      {
        id: "cited-replies",
        label: "Cited Replies",
        data: buckets.map((b) => b.cited_replies),
        showMark: buckets.length <= 12,
      },
    ],
    [buckets]
  );

  return (
    <Paper
      component="section"
      aria-label="Usage and retrieval activity trends"
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 2,
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      {/* Header & Controls */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", md: "center" },
          gap: 1.5,
          mb: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
            Usage &amp; Retrieval Trends
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Monthly document records created, AI inquiries, and cited replies (
            {section.data?.timezone ?? "Asia/Manila"})
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={months}
            onChange={(_, next: AnalyticsHorizonMonths | null) => {
              if (next !== null) onChangeMonths(next);
            }}
            aria-label="Select analytics time horizon"
          >
            {HORIZON_OPTIONS.map((opt) => (
              <ToggleButton
                key={opt}
                value={opt}
                sx={{ px: 1.25, py: 0.5, fontSize: "0.75rem", fontWeight: 700 }}
              >
                {opt}M
              </ToggleButton>
            ))}
          </ToggleButtonGroup>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={viewMode}
            onChange={(_, next: TrendViewMode | null) => {
              if (next !== null) setViewMode(next);
            }}
            aria-label="Select trend visualization mode"
          >
            <ToggleButton value="bar" aria-label="Stacked bar chart view" sx={{ px: 1, py: 0.5 }}>
              <BarChartOutlinedIcon sx={{ fontSize: 16 }} />
            </ToggleButton>
            <ToggleButton value="line" aria-label="Line trend chart view" sx={{ px: 1, py: 0.5 }}>
              <ShowChartRoundedIcon sx={{ fontSize: 16 }} />
            </ToggleButton>
            <ToggleButton value="table" aria-label="Monthly data table view" sx={{ px: 1, py: 0.5 }}>
              <TableRowsOutlinedIcon sx={{ fontSize: 16 }} />
            </ToggleButton>
          </ToggleButtonGroup>

          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={buckets.length === 0 || section.isLoading}
            onClick={() => exportTrendBucketsCsv(buckets, months)}
            startIcon={<DownloadOutlinedIcon sx={{ fontSize: 15 }} />}
            sx={{ borderColor: "divider", color: "text.secondary", height: 32, fontSize: "0.75rem" }}
          >
            CSV
          </Button>
        </Stack>
      </Box>

      {/* Error */}
      {section.error && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<RefreshRoundedIcon fontSize="small" />}
              onClick={onRetry}
            >
              Retry
            </Button>
          }
        >
          {section.error}
        </Alert>
      )}

      {/* Loading */}
      {section.isLoading ? (
        <Stack spacing={1.5}>
          <Skeleton variant="text" width={220} height={32} />
          <Skeleton variant="rounded" height={270} />
        </Stack>
      ) : section.error && buckets.length === 0 ? null : buckets.length === 0 ||
        combinedTotal === 0 ? (
        <Box
          sx={{
            py: 6,
            px: 2,
            textAlign: "center",
            borderRadius: 2,
            border: "1px dashed",
            borderColor: "divider",
          }}
        >
          <BarChartOutlinedIcon
            sx={{ fontSize: 36, color: "text.disabled", mb: 1 }}
            aria-hidden="true"
          />
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
            No recorded usage in the last {months} months
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Document uploads, AI chat inquiries, and cited replies will populate here as activity
            is logged.
          </Typography>
        </Box>
      ) : (
        <>
          {/* Legend & Period Summary Strip */}
          <Stack
            direction={{ xs: "column", md: "row" }}
            spacing={{ xs: 1, md: 2.5 }}
            sx={{
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", md: "center" },
              mb: 2,
              pb: 1.5,
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Stack direction="row" useFlexGap sx={{ flexWrap: "wrap", columnGap: 2.5, rowGap: 1 }}>
              {[
                {
                  label: "Documents Created",
                  value: totals.documentsCreated,
                  avg: `${totals.avgMonthlyDocuments}/mo`,
                  color: seriesColors[0],
                },
                {
                  label: "AI Inquiries",
                  value: totals.aiInquiries,
                  avg: `${totals.avgMonthlyInquiries}/mo`,
                  color: seriesColors[1],
                },
                {
                  label: "Cited Replies",
                  value: totals.citedReplies,
                  avg:
                    totals.groundingRatePercent !== null
                      ? `${totals.groundingRatePercent}% grounded`
                      : "—",
                  color: seriesColors[2],
                },
              ].map((item) => (
                <Stack key={item.label} direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
                  <Box
                    aria-hidden="true"
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      bgcolor: item.color,
                      flexShrink: 0,
                    }}
                  />
                  <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                    {item.label}:{" "}
                    <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                      {item.value.toLocaleString()}
                    </Box>{" "}
                    <Box component="span" sx={{ color: "text.secondary" }}>
                      ({item.avg})
                    </Box>
                  </Typography>
                </Stack>
              ))}
            </Stack>

            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {buckets.length} monthly bucket{buckets.length === 1 ? "" : "s"}
            </Typography>
          </Stack>

          {/* Chart / Table Visualization */}
          {viewMode === "bar" && (
            <Box sx={{ width: "100%", minWidth: 0, overflow: "hidden" }}>
              <BarChart
                borderRadius={6}
                colors={seriesColors}
                xAxis={barXAxis}
                yAxis={Y_AXIS_CONFIG}
                series={barSeries}
                height={isMobile ? 240 : 290}
                margin={CHART_MARGIN}
                grid={CHART_GRID}
                hideLegend
              />
            </Box>
          )}

          {viewMode === "line" && (
            <Box sx={{ width: "100%", minWidth: 0, overflow: "hidden" }}>
              <LineChart
                colors={seriesColors}
                xAxis={lineXAxis}
                yAxis={Y_AXIS_CONFIG}
                series={lineSeries}
                height={isMobile ? 240 : 290}
                margin={CHART_MARGIN}
                grid={CHART_GRID}
                hideLegend
              />
            </Box>
          )}

          {viewMode === "table" && (
            isMobile ? (
              <Stack spacing={1.25} role="list" aria-label="Monthly usage breakdown">
                {[...buckets].reverse().map((bucket) => {
                  const rate = computeGroundingRate(bucket.cited_replies, bucket.ai_inquiries);
                  return (
                    <Paper
                      key={bucket.month_start}
                      role="listitem"
                      variant="outlined"
                      sx={{ p: 1.5, borderRadius: 1.5 }}
                    >
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                        {formatMonthBucketLabel(bucket.month_start, true)}
                      </Typography>
                      <Stack spacing={0.35}>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          Documents Created:{" "}
                          <Box component="strong" sx={{ color: "text.primary" }}>
                            {bucket.document_records_created.toLocaleString()}
                          </Box>
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          AI Inquiries:{" "}
                          <Box component="strong" sx={{ color: "text.primary" }}>
                            {bucket.ai_inquiries.toLocaleString()}
                          </Box>
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          Cited Replies:{" "}
                          <Box component="strong" sx={{ color: "text.primary" }}>
                            {bucket.cited_replies.toLocaleString()}
                          </Box>{" "}
                          ({rate !== null ? `${rate}% grounded` : "—"})
                        </Typography>
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
            ) : (
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{ borderRadius: 1.5, borderColor: "divider" }}
              >
                <Table size="small" aria-label="Monthly usage activity table">
                  <TableHead>
                    <TableRow sx={{ bgcolor: "action.hover" }}>
                      <TableCell scope="col">Month</TableCell>
                      <TableCell scope="col" align="right">
                        Documents Created
                      </TableCell>
                      <TableCell scope="col" align="right">
                        AI Inquiries
                      </TableCell>
                      <TableCell scope="col" align="right">
                        Cited Replies
                      </TableCell>
                      <TableCell scope="col" align="right">
                        Grounding Rate
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {[...buckets].reverse().map((bucket) => {
                      const rate = computeGroundingRate(bucket.cited_replies, bucket.ai_inquiries);
                      return (
                        <TableRow key={bucket.month_start} hover>
                          <TableCell sx={{ fontWeight: 700 }}>
                            {formatMonthBucketLabel(bucket.month_start, true)}
                          </TableCell>
                          <TableCell align="right">
                            {bucket.document_records_created.toLocaleString()}
                          </TableCell>
                          <TableCell align="right">
                            {bucket.ai_inquiries.toLocaleString()}
                          </TableCell>
                          <TableCell align="right">
                            {bucket.cited_replies.toLocaleString()}
                          </TableCell>
                          <TableCell align="right" sx={{ fontWeight: 600 }}>
                            {rate !== null ? `${rate}%` : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )
          )}
        </>
      )}
    </Paper>
  );
}
