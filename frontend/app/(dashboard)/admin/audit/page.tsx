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

import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import PolicyOutlinedIcon from "@mui/icons-material/PolicyOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";

import { useAdminAudit } from "@/components/admin/audit/useAdminAudit";
import AuditKpiStrip from "@/components/admin/audit/AuditKpiStrip";
import IngestionLedgerSection from "@/components/admin/audit/IngestionLedgerSection";
import ReviewDecisionsSection from "@/components/admin/audit/ReviewDecisionsSection";
import RetentionVaultSection from "@/components/admin/audit/RetentionVaultSection";
import AccessEventsPlaceholder from "@/components/admin/audit/AccessEventsPlaceholder";
import AuditRecordDrawer, {
  type AuditInspectTarget,
} from "@/components/admin/audit/AuditRecordDrawer";

type AuditTabIndex = 0 | 1 | 2 | 3;
type AuditTabSlug = "ingestions" | "decisions" | "vault" | "events";

const TAB_SLUGS: readonly AuditTabSlug[] = ["ingestions", "decisions", "vault", "events"];

function slugToTabIndex(slug: string | null): AuditTabIndex {
  const idx = slug ? TAB_SLUGS.indexOf(slug as AuditTabSlug) : -1;
  return idx >= 0 ? (idx as AuditTabIndex) : 0;
}

