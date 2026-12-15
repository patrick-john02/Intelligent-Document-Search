"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import Button from "@mui/material/Button";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Pagination from "@mui/material/Pagination";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import CssBaseline from "@mui/material/CssBaseline";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import { getDocument } from "@/lib/documentsApi";
import { searchResultToArchiveDocument } from "@/lib/searchApi";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import { ArchiveDocument, Notice, NoticeSeverity } from "@/components/documents/types";
import DocumentPreviewModal from "@/components/documents/preview/DocumentPreviewModal";
import DocumentAiDrawer, { DocumentAiTarget } from "@/components/documents/DocumentAiDrawer";

import { useSearchWorkspace } from "@/components/search/useSearchWorkspace";
import SearchCommandBar from "@/components/search/SearchCommandBar";
import SearchFacetPanel from "@/components/search/SearchFacetPanel";
import ActiveFiltersBar from "@/components/search/ActiveFiltersBar";
import SearchZeroState from "@/components/search/SearchZeroState";
import MayumiAiSynthesisCard from "@/components/search/MayumiAiSynthesisCard";
import SmartSearchResultCard from "@/components/search/SmartSearchResultCard";
import SearchSplitPaneView from "@/components/search/SearchSplitPaneView";
import SmartSearchSkeleton from "@/components/search/SmartSearchSkeleton";
import { SearchResultItem } from "@/components/search/types";

