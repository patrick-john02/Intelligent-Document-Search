"use client";

import React, { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress, { linearProgressClasses } from "@mui/material/LinearProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { styled, useTheme } from "@mui/material/styles";
import { PieChart } from "@mui/x-charts/PieChart";
import { useDrawingArea } from "@mui/x-charts/hooks";
import DonutLargeOutlinedIcon from "@mui/icons-material/DonutLargeOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import type { CategoryDistributionItem } from "@/lib/adminDashboardApi";

interface AdminCategoryDistributionCardProps {
  categories: CategoryDistributionItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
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

function PieCenterLabel({
  primaryText,
  secondaryText,
}: {
  primaryText: string;
  secondaryText: string;
}) {
  const { width, height, left, top } = useDrawingArea();
  const primaryY = top + height / 2 - 10;
  const secondaryY = primaryY + 22;

  return (
    <>
      <StyledText variant="primary" x={left + width / 2} y={primaryY}>
        {primaryText}
      </StyledText>
      <StyledText variant="secondary" x={left + width / 2} y={secondaryY}>
        {secondaryText}
      </StyledText>
    </>
  );
}

const PIE_MARGIN = { left: 12, right: 12, top: 12, bottom: 12 };

export default function AdminCategoryDistributionCard({
  categories,
  isLoading,
  error,
  onRetry,
}: AdminCategoryDistributionCardProps) {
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

  const totalCount = useMemo(
    () => categories.reduce((sum, item) => sum + item.count, 0),
    [categories]
  );

  const enrichedCategories = useMemo(
    () =>
      categories.map((item, idx) => ({
        ...item,
        color: chartColors[idx % chartColors.length],
        percent: totalCount > 0 ? Math.round((item.count * 100) / totalCount) : 0,
      })),
    [categories, chartColors, totalCount]
  );

  const pieSeries = useMemo(
    () => [
      {
        data: enrichedCategories.map((item) => ({
          id: item.category_id,
          label: item.label,
          value: item.count,
        })),
        innerRadius: 62,
        outerRadius: 88,
        paddingAngle: 1,
        highlightScope: { fade: "global", highlight: "item" } as const,
      },
    ],
    [enrichedCategories]
  );

  return (
    <Card
      variant="outlined"
      sx={{ display: "flex", flexDirection: "column", height: "100%", borderRadius: 2.5 }}
    >
      <CardContent sx={{ p: { xs: 2, sm: 2.5 }, flexGrow: 1 }}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
          Category Distribution
        </Typography>
        <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 1.5 }}>
          Visible documents grouped by archive category
        </Typography>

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
          <Stack spacing={2} sx={{ alignItems: "center", py: 1 }}>
            <Skeleton variant="circular" width={176} height={176} />
            <Stack spacing={1.25} sx={{ width: "100%" }}>
              {[1, 2, 3].map((item) => (
                <Box key={item}>
                  <Skeleton variant="text" width="75%" height={20} />
                  <Skeleton variant="rounded" height={6} />
                </Box>
              ))}
            </Stack>
          </Stack>
        ) : enrichedCategories.length === 0 || totalCount === 0 ? (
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
            <DonutLargeOutlinedIcon
              sx={{ fontSize: 34, color: "text.disabled", mb: 1 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No categorized documents yet
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Archive category counts will display here once visible documents are stored.
            </Typography>
          </Box>
        ) : (
          <>
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                mb: 1.5,
              }}
            >
              <PieChart
                colors={enrichedCategories.map((c) => c.color)}
                margin={PIE_MARGIN}
                series={pieSeries}
                height={208}
                width={208}
                hideLegend
              >
                <PieCenterLabel primaryText={totalCount.toLocaleString()} secondaryText="Total" />
              </PieChart>
            </Box>

            <Stack spacing={1.5}>
              {enrichedCategories.map((category) => (
                <Stack
                  key={category.category_id}
                  direction="row"
                  sx={{ alignItems: "center", gap: 1.25 }}
                >
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      bgcolor: category.color,
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  />
                  <Stack sx={{ gap: 0.5, flexGrow: 1, minWidth: 0 }}>
                    <Stack
                      direction="row"
                      sx={{
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 1.5,
                      }}
                    >
                      <Typography
                        variant="body2"
                        sx={{ fontWeight: 600, overflowWrap: "anywhere" }}
                      >
                        {category.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary", fontWeight: 700, whiteSpace: "nowrap" }}
                      >
                        {category.count.toLocaleString()} ({category.percent}%)
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      aria-label={`${category.label}: ${category.percent}%`}
                      value={category.percent}
                      sx={{
                        height: 6,
                        borderRadius: 99,
                        [`& .${linearProgressClasses.bar}`]: {
                          backgroundColor: category.color,
                        },
                      }}
                    />
                  </Stack>
                </Stack>
              ))}
            </Stack>
          </>
        )}
      </CardContent>
    </Card>
  );
}
