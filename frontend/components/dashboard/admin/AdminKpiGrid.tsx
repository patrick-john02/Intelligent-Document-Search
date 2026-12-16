"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import FolderSharedOutlinedIcon from "@mui/icons-material/FolderSharedOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import type {
  AdminDashboardSummary,
  ClassificationQuality,
} from "@/lib/adminDashboardApi";
import { formatPeriodDeltaText, getChangeColorToken } from "./formatUtils";

interface AdminKpiGridProps {
  summary: AdminDashboardSummary | null;
  isSummaryLoading: boolean;
  summaryError: string | null;
  onRetrySummary: () => void;
  classificationQuality: ClassificationQuality | null;
  isQualityLoading: boolean;
  qualityError: string | null;
  onRetryQuality: () => void;
}

export default function AdminKpiGrid({
  summary,
  isSummaryLoading,
  summaryError,
  onRetrySummary,
  classificationQuality,
  isQualityLoading,
  qualityError,
  onRetryQuality,
}: AdminKpiGridProps) {
  const docDeltaText = formatPeriodDeltaText(summary?.document_records_created, "added");
  const docDeltaColor = getChangeColorToken(
    summary?.document_records_created.change_percent ?? null
  );

  const inquiryDeltaText = formatPeriodDeltaText(summary?.ai_inquiries, "inquiries");
  const inquiryDeltaColor = getChangeColorToken(
    summary?.ai_inquiries.change_percent ?? null
  );

  const agreementDisplay =
    classificationQuality && classificationQuality.agreement_percent !== null
      ? `${classificationQuality.agreement_percent.toFixed(1)}%`
      : "—";

  const agreementSubtext = !classificationQuality
    ? "Awaiting review data"
    : classificationQuality.compared_versions > 0
    ? `${classificationQuality.matches.toLocaleString()} of ${classificationQuality.compared_versions.toLocaleString()} compared`
    : "No comparable human reviews yet";

  const agreementCaption = !classificationQuality
    ? "Agreement with human-verified labels"
    : `${classificationQuality.reviewed_versions.toLocaleString()} human-verified version${
        classificationQuality.reviewed_versions === 1 ? "" : "s"
      }`;

  return (
    <Box component="section" aria-label="Executive dashboard summary metrics">
      {summaryError && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<RefreshRoundedIcon fontSize="small" />}
              onClick={onRetrySummary}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Retry
            </Button>
          }
        >
          {summaryError}
        </Alert>
      )}

      <Grid container spacing={2}>
        {/* Card 1: Total Archived (Indexed) Documents */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  mb: 1,
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  TOTAL ARCHIVED
                </Typography>
                <FolderSharedOutlinedIcon
                  fontSize="small"
                  sx={{ color: "primary.main" }}
                  aria-hidden="true"
                />
              </Box>
              <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
                {isSummaryLoading ? (
                  <Skeleton width={80} />
                ) : summary ? (
                  summary.total_digitalized.toLocaleString()
                ) : (
                  "—"
                )}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: isSummaryLoading ? "text.secondary" : docDeltaColor,
                  fontWeight: 700,
                  display: "block",
                  mt: 0.5,
                }}
              >
                {isSummaryLoading ? <Skeleton width="85%" /> : docDeltaText}
              </Typography>
              <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                Digitized &amp; indexed in AI archive
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Card 2: Active Personnel */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  mb: 1,
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  ACTIVE PERSONNEL
                </Typography>
                <PeopleAltOutlinedIcon
                  fontSize="small"
                  sx={{ color: "info.main" }}
                  aria-hidden="true"
                />
              </Box>
              <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
                {isSummaryLoading ? (
                  <Skeleton width={56} />
                ) : summary ? (
                  summary.active_personnel.toLocaleString()
                ) : (
                  "—"
                )}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: "info.main", fontWeight: 700, display: "block", mt: 0.5 }}
              >
                Current active accounts
              </Typography>
              <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                Active researchers &amp; staff
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Card 3: Monthly AI Queries */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  mb: 1,
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  MONTHLY AI QUERIES
                </Typography>
                <AutoAwesomeOutlinedIcon
                  fontSize="small"
                  sx={{ color: "warning.main" }}
                  aria-hidden="true"
                />
              </Box>
              <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
                {isSummaryLoading ? (
                  <Skeleton width={64} />
                ) : summary ? (
                  summary.monthly_ai_queries.toLocaleString()
                ) : (
                  "—"
                )}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: isSummaryLoading ? "text.secondary" : inquiryDeltaColor,
                  fontWeight: 700,
                  display: "block",
                  mt: 0.5,
                }}
              >
                {isSummaryLoading ? <Skeleton width="85%" /> : inquiryDeltaText}
              </Typography>
              <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                Month-to-date user chat inquiries
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Card 4: Classification Agreement (Human-Verified Labels) */}
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  mb: 1,
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  CLASSIFICATION AGREEMENT
                </Typography>
                <CheckCircleOutlineRoundedIcon
                  fontSize="small"
                  sx={{ color: "success.main" }}
                  aria-hidden="true"
                />
              </Box>
              {qualityError ? (
                <Box sx={{ mt: 0.5 }}>
                  <Typography variant="body2" sx={{ color: "error.main", fontWeight: 600 }}>
                    Unavailable
                  </Typography>
                  <Button
                    size="small"
                    onClick={onRetryQuality}
                    startIcon={<RefreshRoundedIcon fontSize="small" />}
                    sx={{ mt: 0.5, px: 0, textTransform: "none", fontWeight: 600 }}
                  >
                    Retry
                  </Button>
                </Box>
              ) : (
                <>
                  <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
                    {isQualityLoading ? <Skeleton width={72} /> : agreementDisplay}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color:
                        classificationQuality && classificationQuality.agreement_percent !== null
                          ? "success.main"
                          : "text.secondary",
                      fontWeight: 700,
                      display: "block",
                      mt: 0.5,
                    }}
                  >
                    {isQualityLoading ? <Skeleton width="80%" /> : agreementSubtext}
                  </Typography>
                  <Typography variant="caption" sx={{ display: "block", color: "text.secondary" }}>
                    {isQualityLoading ? <Skeleton width="70%" /> : agreementCaption}
                  </Typography>
                </>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
