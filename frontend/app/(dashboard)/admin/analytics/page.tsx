"use client";

import React, { useState } from "react";
import type {} from "@mui/x-charts/themeAugmentation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CssBaseline from "@mui/material/CssBaseline";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { chartsCustomizations } from "@/theme/customizations";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";

import {
  formatReportingWindow,
  useAdminAnalytics,
} from "@/components/admin/analytics/useAdminAnalytics";
import AnalyticsKpiStrip from "@/components/admin/analytics/AnalyticsKpiStrip";
import UsageTrendSection from "@/components/admin/analytics/UsageTrendSection";
import OfficeAnalyticsSection from "@/components/admin/analytics/OfficeAnalyticsSection";
import CategoryAndInsightsSection from "@/components/admin/analytics/CategoryAndInsightsSection";
import PlannedTelemetrySection from "@/components/admin/analytics/PlannedTelemetrySection";

export default function AdminAnalyticsPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const {
    isAuthLoading,
    isAuthorized,
    isAnyFetching,
    months,
    setMonths,
    summary,
    activityTrend,
    trendTotals,
    categoryDistribution,
    allCategories,
    categorySearch,
    setCategorySearch,
    officeActivity,
    allOfficeRows,
    officeSearch,
    setOfficeSearch,
    officeSort,
    setOfficeSort,
    insights,
    classificationQuality,
    refreshAll,
    refreshSummary,
    refreshActivityTrend,
    refreshCategoryDistribution,
    refreshOfficeActivity,
    refreshInsights,
    refreshClassificationQuality,
  } = useAdminAnalytics();

  const [liveStatusMessage, setLiveStatusMessage] = useState("");
  const reportingWindowText = formatReportingWindow(summary.data?.periods);

  const handleRefreshAll = async () => {
    setLiveStatusMessage("Refreshing usage analytics...");
    await refreshAll();
    setLiveStatusMessage("Usage analytics refreshed.");
  };

  return (
    <AppTheme {...props} themeComponents={chartsCustomizations}>
      <CssBaseline enableColorScheme />
      <Box sx={{ display: "flex", minHeight: "100dvh", width: "100%", overflowX: "hidden" }}>
        <SideMenu currentRole={effectiveRole} />

        <Box
          component="main"
          sx={(theme) => ({
            flexGrow: 1,
            minWidth: 0,
            minHeight: "100dvh",
            backgroundColor: theme.vars
              ? `rgba(${theme.vars.palette.background.defaultChannel} / 1)`
              : alpha(theme.palette.background.default, 1),
            display: "flex",
            flexDirection: "column",
            px: { xs: 2, sm: 3 },
            pb: 4,
            pt: { xs: 8, md: 1.5 },
          })}
        >
          <Box sx={{ flexShrink: 0, mb: 1 }}>
            <DashboardNavbar currentRole={effectiveRole} />
          </Box>

          {/* Screen-reader status announcements */}
          <Box
            role="status"
            aria-live="polite"
            sx={{
              position: "absolute",
              width: 1,
              height: 1,
              overflow: "hidden",
              clip: "rect(0 0 0 0)",
              whiteSpace: "nowrap",
            }}
          >
            {liveStatusMessage}
          </Box>

          {!isAuthLoading && !isAuthorized ? (
            <Box sx={{ width: "100%", py: 2, maxWidth: 720 }}>
              <Alert severity="warning" sx={{ borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  Administrator privileges required
                </Typography>
                <Typography variant="body2">
                  Usage Analytics is restricted to authorized administrators and Super Admin
                  accounts. Sign in with an administrator account to inspect system-wide usage
                  trends.
                </Typography>
              </Alert>
            </Box>
          ) : (
            <Stack spacing={2.5} sx={{ width: "100%", maxWidth: 1440, mx: "auto" }}>
              {/* Header */}
              <Box
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  justifyContent: "space-between",
                  alignItems: { xs: "stretch", sm: "center" },
                  gap: 1.5,
                  pt: 0.5,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography component="h1" variant="h5" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                    Usage Analytics
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    Deep-dive trends for document digitization, AI inquiries, office adoption, and
                    citation surges
                  </Typography>
                  {reportingWindowText && (
                    <Stack direction="row" spacing={0.6} sx={{ alignItems: "center", mt: 0.5 }}>
                      <CalendarTodayOutlinedIcon
                        sx={{ fontSize: 13, color: "text.secondary" }}
                        aria-hidden="true"
                      />
                      <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.72rem" }}>
                        {reportingWindowText} ({activityTrend.data?.timezone ?? "Asia/Manila"})
                      </Typography>
                    </Stack>
                  )}
                </Box>

                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    disabled={isAnyFetching}
                    onClick={() => void handleRefreshAll()}
                    startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                    sx={{ borderColor: "divider", color: "text.secondary" }}
                  >
                    Refresh
                  </Button>
                </Stack>
              </Box>

              {/* 1. Executive KPI Strip */}
              <AnalyticsKpiStrip
                summary={summary}
                classificationQuality={classificationQuality}
                trendTotals={trendTotals}
                trendLoading={activityTrend.isLoading}
                trendError={activityTrend.error}
                months={months}
                onRetrySummary={refreshSummary}
                onRetryQuality={refreshClassificationQuality}
              />

              {isAnyFetching && !summary.isLoading && !activityTrend.isLoading && (
                <LinearProgress sx={{ borderRadius: 1 }} />
              )}

              {/* 2. Monthly Activity & Grounding Trends (3M / 6M / 12M / 24M) */}
              <UsageTrendSection
                section={activityTrend}
                totals={trendTotals}
                months={months}
                onChangeMonths={setMonths}
                onRetry={refreshActivityTrend}
              />

              {/* 3. Office Adoption & Upload Productivity */}
              <OfficeAnalyticsSection
                section={officeActivity}
                allOfficeRows={allOfficeRows}
                searchQuery={officeSearch}
                onSearchChange={setOfficeSearch}
                sortKey={officeSort}
                onSortChange={setOfficeSort}
                onRetry={refreshOfficeActivity}
              />

              {/* 4. Category Coverage, Citation Surges & Classification Verification Quality */}
              <CategoryAndInsightsSection
                categoryDistribution={categoryDistribution}
                allCategories={allCategories}
                categorySearch={categorySearch}
                onCategorySearchChange={setCategorySearch}
                onRetryCategories={refreshCategoryDistribution}
                insights={insights}
                onRetryInsights={refreshInsights}
                classificationQuality={classificationQuality}
                onRetryQuality={refreshClassificationQuality}
              />

              {/* 5. Planned AI & Search Telemetry (Pending Backend API) */}
              <PlannedTelemetrySection />
            </Stack>
          )}
        </Box>
      </Box>
    </AppTheme>
  );
}