export default function AdminAuditPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const [activeTab, setActiveTab] = useState<AuditTabIndex>(0);
  const [inspectTarget, setInspectTarget] = useState<AuditInspectTarget | null>(null);
  const [liveStatusMessage, setLiveStatusMessage] = useState("");

  // Sync active tab with URL query (?tab=ingestions|decisions|vault|events)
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

  const handleSelectTab = useCallback((next: AuditTabIndex) => {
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
    reviewSummary,
    classificationQuality,
    clearanceBreakdown,
    totalVaultCount,
    ingestions,
    totalIngestionsCount,
    isIngestionsCapped,
    ingestionSearch,
    setIngestionSearch,
    clearanceFilter,
    setClearanceFilter,
    processingFilter,
    setProcessingFilter,
    reviewFilter,
    setReviewFilter,
    officeFilter,
    setOfficeFilter,
    availableOffices,
    activeIngestionFilterCount,
    isIngestionFilterActive,
    resetIngestionFilters,
    reviewDecisions,
    totalDecisionsCount,
    isDecisionsCapped,
    hasLoadedDecisions,
    decisionStatus,
    setDecisionStatus,
    decisionSearch,
    setDecisionSearch,
    retentionVault,
    vaultSearch,
    setVaultSearch,
    vaultClearanceFilter,
    setVaultClearanceFilter,
    isVaultFilterActive,
    resetVaultFilters,
    refreshAll,
    refreshReviewSummary,
    refreshClassificationQuality,
    refreshIngestions,
    refreshReviewDecisions,
    refreshRetentionVault,
  } = useAdminAudit({ reviewDecisionsEnabled: activeTab === 1 });

  const handleRefreshAll = async () => {
    setLiveStatusMessage("Refreshing audit and compliance data...");
    await refreshAll();
    setLiveStatusMessage("Audit and compliance data refreshed.");
  };

  const kpiErrorMessages = [
    reviewSummary.error ? `Review summary: ${reviewSummary.error}` : null,
    classificationQuality.error ? `Classification quality: ${classificationQuality.error}` : null,
    ingestions.error ? `Recent ingestions: ${ingestions.error}` : null,
    retentionVault.error ? `Retention vault: ${retentionVault.error}` : null,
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
                  Administrator privileges required
                </Typography>
                <Typography variant="body2">
                  Audit &amp; Compliance telemetry is restricted to authorized administrators and
                  Super Admin accounts. Sign in with an administrator account or contact your
                  records authority.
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
                  <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                    <Typography component="h1" variant="h5" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                      Audit &amp; Compliance
                    </Typography>
                    {hasActiveIngestions && (
                      <Chip
                        size="small"
                        variant="outlined"
                        color="info"
                        icon={<SyncRoundedIcon sx={{ fontSize: 14 }} />}
                        label="Live pipeline active"
                        sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
                      />
                    )}
                  </Stack>
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    Monitor document ingestions, clearance classifications, human review decisions,
                    and retention vault records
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
                    href="/archive-review"
                    startIcon={<FactCheckOutlinedIcon sx={{ fontSize: 16 }} />}
                  >
                    Open Archive Review
                  </Button>
                </Stack>
              </Box>

              {/* Overview KPI Strip */}
              <AuditKpiStrip
                reviewSummary={reviewSummary}
                classificationQuality={classificationQuality}
                clearanceBreakdown={clearanceBreakdown}
                isIngestionsCapped={isIngestionsCapped}
                ingestionsLoading={ingestions.isLoading}
                ingestionsError={ingestions.error}
                vaultCount={totalVaultCount}
                vaultLoading={retentionVault.isLoading}
                vaultError={retentionVault.error}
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
                        if (reviewSummary.error) refreshReviewSummary();
                        if (classificationQuality.error) refreshClassificationQuality();
                        if (ingestions.error) refreshIngestions();
                        if (retentionVault.error) refreshRetentionVault();
                      }}
                    >
                      Retry
                    </Button>
                  }
                >
                  Some overview metrics could not be loaded: {kpiErrorMessages.join(" · ")}
                </Alert>
              )}

              {isAnyFetching && !ingestions.isLoading && <LinearProgress sx={{ borderRadius: 1 }} />}

              {/* Compliance Sections Tabs */}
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
                    onChange={(_, next: AuditTabIndex) => handleSelectTab(next)}
                    variant="scrollable"
                    scrollButtons="auto"
                    allowScrollButtonsMobile
                    aria-label="Audit and compliance sections"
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
                      id="audit-tab-0"
                      aria-controls="audit-tabpanel-0"
                      icon={<Inventory2OutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label={`Ingestion & Clearance (${totalIngestionsCount}${isIngestionsCapped ? "+" : ""})`}
                    />
                    <Tab
                      id="audit-tab-1"
                      aria-controls="audit-tabpanel-1"
                      icon={<FactCheckOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label={
                        hasLoadedDecisions
                          ? `Review Decisions (${totalDecisionsCount}${isDecisionsCapped ? "+" : ""})`
                          : "Review Decisions"
                      }
                    />
                    <Tab
                      id="audit-tab-2"
                      aria-controls="audit-tabpanel-2"
                      icon={<DeleteSweepOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label={`Retention Vault (${totalVaultCount})`}
                    />
                    <Tab
                      id="audit-tab-3"
                      aria-controls="audit-tabpanel-3"
                      icon={<PolicyOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="Access & Security Events"
                    />
                  </Tabs>
                </Box>

                <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
                  <Box
                    role="tabpanel"
                    id="audit-tabpanel-0"
                    aria-labelledby="audit-tab-0"
                    hidden={activeTab !== 0}
                  >
                    {activeTab === 0 && (
                      <IngestionLedgerSection
                        section={ingestions}
                        totalCount={totalIngestionsCount}
                        isCapped={isIngestionsCapped}
                        selectedVersionId={
                          inspectTarget?.kind === "ingestion"
                            ? inspectTarget.record.version_id
                            : null
                        }
                        searchQuery={ingestionSearch}
                        onSearchChange={setIngestionSearch}
                        clearanceFilter={clearanceFilter}
                        onClearanceChange={setClearanceFilter}
                        processingFilter={processingFilter}
                        onProcessingChange={setProcessingFilter}
                        reviewFilter={reviewFilter}
                        onReviewChange={setReviewFilter}
                        officeFilter={officeFilter}
                        onOfficeChange={setOfficeFilter}
                        availableOffices={availableOffices}
                        activeFilterCount={activeIngestionFilterCount}
                        isFilterActive={isIngestionFilterActive}
                        onResetFilters={resetIngestionFilters}
                        onRetry={refreshIngestions}
                        onInspect={(record) => setInspectTarget({ kind: "ingestion", record })}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="audit-tabpanel-1"
                    aria-labelledby="audit-tab-1"
                    hidden={activeTab !== 1}
                  >
                    {activeTab === 1 && (
                      <ReviewDecisionsSection
                        section={reviewDecisions}
                        totalCount={totalDecisionsCount}
                        isCapped={isDecisionsCapped}
                        selectedProposalId={
                          inspectTarget?.kind === "decision" ? inspectTarget.record.id : null
                        }
                        statusFilter={decisionStatus}
                        onStatusChange={setDecisionStatus}
                        searchQuery={decisionSearch}
                        onSearchChange={setDecisionSearch}
                        onRetry={refreshReviewDecisions}
                        onInspect={(record) => setInspectTarget({ kind: "decision", record })}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="audit-tabpanel-2"
                    aria-labelledby="audit-tab-2"
                    hidden={activeTab !== 2}
                  >
                    {activeTab === 2 && (
                      <RetentionVaultSection
                        section={retentionVault}
                        totalCount={totalVaultCount}
                        selectedDocumentId={
                          inspectTarget?.kind === "vault" ? inspectTarget.record.id : null
                        }
                        searchQuery={vaultSearch}
                        onSearchChange={setVaultSearch}
                        clearanceFilter={vaultClearanceFilter}
                        onClearanceChange={setVaultClearanceFilter}
                        isFilterActive={isVaultFilterActive}
                        onResetFilters={resetVaultFilters}
                        onRetry={refreshRetentionVault}
                        onInspect={(record) => setInspectTarget({ kind: "vault", record })}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="audit-tabpanel-3"
                    aria-labelledby="audit-tab-3"
                    hidden={activeTab !== 3}
                  >
                    {activeTab === 3 && <AccessEventsPlaceholder />}
                  </Box>
                </Box>
              </Paper>
            </Stack>
          )}
        </Box>

        {/* Audit Record Inspector Drawer */}
        <AuditRecordDrawer target={inspectTarget} onClose={() => setInspectTarget(null)} />
      </Box>
    </AppTheme>
  );
}
