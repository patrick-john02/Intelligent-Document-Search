"use client";

import React, { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { BarChart } from "@mui/x-charts/BarChart";
import BarChartOutlinedIcon from "@mui/icons-material/BarChartOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import type { ActivityTrend } from "@/lib/adminDashboardApi";
import type { TrendWindowMonths } from "../hooks/useAdminDashboard";
import { formatMonthBucketLabel } from "./formatUtils";

interface AdminActivityTrendChartProps {
  trend: ActivityTrend | null;
  isLoading: boolean;
  error: string | null;
  months: TrendWindowMonths;
  onChangeMonths: (months: TrendWindowMonths) => void;
  onRetry: () => void;
}

const CHART_MARGIN = { left: 0, right: 8, top: 16, bottom: 0 };
const CHART_GRID = { horizontal: true };
const Y_AXIS_CONFIG = [{ width: 44 }];

export default function AdminActivityTrendChart({
  trend,
  isLoading,
  error,
  months,
  onChangeMonths,
  onRetry,
}: AdminActivityTrendChartProps) {
  const theme = useTheme();
  const palette = theme.vars ? theme.vars.palette : theme.palette;

  const seriesColors = useMemo(
    () => [palette.primary.dark, palette.primary.main, palette.info.main],
    [palette.primary.dark, palette.primary.main, palette.info.main]
  );

  const buckets = useMemo(() => trend?.buckets ?? [], [trend]);

  const spansMultipleYears = useMemo(() => {
    const years = new Set(buckets.map((b) => b.month_start.slice(0, 4)));
    return years.size > 1;
  }, [buckets]);

  const totals = useMemo(() => {
    return buckets.reduce(
      (acc, bucket) => ({
        documents: acc.documents + bucket.document_records_created,
        inquiries: acc.inquiries + bucket.ai_inquiries,
        cited: acc.cited + bucket.cited_replies,
      }),
      { documents: 0, inquiries: 0, cited: 0 }
    );
  }, [buckets]);

  const combinedTotal = totals.documents + totals.inquiries + totals.cited;

  const xAxisData = useMemo(
    () => [
      {
        scaleType: "band" as const,
        categoryGapRatio: 0.45,
        data: buckets.map((bucket) =>
          formatMonthBucketLabel(bucket.month_start, spansMultipleYears)
        ),
        height: 28,
      },
    ],
    [buckets, spansMultipleYears]
  );

  const seriesData = useMemo(
    () => [
      {
        id: "documents-created",
        label: "Documents Created",
        data: buckets.map((b) => b.document_records_created),
        stack: "activity",
      },
      {
        id: "ai-inquiries",
        label: "AI Inquiries",
        data: buckets.map((b) => b.ai_inquiries),
        stack: "activity",
      },
      {
        id: "cited-replies",
        label: "Cited Replies",
        data: buckets.map((b) => b.cited_replies),
        stack: "activity",
      },
    ],
    [buckets]
  );

  const handleMonthsChange = (
    _event: React.MouseEvent<HTMLElement>,
    nextValue: TrendWindowMonths | null
  ) => {
    if (nextValue !== null) {
      onChangeMonths(nextValue);
    }
  };

  return (
    <Card variant="outlined" sx={{ width: "100%", height: "100%", borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.5,
            mb: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
              Activity Trend
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Monthly documents created, AI inquiries, and cited replies ({trend?.timezone ?? "Asia/Manila"})
            </Typography>
          </Box>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={months}
            onChange={handleMonthsChange}
            aria-label="Activity trend time range"
            sx={{ flexShrink: 0 }}
          >
            <ToggleButton value={3} sx={{ px: 1.25, py: 0.5, fontSize: "0.75rem", fontWeight: 700 }}>
              3M
            </ToggleButton>
            <ToggleButton value={7} sx={{ px: 1.25, py: 0.5, fontSize: "0.75rem", fontWeight: 700 }}>
              7M
            </ToggleButton>
            <ToggleButton value={12} sx={{ px: 1.25, py: 0.5, fontSize: "0.75rem", fontWeight: 700 }}>
              12M
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2, borderRadius: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                startIcon={<RefreshRoundedIcon fontSize="small" />}
                onClick={onRetry}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                Retry
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {isLoading ? (
          <Stack spacing={1.5}>
            <Skeleton width={120} height={38} />
            <Skeleton variant="rounded" height={240} />
          </Stack>
        ) : buckets.length === 0 || combinedTotal === 0 ? (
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
              sx={{ fontSize: 34, color: "text.disabled", mb: 1 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No recorded activity in the last {months} months
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Document creations, AI inquiries, and cited replies will appear here as activity is logged.
            </Typography>
          </Box>
        ) : (
          <>
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={{ xs: 1, sm: 2.5 }}
              sx={{ alignItems: { xs: "flex-start", sm: "baseline" }, mb: 1.5 }}
            >
              <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
                {combinedTotal.toLocaleString()}
              </Typography>
              <Stack
                direction="row"
                sx={{ flexWrap: "wrap", columnGap: 2, rowGap: 0.75, alignItems: "center" }}
              >
                {[
                  { label: "Documents Created", value: totals.documents, color: seriesColors[0] },
                  { label: "AI Inquiries", value: totals.inquiries, color: seriesColors[1] },
                  { label: "Cited Replies", value: totals.cited, color: seriesColors[2] },
                ].map((item) => (
                  <Stack
                    key={item.label}
                    direction="row"
                    spacing={0.75}
                    sx={{ alignItems: "center" }}
                  >
                    <Box
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        bgcolor: item.color,
                        flexShrink: 0,
                      }}
                      aria-hidden="true"
                    />
                    <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                      {item.label}:{" "}
                      <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                        {item.value.toLocaleString()}
                      </Box>
                    </Typography>
                  </Stack>
                ))}
              </Stack>
            </Stack>

            <Box sx={{ width: "100%", overflow: "hidden" }}>
              <BarChart
                borderRadius={6}
                colors={seriesColors}
                xAxis={xAxisData}
                yAxis={Y_AXIS_CONFIG}
                series={seriesData}
                height={250}
                margin={CHART_MARGIN}
                grid={CHART_GRID}
                hideLegend
              />
            </Box>
          </>
        )}
      </CardContent>
    </Card>
  );
}
