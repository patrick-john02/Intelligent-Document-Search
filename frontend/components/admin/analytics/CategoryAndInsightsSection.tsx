"use client";

import React, { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress, { linearProgressClasses } from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha, styled, useTheme } from "@mui/material/styles";
import { PieChart } from "@mui/x-charts/PieChart";
import { useDrawingArea } from "@mui/x-charts/hooks";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import DonutLargeOutlinedIcon from "@mui/icons-material/DonutLargeOutlined";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";

import type {
  AdminInsights,
  CategoryDistributionItem,
  ClassificationQuality,
} from "@/lib/adminDashboardApi";
import { formatSignedPercent } from "@/components/dashboard/admin/formatUtils";
import type { AnalyticsSectionState } from "./useAdminAnalytics";

interface CategoryAndInsightsSectionProps {
  categoryDistribution: AnalyticsSectionState<CategoryDistributionItem[]>;
  allCategories: CategoryDistributionItem[];
  categorySearch: string;
  onCategorySearchChange: (value: string) => void;
  onRetryCategories: () => void;
  insights: AnalyticsSectionState<AdminInsights | null>;
  onRetryInsights: () => void;
  classificationQuality: AnalyticsSectionState<ClassificationQuality | null>;
  onRetryQuality: () => void;
}

interface StyledTextProps {
  variant: "primary" | "secondary";
}

const StyledText = styled("text", {
  shouldForwardProp: (prop) => prop !== "variant",
})<StyledTextProps>(({ theme }) => ({
  textAnchor: "middle",
  dominantBaseline: "central",
  fill: (theme.vars || theme).palette.text.primary,
  variants: [
    {
      props: { variant: "primary" },
      style: {
        fontSize: theme.typography.h5.fontSize,
        fontWeight: 800,
      },
    },
    {
      props: { variant: "secondary" },
      style: {
        fontSize: theme.typography.caption.fontSize,
        fontWeight: 600,
        fill: (theme.vars || theme).palette.text.secondary,
      },
    },
  ],
}));

function DonutCenterLabel({ primary, secondary }: { primary: string; secondary: string }) {
  const { width, height, left, top } = useDrawingArea();
  const primaryY = top + height / 2 - 10;
  return (
    <>
      <StyledText variant="primary" x={left + width / 2} y={primaryY}>
        {primary}
      </StyledText>
      <StyledText variant="secondary" x={left + width / 2} y={primaryY + 22}>
        {secondary}
      </StyledText>
    </>
  );
}

const PIE_MARGIN = { left: 10, right: 10, top: 10, bottom: 10 };

