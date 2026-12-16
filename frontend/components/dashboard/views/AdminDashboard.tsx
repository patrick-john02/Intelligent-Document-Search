"use client";

import React, { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import Snackbar from "@mui/material/Snackbar";
import Typography from "@mui/material/Typography";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { getDocument } from "@/lib/documentsApi";
import { STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import type { ArchiveDocument } from "@/components/documents/types";
import DocumentPreviewModal from "@/components/documents/preview/DocumentPreviewModal";

import type { DashboardNotice } from "../hooks/useStaffDashboard";
import { useAdminDashboard } from "../hooks/useAdminDashboard";
import AdminActivityTrendChart from "../admin/AdminActivityTrendChart";
import AdminCategoryDistributionCard from "../admin/AdminCategoryDistributionCard";
import AdminInsightsCard from "../admin/AdminInsightsCard";
import AdminKpiGrid from "../admin/AdminKpiGrid";
import AdminOfficeActivityCard from "../admin/AdminOfficeActivityCard";
import AdminRecentIngestionsCard from "../admin/AdminRecentIngestionsCard";
import AdminReviewSummaryCard from "../admin/AdminReviewSummaryCard";

export default function AdminDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    isAuthLoading,
    isAuthorized,
    trendMonths,
    setTrendMonths,
    hasActiveIngestions,
    summary,
    classificationQuality,
    activityTrend,
    categoryDistribution,
    reviewSummary,
    recentIngestions,
    officeActivity,
    insights,
    refreshSummary,
    refreshClassificationQuality,
    refreshActivityTrend,
    refreshCategoryDistribution,
    refreshReviewSummary,
    refreshRecentIngestions,
    refreshOfficeActivity,
    refreshInsights,
    refreshAll,
  } = useAdminDashboard();

  const [previewDoc, setPreviewDoc] = useState<ArchiveDocument | null>(null);
  const [previewingDocId, setPreviewingDocId] = useState<number | null>(null);
  const [notice, setNotice] = useState<DashboardNotice | null>(null);

  const handlePreviewDocument = useCallback(
    async (documentId: number) => {
      setPreviewingDocId(documentId);
      setNotice(null);
      try {
        const apiDoc = await queryClient.fetchQuery({
          queryKey: queryKeys.documents.detail(documentId),
          queryFn: ({ signal }) => getDocument(documentId, signal),
          staleTime: STALE_TIMES.documentDetail,
        });
        setPreviewDoc(apiDocumentToArchive(apiDoc));
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.status === 404
              ? "This document is no longer available."
              : err.status === 403
              ? "You do not have clearance to open this document."
              : err.message
            : "Could not open document preview. Please try again.";
        setNotice({ message, severity: "error" });
      } finally {
        setPreviewingDocId(null);
      }
    },
    [queryClient]
  );

  const handleClosePreview = useCallback(() => {
    setPreviewDoc(null);
  }, []);

  const handleAskMayumi = useCallback(() => {
    setPreviewDoc(null);
    router.push("/chat");
  }, [router]);

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ""}`.trim()
    : user?.username || "Administrator";

  if (!isAuthLoading && !isAuthorized) {
    return (
      <Box sx={{ width: "100%", py: 2 }}>
        <Alert severity="warning" sx={{ borderRadius: 2 }}>
          Admin privileges are required to view the administrative dashboard.
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ width: "100%", display: "flex", flexDirection: "column", gap: 3 }}>
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", sm: "center" },
          flexDirection: { xs: "column", sm: "row" },
          gap: 1.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>
            Welcome, {displayName}
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Administrative overview of archive activity, classification quality, and review queues
          </Typography>
        </Box>

        <Button
          size="small"
          variant="outlined"
          startIcon={<RefreshRoundedIcon fontSize="small" />}
          onClick={refreshAll}
          sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600, flexShrink: 0 }}
        >
          Refresh Data
        </Button>
      </Box>

      {/* 1. Executive KPI Metric Cards (/api/admin/dashboard + /classification-quality) */}
      <AdminKpiGrid
        summary={summary.data}
        isSummaryLoading={summary.isLoading}
        summaryError={summary.error}
        onRetrySummary={refreshSummary}
        classificationQuality={classificationQuality.data}
        isQualityLoading={classificationQuality.isLoading}
        qualityError={classificationQuality.error}
        onRetryQuality={refreshClassificationQuality}
      />

      {/* 2. System Charts: Activity Trend + Category Distribution */}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <AdminActivityTrendChart
            trend={activityTrend.data}
            isLoading={activityTrend.isLoading}
            error={activityTrend.error}
            months={trendMonths}
            onChangeMonths={setTrendMonths}
            onRetry={refreshActivityTrend}
          />
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <AdminCategoryDistributionCard
            categories={categoryDistribution.data}
            isLoading={categoryDistribution.isLoading}
            error={categoryDistribution.error}
            onRetry={refreshCategoryDistribution}
          />
        </Grid>
      </Grid>

      {/* 3. AI Semantic Retrieval Insights (/insights) */}
      <AdminInsightsCard
        insights={insights.data}
        isLoading={insights.isLoading}
        error={insights.error}
        onRetry={refreshInsights}
      />

      {/* 4. Review Queue Summary + Office Activity */}
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 7 }}>
          <AdminReviewSummaryCard
            reviewSummary={reviewSummary.data}
            isLoading={reviewSummary.isLoading}
            error={reviewSummary.error}
            onRetry={refreshReviewSummary}
          />
        </Grid>
        <Grid size={{ xs: 12, lg: 5 }}>
          <AdminOfficeActivityCard
            offices={officeActivity.data}
            isLoading={officeActivity.isLoading}
            error={officeActivity.error}
            onRetry={refreshOfficeActivity}
          />
        </Grid>
      </Grid>

      {/* 5. Recent Document Ingestions (/recent-ingestions) */}
      <AdminRecentIngestionsCard
        ingestions={recentIngestions.data}
        isLoading={recentIngestions.isLoading}
        error={recentIngestions.error}
        hasActiveIngestions={hasActiveIngestions}
        previewingDocId={previewingDocId}
        onRefresh={refreshRecentIngestions}
        onPreviewDocument={handlePreviewDocument}
      />

      {/* Inline Document Preview Modal */}
      <DocumentPreviewModal
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={handleClosePreview}
        onAskMayumi={handleAskMayumi}
      />

      {/* Feedback Snackbar */}
      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={4000}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {notice ? (
          <Alert
            onClose={() => setNotice(null)}
            severity={notice.severity}
            variant="filled"
            sx={{ width: "100%" }}
          >
            {notice.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
