"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Grid from "@mui/material/Grid";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import AssignmentTurnedInOutlinedIcon from "@mui/icons-material/AssignmentTurnedInOutlined";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import TextSnippetOutlinedIcon from "@mui/icons-material/TextSnippetOutlined";
import type { ReviewSummary } from "@/lib/adminDashboardApi";

interface AdminReviewSummaryCardProps {
  reviewSummary: ReviewSummary | null;
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function AdminReviewSummaryCard({
  reviewSummary,
  isLoading,
  error,
  onRetry,
}: AdminReviewSummaryCardProps) {
  const totalAttention = reviewSummary?.total_needing_attention ?? 0;

  const items = [
    {
      key: "pending_archive_review",
      label: "Pending Archive Review",
      value: reviewSummary?.pending_archive_review ?? 0,
      icon: <FactCheckOutlinedIcon fontSize="small" sx={{ color: "warning.main" }} aria-hidden="true" />,
      tone: "warning.main",
    },
    {
      key: "failed_archiving",
      label: "Failed Archiving",
      value: reviewSummary?.failed_archiving ?? 0,
      icon: <ErrorOutlineRoundedIcon fontSize="small" sx={{ color: "error.main" }} aria-hidden="true" />,
      tone: "error.main",
    },
    {
      key: "classification_review",
      label: "Classification Review",
      value: reviewSummary?.classification_review ?? 0,
      icon: <CategoryOutlinedIcon fontSize="small" sx={{ color: "info.main" }} aria-hidden="true" />,
      tone: "info.main",
    },
    {
      key: "text_review",
      label: "Text Verification",
      value: reviewSummary?.text_review ?? 0,
      icon: <TextSnippetOutlinedIcon fontSize="small" sx={{ color: "primary.main" }} aria-hidden="true" />,
      tone: "primary.main",
    },
  ];

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
      <CardContent
        sx={{
          p: { xs: 2, sm: 2.5 },
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.25,
            mb: 2,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                Review Queue Summary
              </Typography>
              {!isLoading && !error && (
                <Chip
                  size="small"
                  color={totalAttention > 0 ? "warning" : "success"}
                  variant={totalAttention > 0 ? "filled" : "outlined"}
                  label={
                    totalAttention > 0
                      ? `${totalAttention.toLocaleString()} needing attention`
                      : "All clear"
                  }
                  sx={{ fontWeight: 700, fontSize: "0.72rem", height: 22 }}
                />
              )}
            </Box>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Distinct current documents awaiting archive, classification, or text verification
            </Typography>
          </Box>

          <Button
            component={Link}
            href="/archive-review"
            size="small"
            variant="outlined"
            endIcon={<ArrowForwardRoundedIcon />}
            sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 700, flexShrink: 0 }}
          >
            Open Archive Review
          </Button>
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
          <Grid container spacing={1.5}>
            {[1, 2, 3, 4].map((item) => (
              <Grid key={item} size={{ xs: 12, sm: 6 }}>
                <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                  <Skeleton width="60%" height={18} />
                  <Skeleton width="35%" height={30} sx={{ mt: 0.5 }} />
                </Paper>
              </Grid>
            ))}
          </Grid>
        ) : !error && totalAttention === 0 ? (
          <Box
            sx={{
              py: 3.5,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <AssignmentTurnedInOutlinedIcon
              sx={{ fontSize: 32, color: "success.main", mb: 0.75 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No documents currently require review
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Archive proposals, classifications, and OCR text checks are all up to date.
            </Typography>
          </Box>
        ) : (
          <Grid container spacing={1.5}>
            {items.map((item) => (
              <Grid key={item.key} size={{ xs: 12, sm: 6 }}>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.5,
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
                    {item.icon}
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 600, color: "text.primary", overflowWrap: "anywhere" }}
                    >
                      {item.label}
                    </Typography>
                  </Box>
                  <Typography
                    variant="h6"
                    component="p"
                    sx={{
                      fontWeight: 800,
                      color: item.value > 0 ? item.tone : "text.secondary",
                      flexShrink: 0,
                    }}
                  >
                    {item.value.toLocaleString()}
                  </Typography>
                </Paper>
              </Grid>
            ))}
          </Grid>
        )}

        {!isLoading && !error && totalAttention > 0 && (
          <Typography
            variant="caption"
            sx={{ color: "text.secondary", display: "block", mt: "auto", pt: 2 }}
          >
            Documents may appear in multiple review categories; the header badge counts each
            affected document once.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