export default function CategoryAndInsightsSection({
  categoryDistribution,
  allCategories,
  categorySearch,
  onCategorySearchChange,
  onRetryCategories,
  insights,
  onRetryInsights,
  classificationQuality,
  onRetryQuality,
}: CategoryAndInsightsSectionProps) {
  const theme = useTheme();
  const palette = theme.vars ? theme.vars.palette : theme.palette;

  const chartColors = useMemo(
    () => [
      palette.primary.main,
      palette.info.main,
      palette.success.main,
      palette.warning.main,
      palette.secondary.main,
      palette.primary.dark,
      palette.grey[600],
    ],
    [palette]
  );

  const totalCategoryDocs = useMemo(
    () => allCategories.reduce((sum, item) => sum + item.count, 0),
    [allCategories]
  );

  const colorByCategoryId = useMemo(() => {
    const map = new Map<number, string>();
    allCategories.forEach((item, idx) => {
      map.set(item.category_id, chartColors[idx % chartColors.length]);
    });
    return map;
  }, [allCategories, chartColors]);

  const pieSeries = useMemo(
    () => [
      {
        data: allCategories.map((item) => ({
          id: item.category_id,
          label: item.label,
          value: item.count,
        })),
        innerRadius: 60,
        outerRadius: 86,
        paddingAngle: 1,
        highlightScope: { fade: "global", highlight: "item" } as const,
      },
    ],
    [allCategories]
  );

  const surgeItems = insights.data?.insights ?? [];
  const minReplies = insights.data?.minimum_replies_per_period ?? 5;
  const minChange = insights.data?.minimum_change_percent ?? 25;

  const quality = classificationQuality.data;
  const overridesCount =
    quality && quality.compared_versions >= quality.matches
      ? quality.compared_versions - quality.matches
      : 0;

  return (
    <Grid container spacing={2.5}>
      {/* Left: Category Distribution */}
      <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
        <Paper
          component="section"
          aria-label="Archive category coverage"
          variant="outlined"
          sx={{
            p: { xs: 2, sm: 2.5 },
            borderRadius: 2,
            borderColor: "divider",
            bgcolor: "background.paper",
            height: "100%",
          }}
        >
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", sm: "center" },
              gap: 1.25,
              mb: 2,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                Category Coverage
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Visible archive documents grouped by category
              </Typography>
            </Box>

            <TextField
              size="small"
              value={categorySearch}
              onChange={(e) => onCategorySearchChange(e.target.value)}
              placeholder="Filter categories..."
              slotProps={{
                htmlInput: { "aria-label": "Filter categories by name" },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                    </InputAdornment>
                  ),
                  endAdornment: categorySearch ? (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        aria-label="Clear category search"
                        onClick={() => onCategorySearchChange("")}
                      >
                        <ClearRoundedIcon sx={{ fontSize: 15 }} />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                },
              }}
              sx={{
                width: { xs: "100%", sm: 185 },
                "& .MuiOutlinedInput-root": {
                  borderRadius: 1.5,
                  fontSize: "0.8rem",
                  height: 34,
                  bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
                },
              }}
            />
          </Box>

          {categoryDistribution.error && (
            <Alert
              severity="error"
              sx={{ mb: 2, borderRadius: 2 }}
              action={
                <Button
                  color="inherit"
                  size="small"
                  startIcon={<RefreshRoundedIcon fontSize="small" />}
                  onClick={onRetryCategories}
                >
                  Retry
                </Button>
              }
            >
              {categoryDistribution.error}
            </Alert>
          )}

          {categoryDistribution.isLoading && allCategories.length === 0 ? (
            <Stack spacing={2} sx={{ alignItems: "center", py: 1 }}>
              <Skeleton variant="circular" width={172} height={172} />
              <Stack spacing={1.25} sx={{ width: "100%" }}>
                {Array.from({ length: 4 }).map((_, idx) => (
                  <Skeleton key={idx} variant="rounded" height={24} />
                ))}
              </Stack>
            </Stack>
          ) : categoryDistribution.error && allCategories.length === 0 ? null : allCategories.length ===
              0 || totalCategoryDocs === 0 ? (
            <Box
              sx={{
                py: 5,
                px: 2,
                textAlign: "center",
                borderRadius: 2,
                border: "1px dashed",
                borderColor: "divider",
              }}
            >
              <DonutLargeOutlinedIcon
                sx={{ fontSize: 36, color: "text.disabled", mb: 1 }}
                aria-hidden="true"
              />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                No categorized documents yet
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Category distribution counts will display once visible documents are archived.
              </Typography>
            </Box>
          ) : (
            <>
              <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
                <PieChart
                  colors={allCategories.map(
                    (c) => colorByCategoryId.get(c.category_id) ?? palette.primary.main
                  )}
                  margin={PIE_MARGIN}
                  series={pieSeries}
                  height={200}
                  width={200}
                  hideLegend
                >
                  <DonutCenterLabel
                    primary={totalCategoryDocs.toLocaleString()}
                    secondary="Documents"
                  />
                </PieChart>
              </Box>

              {categoryDistribution.data.length === 0 ? (
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block", textAlign: "center" }}>
                  No categories match &ldquo;{categorySearch}&rdquo;.
                </Typography>
              ) : (
                <Stack spacing={1.25} sx={{ maxHeight: 240, overflowY: "auto", pr: 0.5 }}>
                  {categoryDistribution.data.map((cat) => {
                    const color = colorByCategoryId.get(cat.category_id) ?? palette.primary.main;
                    const pct =
                      totalCategoryDocs > 0
                        ? Number(((cat.count * 100) / totalCategoryDocs).toFixed(1))
                        : 0;
                    return (
                      <Stack key={cat.category_id} direction="row" sx={{ alignItems: "center", gap: 1.25 }}>
                        <Box
                          aria-hidden="true"
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: "50%",
                            bgcolor: color,
                            flexShrink: 0,
                          }}
                        />
                        <Stack sx={{ gap: 0.4, flexGrow: 1, minWidth: 0 }}>
                          <Stack
                            direction="row"
                            sx={{ justifyContent: "space-between", alignItems: "center", gap: 1 }}
                          >
                            <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: "0.82rem" }}>
                              {cat.label}
                            </Typography>
                            <Typography
                              variant="caption"
                              sx={{ color: "text.secondary", fontWeight: 700, whiteSpace: "nowrap" }}
                            >
                              {cat.count.toLocaleString()} ({pct}%)
                            </Typography>
                          </Stack>
                          <LinearProgress
                            variant="determinate"
                            value={Math.min(100, pct)}
                            aria-label={`${cat.label}: ${pct}%`}
                            sx={{
                              height: 6,
                              borderRadius: 99,
                              [`& .${linearProgressClasses.bar}`]: {
                                backgroundColor: color,
                              },
                            }}
                          />
                        </Stack>
                      </Stack>
                    );
                  })}
                </Stack>
              )}
            </>
          )}
        </Paper>
      </Grid>

      {/* Right: Citation Surges + Classification Verification Quality */}
      <Grid size={{ xs: 12, lg: 6 }} sx={{ minWidth: 0 }}>
        <Stack spacing={2.5} sx={{ height: "100%" }}>
          {/* Citation Surge Leaderboard */}
          <Paper
            component="section"
            aria-label="Citation surge leaderboard"
            variant="outlined"
            sx={{
              p: { xs: 2, sm: 2.5 },
              borderRadius: 2,
              borderColor: "divider",
              bgcolor: "background.paper",
              flex: 1,
            }}
          >
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 1,
                flexWrap: "wrap",
                mb: 1.5,
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <InsightsOutlinedIcon sx={{ color: "primary.main", fontSize: 20 }} aria-hidden="true" />
                <Box>
                  <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                    Citation Surge Insights
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    Categories exceeding +{minChange}% MoM &amp; ≥{minReplies} cited replies/period
                  </Typography>
                </Box>
              </Stack>

              {!insights.isLoading && !insights.error && surgeItems.length > 0 && (
                <Chip
                  size="small"
                  color="primary"
                  icon={<TrendingUpRoundedIcon sx={{ fontSize: 14 }} />}
                  label={`${surgeItems.length} surging`}
                  sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
                />
              )}
            </Box>

            {insights.error && (
              <Alert
                severity="error"
                sx={{ mb: 1.5, borderRadius: 2 }}
                action={
                  <Button
                    color="inherit"
                    size="small"
                    startIcon={<RefreshRoundedIcon fontSize="small" />}
                    onClick={onRetryInsights}
                  >
                    Retry
                  </Button>
                }
              >
                {insights.error}
              </Alert>
            )}

            {insights.isLoading ? (
              <Stack spacing={1}>
                {Array.from({ length: 3 }).map((_, idx) => (
                  <Skeleton key={idx} variant="rounded" height={44} />
                ))}
              </Stack>
            ) : !insights.error && surgeItems.length === 0 ? (
              <Box
                sx={{
                  py: 3,
                  px: 2,
                  textAlign: "center",
                  borderRadius: 1.5,
                  border: "1px dashed",
                  borderColor: "divider",
                }}
              >
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  No categories currently exceed the +{minChange}% citation surge threshold with at
                  least {minReplies} cited replies in both comparison periods.
                </Typography>
              </Box>
            ) : !insights.error ? (
              <Stack spacing={1} sx={{ maxHeight: 220, overflowY: "auto", pr: 0.5 }}>
                {surgeItems.map((item) => (
                  <Paper
                    key={item.category_id}
                    variant="outlined"
                    sx={{
                      px: 1.5,
                      py: 1,
                      borderRadius: 1.5,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 1.5,
                      bgcolor: "background.default",
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 700, fontSize: "0.82rem" }}>
                        {item.category}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        {item.cited_replies.current.toLocaleString()} cited replies vs{" "}
                        {item.cited_replies.previous.toLocaleString()} prior period
                      </Typography>
                    </Box>
                    <Chip
                      size="small"
                      color="success"
                      variant="outlined"
                      icon={<TrendingUpRoundedIcon sx={{ fontSize: 13 }} />}
                      label={formatSignedPercent(item.cited_replies.change_percent) ?? "—"}
                      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, flexShrink: 0 }}
                    />
                  </Paper>
                ))}
              </Stack>
            ) : null}
          </Paper>

          {/* Classification Quality Breakdown */}
          <Paper
            component="section"
            aria-label="Classification verification quality"
            variant="outlined"
            sx={{
              p: { xs: 2, sm: 2.5 },
              borderRadius: 2,
              borderColor: "divider",
              bgcolor: "background.paper",
            }}
          >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1.5 }}>
              <VerifiedUserOutlinedIcon sx={{ color: "success.main", fontSize: 20 }} aria-hidden="true" />
              <Box>
                <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Classification Verification Quality
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  ML ensemble predictions compared against latest human-verified labels
                </Typography>
              </Box>
            </Stack>

            {classificationQuality.error ? (
              <Alert
                severity="error"
                sx={{ borderRadius: 2 }}
                action={
                  <Button
                    color="inherit"
                    size="small"
                    startIcon={<RefreshRoundedIcon fontSize="small" />}
                    onClick={onRetryQuality}
                  >
                    Retry
                  </Button>
                }
              >
                {classificationQuality.error}
              </Alert>
            ) : classificationQuality.isLoading ? (
              <Stack spacing={1}>
                <Skeleton variant="rounded" height={24} />
                <Skeleton variant="rounded" height={48} />
              </Stack>
            ) : (
              <Stack spacing={1.5}>
                <Box>
                  <Stack direction="row" sx={{ justifyContent: "space-between", mb: 0.5 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                      Human–Model Agreement Rate
                    </Typography>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: "success.main" }}>
                      {quality && quality.agreement_percent !== null
                        ? `${quality.agreement_percent.toFixed(1)}%`
                        : "Not enough data"}
                    </Typography>
                  </Stack>
                  <LinearProgress
                    variant="determinate"
                    color="success"
                    value={quality?.agreement_percent ?? 0}
                    aria-label="Human and ensemble classification agreement percentage"
                    sx={{ height: 8, borderRadius: 99 }}
                  />
                </Box>

                <Divider />

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, 1fr)",
                    gap: 1,
                    textAlign: "center",
                  }}
                >
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 800 }}>
                      {quality ? quality.reviewed_versions.toLocaleString() : "0"}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      Human Verified
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "success.main" }}>
                      {quality ? quality.matches.toLocaleString() : "0"}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      Matched Model
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: "warning.main" }}>
                      {overridesCount.toLocaleString()}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      Human Overrides
                    </Typography>
                  </Box>
                </Box>
              </Stack>
            )}
          </Paper>
        </Stack>
      </Grid>
    </Grid>
  );
}