function SmartSearchWorkspace() {
  const theme = useTheme();
  const isMdUp = useMediaQuery(theme.breakpoints.up("md"));
  const searchInputRef = useRef<HTMLInputElement>(null);

  const {
    state,
    draftQuery,
    setDraftQuery,
    isZeroState,
    activeFacetCount,
    activeFilterChips,
    recentSearches,
    clearRecentSearches,
    categoriesState,
    catalogCount,
    categoryCounts,
    availableCategories,
    availableCabinets,
    clearanceCounts,
    requestState,
    errorMessage,
    filteredResults,
    paginatedResults,
    pageSize,
    totalPages,
    updateState,
    submitSearch,
    clearQuery,
    resetAllFilters,
    retrySearch,
  } = useSearchWorkspace();

  // Ephemeral client UI state (strictly separated from backend data & URL query state)
  const [isDesktopRailOpen, setIsDesktopRailOpen] = useState(true);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ArchiveDocument | null>(null);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [aiTargetDoc, setAiTargetDoc] = useState<DocumentAiTarget | ArchiveDocument | SearchResultItem | null>(
    null
  );
  const [notice, setNotice] = useState<Notice | null>(null);

  const notify = useCallback((message: string, severity: NoticeSeverity = "success") => {
    setNotice({ message, severity });
  }, []);

  // Keyboard shortcuts: Ctrl+K / Cmd+K or "/" focuses the search bar when no overlay/input is active
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (previewDoc || isAiDrawerOpen || isMobileFiltersOpen) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === "/") {
        const active = document.activeElement as HTMLElement | null;
        const isEditable =
          active?.tagName === "INPUT" ||
          active?.tagName === "TEXTAREA" ||
          active?.tagName === "SELECT" ||
          active?.isContentEditable;
        if (!isEditable) {
          e.preventDefault();
          searchInputRef.current?.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewDoc, isAiDrawerOpen, isMobileFiltersOpen]);

  const handleOpenPreview = useCallback((item: SearchResultItem) => {
    setPreviewDoc(searchResultToArchiveDocument(item));
    getDocument(item.id)
      .then((fresh) => {
        setPreviewDoc(apiDocumentToArchive(fresh));
      })
      .catch(() => {
        /* keep mapped search record if detail refresh fails */
      });
  }, []);

  const handleOpenAiDrawer = useCallback((doc: SearchResultItem | ArchiveDocument) => {
    setAiTargetDoc(doc);
    setIsAiDrawerOpen(true);
  }, []);

  // Never render split-pane on small screens even if ?view=split is in the URL
  const effectiveLayout = isMdUp ? state.view : "cards";
  const isLoading = requestState === "loading";

  return (
    <>
      {isZeroState ? (
        <SearchZeroState
          inputRef={searchInputRef}
          draftQuery={draftQuery}
          onDraftQueryChange={setDraftQuery}
          onSubmitSearch={submitSearch}
          onClearSearch={clearQuery}
          searchMode={state.mode}
          onSearchModeChange={(mode) => updateState({ mode }, { resetPage: false })}
          availableCategories={availableCategories}
          categoryCounts={categoryCounts}
          categoriesState={categoriesState}
          catalogCount={catalogCount}
          recentSearches={recentSearches}
          onClearRecentSearches={clearRecentSearches}
          onSelectCategory={(category) => updateState({ category, browseAll: false, page: 1 })}
          onBrowseAll={() => updateState({ browseAll: true, page: 1 })}
        />
      ) : (
        <Box sx={{ width: "100%" }}>
          {/* Compact Sticky Command Header */}
          <Box
            sx={(themeObj) => ({
              position: "sticky",
              top: { xs: 56, md: 0 },
              zIndex: themeObj.zIndex.appBar - 1,
              bgcolor: themeObj.vars
                ? `rgba(${themeObj.vars.palette.background.defaultChannel} / 0.96)`
                : alpha(themeObj.palette.background.default, 0.96),
              backdropFilter: "blur(8px)",
              py: 1.5,
              mb: 2.5,
              borderBottom: "1px solid",
              borderColor: "divider",
            })}
          >
            <SearchCommandBar
              variant="compact"
              inputRef={searchInputRef}
              draftQuery={draftQuery}
              onDraftQueryChange={setDraftQuery}
              onSubmit={submitSearch}
              onClear={clearQuery}
              searchMode={state.mode}
              onSearchModeChange={(mode) => updateState({ mode }, { resetPage: false })}
              activeFacetCount={activeFacetCount}
              isDesktopRailOpen={isDesktopRailOpen}
              onToggleDesktopRail={() => setIsDesktopRailOpen((prev) => !prev)}
              onOpenMobileFilters={() => setIsMobileFiltersOpen(true)}
              isLoading={isLoading}
            />
          </Box>

          {/* Default Desktop Layout: Left Facet Rail (lg+) + Main Results Column */}
          <Box
            sx={{
              display: "flex",
              alignItems: "flex-start",
              gap: 3,
              width: "100%",
            }}
          >
            {/* Desktop Left Facet Rail */}
            {isDesktopRailOpen && (
              <Box
                component="aside"
                aria-label="Filter sidebar"
                sx={{
                  display: { xs: "none", lg: "block" },
                  width: 264,
                  flexShrink: 0,
                  position: "sticky",
                  top: 120,
                  maxHeight: "calc(100vh - 140px)",
                  overflowY: "auto",
                }}
              >
                <Paper
                  elevation={0}
                  variant="outlined"
                  sx={{ p: 2, borderRadius: 2, bgcolor: "background.paper", borderColor: "divider" }}
                >
                  <SearchFacetPanel
                    state={state}
                    availableCategories={availableCategories}
                    availableCabinets={availableCabinets}
                    clearanceCounts={clearanceCounts}
                    activeFacetCount={activeFacetCount}
                    onUpdate={(patch) => updateState(patch)}
                    onResetFilters={() =>
                      updateState({
                        category: "All",
                        clearance: "All",
                        fileType: "All",
                        cabinet: "All",
                        status: "All",
                        fromDate: "",
                        toDate: "",
                        page: 1,
                      })
                    }
                  />
                </Paper>
              </Box>
            )}

            {/* Main Results Column */}
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                maxWidth: effectiveLayout === "cards" ? 960 : "100%",
              }}
            >
              <ActiveFiltersBar
                totalCount={filteredResults.length}
                page={state.page}
                pageSize={pageSize}
                activeQuery={state.query}
                sortBy={state.sort}
                onSortChange={(sort) => updateState({ sort, page: 1 })}
                viewLayout={effectiveLayout}
                onViewLayoutChange={(view) => updateState({ view }, { resetPage: false })}
                activeChips={activeFilterChips}
                onClearAllFilters={resetAllFilters}
                isLoading={isLoading}
              />

              {/* Grounded Mayumi AI Synthesis (Smart Search mode with active query) */}
              {!isLoading &&
                requestState !== "error" &&
                state.mode === "smart" &&
                state.query.trim() &&
                filteredResults.length > 0 && (
                  <MayumiAiSynthesisCard
                    searchQuery={state.query}
                    results={filteredResults}
                    onPreviewDocument={handleOpenPreview}
                    onAskAi={handleOpenAiDrawer}
                    onNotify={notify}
                  />
                )}

              {/* Results Region: Loading / Error / Data / Empty */}
              {isLoading ? (
                <SmartSearchSkeleton count={4} layout={effectiveLayout} />
              ) : requestState === "error" ? (
                <Alert
                  severity="error"
                  variant="outlined"
                  sx={{ borderRadius: 2, alignItems: "center" }}
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      onClick={retrySearch}
                      startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                      sx={{ textTransform: "none", fontWeight: 700 }}
                    >
                      Retry
                    </Button>
                  }
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Could not load search results
                  </Typography>
                  <Typography variant="body2">{errorMessage}</Typography>
                </Alert>
              ) : paginatedResults.length > 0 ? (
                <>
                  {effectiveLayout === "cards" ? (
                    <Stack spacing={1.75} sx={{ width: "100%" }}>
                      {paginatedResults.map((item) => (
                        <SmartSearchResultCard
                          key={item.id}
                          item={item}
                          searchQuery={state.query}
                          onPreview={handleOpenPreview}
                          onAskAi={handleOpenAiDrawer}
                          onNotify={notify}
                        />
                      ))}
                    </Stack>
                  ) : (
                    <SearchSplitPaneView
                      key={`split-page-${state.page}-${state.query}`}
                      results={paginatedResults}
                      searchQuery={state.query}
                      onPreview={handleOpenPreview}
                      onAskAi={handleOpenAiDrawer}
                      onNotify={notify}
                    />
                  )}

                  {totalPages > 1 && (
                    <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
                      <Pagination
                        count={totalPages}
                        page={state.page}
                        onChange={(_, nextPage) => {
                          updateState({ page: nextPage }, { resetPage: false });
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        color="primary"
                        shape="rounded"
                        showFirstButton
                        showLastButton
                      />
                    </Box>
                  )}
                </>
              ) : (
                <Paper
                  elevation={0}
                  variant="outlined"
                  sx={{
                    p: { xs: 3, sm: 5 },
                    textAlign: "center",
                    borderRadius: 2,
                    borderColor: "divider",
                    bgcolor: "background.paper",
                  }}
                >
                  <SearchRoundedIcon
                    sx={{ fontSize: 44, color: "text.disabled", mb: 1.5 }}
                    aria-hidden="true"
                  />
                  <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.75 }}>
                    No matching records found
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{ color: "text.secondary", maxWidth: 460, mx: "auto", mb: 2.5 }}
                  >
                    No authorized documents matched your current query and filters. Try broadening
                    your terms, clearing one or more facets, or browsing all available records.
                  </Typography>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1.25}
                    sx={{ justifyContent: "center" }}
                  >
                    <Button
                      variant="outlined"
                      size="small"
                      onClick={resetAllFilters}
                      sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600, minHeight: 36 }}
                    >
                      Reset Search &amp; Filters
                    </Button>
                    <Button
                      variant="contained"
                      size="small"
                      onClick={() =>
                        updateState({
                          query: "",
                          category: "All",
                          clearance: "All",
                          fileType: "All",
                          cabinet: "All",
                          status: "All",
                          fromDate: "",
                          toDate: "",
                          browseAll: true,
                          page: 1,
                        })
                      }
                      sx={{
                        borderRadius: 1.5,
                        textTransform: "none",
                        fontWeight: 600,
                        minHeight: 36,
                        boxShadow: "none",
                      }}
                    >
                      Browse All Records
                    </Button>
                  </Stack>
                </Paper>
              )}
            </Box>
          </Box>

          {/* Mobile & Tablet Filter Drawer (< lg) */}
          <Drawer
            anchor="left"
            open={isMobileFiltersOpen}
            onClose={() => setIsMobileFiltersOpen(false)}
            slotProps={{
              paper: {
                sx: {
                  width: { xs: "min(320px, 88vw)", sm: 340 },
                  p: 2.5,
                  bgcolor: "background.paper",
                },
              },
            }}
          >
            <Box sx={{ display: "flex", justifyContent: "flex-end", mb: 0.5 }}>
              <IconButton
                size="small"
                onClick={() => setIsMobileFiltersOpen(false)}
                aria-label="Close filters drawer"
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Box>
            <SearchFacetPanel
              state={state}
              availableCategories={availableCategories}
              availableCabinets={availableCabinets}
              clearanceCounts={clearanceCounts}
              activeFacetCount={activeFacetCount}
              onUpdate={(patch) => updateState(patch)}
              onResetFilters={() =>
                updateState({
                  category: "All",
                  clearance: "All",
                  fileType: "All",
                  cabinet: "All",
                  status: "All",
                  fromDate: "",
                  toDate: "",
                  page: 1,
                })
              }
              onCloseMobile={() => setIsMobileFiltersOpen(false)}
            />
          </Drawer>
        </Box>
      )}

      {/* Unified High-Resolution Document Reader Preview Modal */}
      <DocumentPreviewModal
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        onAskMayumi={(doc) => {
          setPreviewDoc(null);
          handleOpenAiDrawer(doc);
        }}
      />

      {/* Grounded Mayumi AI Document Drawer */}
      <DocumentAiDrawer
        open={isAiDrawerOpen}
        onClose={() => setIsAiDrawerOpen(false)}
        document={aiTargetDoc}
        onNotify={notify}
      />

      {/* Single Page-Level Feedback Snackbar */}
      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={3000}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {notice ? (
          <Alert
            onClose={() => setNotice(null)}
            severity={notice.severity}
            variant="filled"
            sx={{ width: "100%", borderRadius: 1.5 }}
          >
            {notice.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}

export default function SmartSearchPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  return (
    <AppTheme {...props}>
      <CssBaseline enableColorScheme />
      <Box sx={{ display: "flex", minHeight: "100vh", width: "100%" }}>
        <SideMenu currentRole={effectiveRole} />

        <Box
          component="main"
          sx={(theme) => ({
            flexGrow: 1,
            width: "100%",
            minWidth: 0,
            backgroundColor: theme.vars
              ? `rgba(${theme.vars.palette.background.defaultChannel} / 1)`
              : alpha(theme.palette.background.default, 1),
            overflowX: "hidden",
            px: { xs: 2, sm: 3 },
            pb: 5,
            pt: { xs: 8, md: 1.5 },
          })}
        >
          <Box sx={{ flexShrink: 0, mb: 1 }}>
            <DashboardNavbar currentRole={effectiveRole} />
          </Box>

          <Suspense fallback={<SmartSearchSkeleton count={4} />}>
            <SmartSearchWorkspace />
          </Suspense>
        </Box>
      </Box>
    </AppTheme>
  );
}
