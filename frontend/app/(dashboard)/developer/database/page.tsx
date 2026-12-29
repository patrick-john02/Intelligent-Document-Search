"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CssBaseline from "@mui/material/CssBaseline";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import DnsOutlinedIcon from "@mui/icons-material/DnsOutlined";
import HubOutlinedIcon from "@mui/icons-material/HubOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";

import { useDatabaseHealth } from "@/components/developer/database/useDatabaseHealth";
import DatabaseKpiStrip from "@/components/developer/database/DatabaseKpiStrip";
import VectorTopologySection from "@/components/developer/database/VectorTopologySection";
import IndexingHealthSection from "@/components/developer/database/IndexingHealthSection";
import DatabaseTelemetryPlaceholder from "@/components/developer/database/DatabaseTelemetryPlaceholder";

type DatabaseTabIndex = 0 | 1 | 2;
type DatabaseTabSlug = "vector" | "indexing" | "telemetry";

const TAB_SLUGS: readonly DatabaseTabSlug[] = ["vector", "indexing", "telemetry"];

function slugToTabIndex(slug: string | null): DatabaseTabIndex {
  const idx = slug ? TAB_SLUGS.indexOf(slug as DatabaseTabSlug) : -1;
  return idx >= 0 ? (idx as DatabaseTabIndex) : 0;
}

export default function DeveloperDatabaseHealthPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const [activeTab, setActiveTab] = useState<DatabaseTabIndex>(0);
  const [liveStatusMessage, setLiveStatusMessage] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveTab(slugToTabIndex(params.get("tab")));
    };
    syncFromUrl();
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  const handleSelectTab = useCallback((next: DatabaseTabIndex) => {
    setActiveTab(next);
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (next === 0) params.delete("tab");
    else params.set("tab", TAB_SLUGS[next]);
    const qs = params.toString() ? `?${params.toString()}` : "";
    window.history.replaceState(null, "", `${window.location.pathname}${qs}`);
  }, []);

  const {
    isAuthLoading,
    isAuthorized,
    isAnyFetching,
    hasActiveIngestions,
    runtime,
    expectedDimensions,
    summary,
    reviewSummary,
    ingestions,
    isIngestionsCapped,
    pipelineBreakdown,
    pipelineFilter,
    setPipelineFilter,
    categoryDistribution,
    refreshAll,
    refreshRuntime,
    refreshSummary,
    refreshReviewSummary,
    refreshIngestions,
    refreshCategoryDistribution,
  } = useDatabaseHealth({ coverageEnabled: activeTab === 1 });

  const handleRefreshAll = async () => {
    setLiveStatusMessage("Refreshing vector and database health data...");
    await refreshAll();
    setLiveStatusMessage("Vector and database health data refreshed.");
  };

  const kpiErrorMessages = [
    summary.error ? `Indexed summary: ${summary.error}` : null,
    runtime.error ? `Runtime config: ${runtime.error}` : null,
    reviewSummary.error ? `Review summary: ${reviewSummary.error}` : null,
    ingestions.error ? `Indexing pipeline: ${ingestions.error}` : null,
  ].filter(Boolean);

  return (
    <AppTheme {...props}>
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
                  Super Admin privileges required
                </Typography>
                <Typography variant="body2">
                  Vector &amp; DB Health diagnostics are restricted to Super Admin / System
                  Engineering accounts. Sign in with a Super Admin account to inspect PostgreSQL,
                  PGVector, and indexing pipeline status.
                </Typography>
              </Alert>
            </Box>
          ) : (
            <Stack spacing={2.5} sx={{ width: "100%", maxWidth: 1440, mx: "auto" }}>
              {/* Page Header */}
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
                  <Stack
                    direction="row"
                    spacing={1}
                    useFlexGap
                    sx={{ alignItems: "center", flexWrap: "wrap" }}
                  >
                    <Typography component="h1" variant="h5" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                      Vector &amp; DB Health
                    </Typography>
                    <Chip
                      icon={<StorageOutlinedIcon sx={{ fontSize: 14 }} />}
                      label="Super Admin"
                      size="small"
                      color="warning"
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                    />
                    {hasActiveIngestions && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="info"
                        icon={<SyncRoundedIcon sx={{ fontSize: 14 }} />}
                        label="Live indexing active"
                        sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
                      />
                    )}
                  </Stack>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    Monitor PGVector embedding configuration, hybrid retrieval routing, recent
                    indexing pipeline health, and database diagnostics
                  </Typography>
                </Box>

                <Stack
                  direction="row"
                  spacing={1}
                  useFlexGap
                  sx={{
                    alignItems: "center",
                    flexWrap: "wrap",
                    justifyContent: { xs: "flex-start", sm: "flex-end" },
                  }}
                >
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
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    component={Link}
                    href="/admin/audit"
                    startIcon={<SecurityOutlinedIcon sx={{ fontSize: 16 }} />}
                  >
                    Open Audit Ledger
                  </Button>
                </Stack>
              </Box>

              {/* Overview KPI Strip */}
              <DatabaseKpiStrip
                summary={summary}
                runtime={runtime}
                expectedDimensions={expectedDimensions}
                reviewSummary={reviewSummary}
                pipelineBreakdown={pipelineBreakdown}
                ingestionsLoading={ingestions.isLoading}
                ingestionsError={ingestions.error}
                onSelectTab={handleSelectTab}
              />

              {kpiErrorMessages.length > 0 && (
                <Alert
                  severity="warning"
                  sx={{ borderRadius: 2 }}
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      onClick={() => {
                        if (summary.error) refreshSummary();
                        if (runtime.error) refreshRuntime();
                        if (reviewSummary.error) refreshReviewSummary();
                        if (ingestions.error) refreshIngestions();
                      }}
                    >
                      Retry
                    </Button>
                  }
                >
                  Some health metrics could not be loaded: {kpiErrorMessages.join(" · ")}
                </Alert>
              )}

              {isAnyFetching && !runtime.isLoading && !summary.isLoading && (
                <LinearProgress sx={{ borderRadius: 1 }} />
              )}

              {/* Engineering Diagnostics Tabs */}
              <Paper
                variant="outlined"
                sx={{
                  borderRadius: 2,
                  borderColor: "divider",
                  bgcolor: "background.paper",
                  overflow: "hidden",
                }}
              >
                <Box sx={{ borderBottom: "1px solid", borderColor: "divider", px: { xs: 1, sm: 2 } }}>
                  <Tabs
                    value={activeTab}
                    onChange={(_, next: DatabaseTabIndex) => handleSelectTab(next)}
                    variant="scrollable"
                    scrollButtons="auto"
                    allowScrollButtonsMobile
                    aria-label="Vector and database health sections"
                    sx={{
                      minHeight: 46,
                      "& .MuiTab-root": {
                        minHeight: 46,
                        textTransform: "none",
                        fontWeight: 700,
                        fontSize: "0.82rem",
                        py: 1,
                      },
                    }}
                  >
                    <Tab
                      id="db-health-tab-0"
                      aria-controls="db-health-tabpanel-0"
                      icon={<HubOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="Vector & Retrieval Stack"
                    />
                    <Tab
                      id="db-health-tab-1"
                      aria-controls="db-health-tabpanel-1"
                      icon={<Inventory2OutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label={`Indexing & Coverage (${pipelineBreakdown.total}${isIngestionsCapped ? "+" : ""})`}
                    />
                    <Tab
                      id="db-health-tab-2"
                      aria-controls="db-health-tabpanel-2"
                      icon={<DnsOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="PostgreSQL, PGVector & Redis"
                    />
                  </Tabs>
                </Box>

                <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
                  <Box
                    role="tabpanel"
                    id="db-health-tabpanel-0"
                    aria-labelledby="db-health-tab-0"
                    hidden={activeTab !== 0}
                  >
                    {activeTab === 0 && (
                      <VectorTopologySection
                        runtime={runtime}
                        expectedDimensions={expectedDimensions}
                        onRetry={refreshRuntime}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="db-health-tabpanel-1"
                    aria-labelledby="db-health-tab-1"
                    hidden={activeTab !== 1}
                  >
                    {activeTab === 1 && (
                      <IndexingHealthSection
                        ingestions={ingestions}
                        isIngestionsCapped={isIngestionsCapped}
                        pipelineBreakdown={pipelineBreakdown}
                        pipelineFilter={pipelineFilter}
                        onFilterChange={setPipelineFilter}
                        onRetryIngestions={refreshIngestions}
                        categoryDistribution={categoryDistribution}
                        onRetryCategories={refreshCategoryDistribution}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="db-health-tabpanel-2"
                    aria-labelledby="db-health-tab-2"
                    hidden={activeTab !== 2}
                  >
                    {activeTab === 2 && <DatabaseTelemetryPlaceholder />}
                  </Box>
                </Box>
              </Paper>
            </Stack>
          )}
        </Box>
      </Box>
    </AppTheme>
  );
}
