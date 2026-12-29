"use client";

import React, { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CssBaseline from "@mui/material/CssBaseline";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import SettingsBrightnessOutlinedIcon from "@mui/icons-material/SettingsBrightnessOutlined";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";

import { useOfficeSettings } from "@/components/settings/useOfficeSettings";
import CategoriesTaxonomySection from "@/components/settings/CategoriesTaxonomySection";
import OfficeOverviewSection from "@/components/settings/OfficeOverviewSection";
import SecurityPolicySection from "@/components/settings/SecurityPolicySection";
import PlannedConfigSection from "@/components/settings/PlannedConfigSection";
import PersonalPreferencesCard from "@/components/settings/PersonalPreferencesCard";

type SettingsTabIndex = 0 | 1 | 2 | 3 | 4;
type SettingsTabSlug = "taxonomy" | "offices" | "security" | "integrations" | "preferences";

const TAB_SLUGS: readonly SettingsTabSlug[] = [
  "taxonomy",
  "offices",
  "security",
  "integrations",
  "preferences",
];

function slugToTabIndex(slug: string | null): SettingsTabIndex {
  const idx = slug ? TAB_SLUGS.indexOf(slug as SettingsTabSlug) : -1;
  return idx >= 0 ? (idx as SettingsTabIndex) : 0;
}

interface NoticeState {
  message: string;
  severity: "success" | "error" | "info";
}

export default function OfficeSettingsPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const [activeTab, setActiveTab] = useState<SettingsTabIndex>(0);
  const [notice, setNotice] = useState<NoticeState | null>(null);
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

  const handleSelectTab = useCallback((next: SettingsTabIndex) => {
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
    isAdmin,
    isAnyFetching,
    categories,
    totalCategoriesCount,
    categorySearch,
    setCategorySearch,
    isMutatingCategory,
    createCategory,
    renameCategory,
    deleteCategory,
    refreshCategories,
    documentTypes,
    refreshDocumentTypes,
    officeActivity,
    refreshOfficeActivity,
    refreshAll,
  } = useOfficeSettings({ officeActivityEnabled: activeTab === 1 });

  const handleNotify = useCallback(
    (message: string, severity: "success" | "error" | "info" = "success") => {
      setNotice({ message, severity });
      setLiveStatusMessage(message);
    },
    []
  );

  const handleRefreshAll = async () => {
    setLiveStatusMessage("Refreshing office settings data...");
    await refreshAll();
    setLiveStatusMessage("Office settings data refreshed.");
  };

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
                    {isAdmin ? "Office & System Settings" : "Workspace Settings"}
                  </Typography>
                  {isAdmin && (
                    <Chip
                      icon={<TuneRoundedIcon sx={{ fontSize: 14 }} />}
                      label="Administrator"
                      size="small"
                      color="primary"
                      variant="outlined"
                      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                    />
                  )}
                </Stack>
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                  {isAdmin
                    ? "Manage document categories, review classification taxonomies, inspect active offices, and verify enforced security policies"
                    : "Manage your display theme preference and review your active session guardrails"}
                </Typography>
              </Box>

              {isAdmin && (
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
              )}
            </Box>

            {isAdmin && isAnyFetching && !categories.isLoading && (
              <LinearProgress sx={{ borderRadius: 1 }} />
            )}

            {/* Non-admin Staff View vs. Admin Settings Workspace */}
            {!isAuthLoading && !isAdmin ? (
              <PersonalPreferencesCard user={user} showAdminRestrictionNotice />
            ) : (
              <Paper
                variant="outlined"
                sx={{
                  borderRadius: 2,
                  borderColor: "divider",
                  bgcolor: "background.paper",
                  overflow: "hidden",
                }}
              >
                <Box
                  sx={{
                    borderBottom: "1px solid",
                    borderColor: "divider",
                    px: { xs: 1, sm: 2 },
                  }}
                >
                  <Tabs
                    value={activeTab}
                    onChange={(_, next: SettingsTabIndex) => handleSelectTab(next)}
                    variant="scrollable"
                    scrollButtons="auto"
                    allowScrollButtonsMobile
                    aria-label="Office settings sections"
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
                      id="settings-tab-0"
                      aria-controls="settings-tabpanel-0"
                      icon={<CategoryOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label={`Categories & Taxonomy (${totalCategoriesCount})`}
                    />
                    <Tab
                      id="settings-tab-1"
                      aria-controls="settings-tabpanel-1"
                      icon={<BusinessOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="Offices & Guardrails"
                    />
                    <Tab
                      id="settings-tab-2"
                      aria-controls="settings-tabpanel-2"
                      icon={<SecurityOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="Security & Clearance"
                    />
                    <Tab
                      id="settings-tab-3"
                      aria-controls="settings-tabpanel-3"
                      icon={<TuneRoundedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="AI & Integrations"
                    />
                    <Tab
                      id="settings-tab-4"
                      aria-controls="settings-tabpanel-4"
                      icon={<SettingsBrightnessOutlinedIcon sx={{ fontSize: 17 }} />}
                      iconPosition="start"
                      label="My Preferences"
                    />
                  </Tabs>
                </Box>

                <Box sx={{ p: { xs: 1.5, sm: 2.5 } }}>
                  <Box
                    role="tabpanel"
                    id="settings-tabpanel-0"
                    aria-labelledby="settings-tab-0"
                    hidden={activeTab !== 0}
                  >
                    {activeTab === 0 && (
                      <CategoriesTaxonomySection
                        categories={categories}
                        totalCategoriesCount={totalCategoriesCount}
                        searchQuery={categorySearch}
                        onSearchChange={setCategorySearch}
                        isMutating={isMutatingCategory}
                        onCreateCategory={createCategory}
                        onRenameCategory={renameCategory}
                        onDeleteCategory={deleteCategory}
                        onRetryCategories={refreshCategories}
                        documentTypes={documentTypes}
                        onRetryDocumentTypes={refreshDocumentTypes}
                        onNotify={handleNotify}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="settings-tabpanel-1"
                    aria-labelledby="settings-tab-1"
                    hidden={activeTab !== 1}
                  >
                    {activeTab === 1 && (
                      <OfficeOverviewSection
                        officeActivity={officeActivity}
                        onRetryOffices={refreshOfficeActivity}
                      />
                    )}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="settings-tabpanel-2"
                    aria-labelledby="settings-tab-2"
                    hidden={activeTab !== 2}
                  >
                    {activeTab === 2 && <SecurityPolicySection />}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="settings-tabpanel-3"
                    aria-labelledby="settings-tab-3"
                    hidden={activeTab !== 3}
                  >
                    {activeTab === 3 && <PlannedConfigSection />}
                  </Box>

                  <Box
                    role="tabpanel"
                    id="settings-tabpanel-4"
                    aria-labelledby="settings-tab-4"
                    hidden={activeTab !== 4}
                  >
                    {activeTab === 4 && <PersonalPreferencesCard user={user} />}
                  </Box>
                </Box>
              </Paper>
            )}
          </Stack>

          {/* Action Feedback Snackbar */}
          <Snackbar
            open={Boolean(notice)}
            autoHideDuration={4500}
            onClose={() => setNotice(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
          >
            {notice ? (
              <Alert
                onClose={() => setNotice(null)}
                severity={notice.severity}
                variant="filled"
                sx={{ width: "100%", borderRadius: 1.5, fontSize: "0.82rem" }}
              >
                {notice.message}
              </Alert>
            ) : undefined}
          </Snackbar>
        </Box>
      </Box>
    </AppTheme>
  );
}
