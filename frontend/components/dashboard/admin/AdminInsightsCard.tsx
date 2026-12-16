"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InsightsOutlinedIcon from "@mui/icons-material/InsightsOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import TrendingUpRoundedIcon from "@mui/icons-material/TrendingUpRounded";
import type { AdminInsights } from "@/lib/adminDashboardApi";
import { formatSignedPercent } from "./formatUtils";

interface AdminInsightsCardProps {
  insights: AdminInsights | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function AdminInsightsCard({
  insights,
  isLoading,
  error,
  onRetry,
}: AdminInsightsCardProps) {
  const items = insights?.insights ?? [];
  const topInsight = items[0] ?? null;
  const secondaryInsights = items.slice(1);
  const minReplies = insights?.minimum_replies_per_period ?? 5;
  const minChange = insights?.minimum_change_percent ?? 25;

  return (
    <Card
      component="section"
      aria-label="AI semantic retrieval insights"
      variant="outlined"
      sx={{
        borderRadius: 2.5,
        bgcolor: "action.hover",
        borderLeft: "4px solid",
        borderLeftColor: error ? "error.main" : "primary.main",
      }}
    >
      <CardContent
        sx={{
          p: { xs: 2, sm: 2.5 },
          display: "flex",
          alignItems: "flex-start",
          gap: { xs: 1.5, sm: 2 },
        }}
      >
        <InsightsOutlinedIcon
          sx={{ color: error ? "error.main" : "primary.main", mt: 0.25, flexShrink: 0 }}
          aria-hidden="true"
        />

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              mb: 0.75,
              flexWrap: "wrap",
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 800 }}>
                AI Semantic Retrieval Insights
              </Typography>
              {!isLoading && !error && topInsight && (
                <Chip
                  size="small"
                  color="primary"
                  icon={<TrendingUpRoundedIcon fontSize="small" />}
                  label={`${items.length} rising categor${items.length === 1 ? "y" : "ies"}`}
                  sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
                />
              )}
            </Box>

            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Threshold: ≥{minChange}% surge &amp; ≥{minReplies} cited replies/period
            </Typography>
          </Box>

          {error && (
            <Alert
              severity="error"
              sx={{ mt: 1, borderRadius: 2 }}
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
            <Stack spacing={0.75}>
              <Skeleton width="90%" height={20} />
              <Skeleton width="65%" height={18} />
            </Stack>
          ) : !error && topInsight ? (
            <Stack spacing={1.25}>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                Cited AI replies for{" "}
                <Box component="strong" sx={{ color: "text.primary" }}>
                  {topInsight.category}
                </Box>{" "}
                rose by{" "}
                <Box component="strong" sx={{ color: "primary.main" }}>
                  {formatSignedPercent(topInsight.cited_replies.change_percent) ?? "—"}
                </Box>{" "}
                this period ({topInsight.cited_replies.current.toLocaleString()} cited replies vs.{" "}
                {topInsight.cited_replies.previous.toLocaleString()} in the prior comparison window).
                Review recent directives in this category to ensure archival coverage is current.
              </Typography>

              {secondaryInsights.length > 0 && (
                <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                  {secondaryInsights.map((item) => (
                    <Paper
                      key={item.category_id}
                      variant="outlined"
                      sx={{
                        px: 1.25,
                        py: 0.5,
                        borderRadius: 1.5,
                        bgcolor: "background.paper",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.75,
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, color: "text.primary" }}>
                        {item.category}
                      </Typography>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: "success.main" }}>
                        {formatSignedPercent(item.cited_replies.change_percent) ?? "—"}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        ({item.cited_replies.current.toLocaleString()} vs{" "}
                        {item.cited_replies.previous.toLocaleString()})
                      </Typography>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Stack>
          ) : !error ? (
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              No document category currently exceeds the +{minChange}% cited-reply surge threshold
              with at least {minReplies} cited replies in both comparison periods.
            </Typography>
          ) : null}
        </Box>
      </CardContent>
    </Card>
  );
}
