"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import FileUploadOutlinedIcon from "@mui/icons-material/FileUploadOutlined";

import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { getDocument } from "@/lib/documentsApi";
import { STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import { ArchiveDocument } from "@/components/documents/types";
import DocumentPreviewModal from "@/components/documents/preview/DocumentPreviewModal";

import { DashboardNotice, useStaffDashboard } from "../hooks/useStaffDashboard";
import BookmarkedDirectivesCard from "../staff/BookmarkedDirectivesCard";
import MyUploadsCard from "../staff/MyUploadsCard";
import RecentCitationsCard from "../staff/RecentCitationsCard";
import RecentDirectivesCard from "../staff/RecentDirectivesCard";
import StaffKpiGrid from "../staff/StaffKpiGrid";

export default function StaffDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    analytics,
    recentDocuments,
    myUploads,
    recentCitations,
    bookmarks,
    bookmarkedIds,
    pendingBookmarkIds,
    hasActiveUploads,
    notice,
    dismissNotice,
    toggleBookmark,
    removeBookmark,
    loadMoreBookmarks,
    refreshAnalytics,
    refreshRecentDocuments,
    refreshMyUploads,
    refreshRecentCitations,
    refreshBookmarks,
  } = useStaffDashboard();

  const [previewDoc, setPreviewDoc] = useState<ArchiveDocument | null>(null);
  const [previewingDocId, setPreviewingDocId] = useState<number | null>(null);
  const [previewNotice, setPreviewNotice] = useState<DashboardNotice | null>(null);

  const handlePreviewDocument = useCallback(
    async (documentId: number) => {
      setPreviewingDocId(documentId);
      setPreviewNotice(null);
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
        setPreviewNotice({ message, severity: "error" });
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

  const activeNotice = previewNotice ?? notice;
  const handleCloseNotice = () => {
    if (previewNotice) {
      setPreviewNotice(null);
    } else {
      dismissNotice();
    }
  };

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ""}`.trim()
    : user?.username || "Staff";

  return (
    <Box sx={{ width: "100%", display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ mb: 0.5 }}>
        <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>
          Welcome, {displayName}
        </Typography>
      </Box>

      {/* 1. Staff KPI Summary Cards */}
      <StaffKpiGrid
        analytics={analytics.data}
        isAnalyticsLoading={analytics.isLoading}
        analyticsError={analytics.error}
        onRetryAnalytics={refreshAnalytics}
        bookmarksCount={bookmarks.data.length}
        hasMoreBookmarks={bookmarks.hasMore}
        isBookmarksLoading={bookmarks.isLoading}
        bookmarksError={bookmarks.error}
      />

      {/* 2. Main Staff Workspace */}
      <Grid container spacing={3}>
        {/* Left (8 Cols on lg+): Recent Archived Directives & My Uploads */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <Stack spacing={3}>
            <RecentDirectivesCard
              documents={recentDocuments.data}
              isLoading={recentDocuments.isLoading}
              error={recentDocuments.error}
              bookmarkedIds={bookmarkedIds}
              pendingBookmarkIds={pendingBookmarkIds}
              previewingDocId={previewingDocId}
              onRetry={refreshRecentDocuments}
              onToggleBookmark={toggleBookmark}
              onPreviewDocument={handlePreviewDocument}
            />

            <MyUploadsCard
              uploads={myUploads.data}
              isLoading={myUploads.isLoading}
              error={myUploads.error}
              hasActiveUploads={hasActiveUploads}
              previewingDocId={previewingDocId}
              onRefresh={refreshMyUploads}
              onPreviewDocument={handlePreviewDocument}
            />
          </Stack>
        </Grid>

        {/* Right (4 Cols on lg+): Bookmarks, Verified AI Citations & Quick Actions */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={3}>
            <BookmarkedDirectivesCard
              bookmarks={bookmarks.data}
              isLoading={bookmarks.isLoading}
              isLoadingMore={bookmarks.isLoadingMore}
              hasMore={bookmarks.hasMore}
              error={bookmarks.error}
              pendingBookmarkIds={pendingBookmarkIds}
              previewingDocId={previewingDocId}
              onRetry={refreshBookmarks}
              onLoadMore={loadMoreBookmarks}
              onRemoveBookmark={removeBookmark}
              onPreviewDocument={handlePreviewDocument}
            />

            <RecentCitationsCard
              citations={recentCitations.data}
              isLoading={recentCitations.isLoading}
              error={recentCitations.error}
              previewingDocId={previewingDocId}
              onRetry={refreshRecentCitations}
              onPreviewDocument={handlePreviewDocument}
            />

            {/* Quick Action Shortcuts */}
            <Card variant="outlined" sx={{ borderRadius: 2.5, bgcolor: "background.paper" }}>
              <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 800, mb: 1.5 }}>
                  Action Shortcuts
                </Typography>
                <Stack spacing={1}>
                  <Button
                    component={Link}
                    href="/chat"
                    variant="contained"
                    color="primary"
                    fullWidth
                    startIcon={<AutoAwesomeOutlinedIcon />}
                    sx={{ justifyContent: "flex-start", borderRadius: 2, textTransform: "none", py: 1 }}
                  >
                    Open AI Research Assistant
                  </Button>
                  <Button
                    component={Link}
                    href="/documents"
                    variant="outlined"
                    fullWidth
                    startIcon={<FileUploadOutlinedIcon />}
                    sx={{ justifyContent: "flex-start", borderRadius: 2, textTransform: "none", py: 1 }}
                  >
                    Digitize &amp; Upload Document
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        </Grid>
      </Grid>

      {/* Inline Document Preview Modal */}
      <DocumentPreviewModal
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={handleClosePreview}
        onAskMayumi={handleAskMayumi}
      />

      {/* Feedback Snackbar */}
      <Snackbar
        open={Boolean(activeNotice)}
        autoHideDuration={4000}
        onClose={handleCloseNotice}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {activeNotice ? (
          <Alert
            onClose={handleCloseNotice}
            severity={activeNotice.severity}
            variant="filled"
            sx={{ width: "100%" }}
          >
            {activeNotice.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
