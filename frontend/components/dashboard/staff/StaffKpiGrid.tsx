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
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { DashboardAnalytics } from "@/lib/dashboardApi";

interface StaffKpiGridProps {
  analytics: DashboardAnalytics | null;
  isAnalyticsLoading: boolean;
  analyticsError: string | null;
  onRetryAnalytics: () => void;
  bookmarksCount: number;
  hasMoreBookmarks: boolean;
  isBookmarksLoading: boolean;
  bookmarksError: string | null;
}

export default function StaffKpiGrid({
  analytics,
  isAnalyticsLoading,
  analyticsError,
  onRetryAnalytics,
  bookmarksCount,
  hasMoreBookmarks,
  isBookmarksLoading,
  bookmarksError,
}: StaffKpiGridProps) {
  const formattedBookmarks = hasMoreBookmarks
    ? `${bookmarksCount.toLocaleString()}+`
    : bookmarksCount.toLocaleString();

  return (
    <Box component="section" aria-label="Dashboard summary metrics">
      {analyticsError && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<RefreshRoundedIcon fontSize="small" />}
              onClick={onRetryAnalytics}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Retry
            </Button>
          }
        >
          {analyticsError}
        </Alert>
      )}

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  ARCHIVED DOCUMENTS
                </Typography>
                <FolderOutlinedIcon fontSize="small" sx={{ color: "primary.main" }} aria-hidden="true" />
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {isAnalyticsLoading ? (
                  <Skeleton width={80} />
                ) : analytics ? (
                  analytics.archived_documents.toLocaleString()
                ) : (
                  "—"
                )}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Accessible archived records
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  AI INQUIRIES RESOLVED
                </Typography>
                <AutoAwesomeOutlinedIcon fontSize="small" sx={{ color: "success.main" }} aria-hidden="true" />
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {isAnalyticsLoading ? (
                  <Skeleton width={56} />
                ) : analytics ? (
                  analytics.ai_inquiries_resolved.toLocaleString()
                ) : (
                  "—"
                )}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Replies backed by document citations
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  RECENT UPLOADS (7D)
                </Typography>
                <DescriptionOutlinedIcon fontSize="small" sx={{ color: "info.main" }} aria-hidden="true" />
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {isAnalyticsLoading ? (
                  <Skeleton width={48} />
                ) : analytics ? (
                  analytics.recent_uploads.toLocaleString()
                ) : (
                  "—"
                )}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                New accessible records in the last 7 days
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                  BOOKMARKED DIRECTIVES
                </Typography>
                <BookmarkBorderRoundedIcon fontSize="small" sx={{ color: "warning.main" }} aria-hidden="true" />
              </Box>
              <Typography variant="h4" sx={{ fontWeight: 800 }}>
                {isBookmarksLoading ? (
                  <Skeleton width={48} />
                ) : bookmarksError ? (
                  "—"
                ) : (
                  formattedBookmarks
                )}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                {hasMoreBookmarks ? "Showing loaded bookmarks" : "Saved for quick reference"}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
}
