"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { alpha } from "@mui/material/styles";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import { ApiError } from "@/lib/api";
import { getDocument } from "@/lib/documentsApi";
import { queryKeys, STALE_TIMES } from "@/lib/queryKeys";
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
import SearchSplitPaneView from "@/components/search/SearchSplitPaneView";
import SmartSearchSkeleton from "@/components/search/SmartSearchSkeleton";
import SavedSearchesMenu from "@/components/search/SavedSearchesMenu";
import { SearchResultItem } from "@/components/search/types";

function SmartSearchWorkspace() {
  const searchInputRef = useRef<HTMLInputElement>(null);

  const {
    state,
    draftQuery,
    setDraftQuery,
    isZeroState,
    isShortQuery,
    dateRangeInvalid,
    activeFacetCount,
    activeFilterChips,
    recentSearches,
    clearRecentSearches,
    currentCriteria,
    notice: workspaceNotice,
    clearNotice: clearWorkspaceNotice,
    categories,
    categoriesState,
    catalogCount,
    facets,
    savedSearches,
    savedSearchesQuery,
    requestState,
    isRefreshing,
    errorMessage,
    errorStatus,
    items,
    total,
    pageSize,
    totalPages,
    isTruncated,
    updateState,
    submitSearch,
    clearQuery,
    resetFacets,
    browseAllRecords,
    resetAllFilters,
    applySavedSearch,
    retrySearch,
  } = useSearchWorkspace();

  // Ephemeral client UI state (strictly separated from backend data & URL query state)
  const [isDesktopRailOpen, setIsDesktopRailOpen] = useState(true);
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState<SearchResultItem | null>(null);
  const [dismissedPreviewErrorKey, setDismissedPreviewErrorKey] = useState<string | null>(null);
  const [isAiDrawerOpen, setIsAiDrawerOpen] = useState(false);
  const [aiTargetDoc, setAiTargetDoc] = useState<
    DocumentAiTarget | ArchiveDocument | SearchResultItem | null
  >(null);
  const [pageNotice, setPageNotice] = useState<Notice | null>(null);

  const notify = useCallback((message: string, severity: NoticeSeverity = "success") => {
    setPageNotice({ message, severity });
  }, []);

  // Preview detail query keyed on the currently open item (prevents race/reopen bugs)
  const previewId = previewItem?.id ?? null;
  const previewDetail = useQuery({
    queryKey: queryKeys.documents.detail(previewId ?? 0),
    queryFn: ({ signal }) => {
      if (previewId === null) {
        return Promise.reject(new Error("No document selected"));
      }
      return getDocument(previewId, signal);
    },
    enabled: previewId !== null,
    staleTime: STALE_TIMES.documentDetail,
  });

  const previewDoc: ArchiveDocument | null = previewItem
    ? previewDetail.data
      ? apiDocumentToArchive(previewDetail.data)
      : searchResultToArchiveDocument(previewItem)
    : null;

  const previewErrorKey =
    previewItem &&
    previewDetail.error instanceof ApiError &&
    (previewDetail.error.status === 404 || previewDetail.error.status === 403)
      ? `${previewItem.id}:${previewDetail.errorUpdatedAt}`
      : null;

  const previewAccessNotice = useMemo<Notice | null>(() => {
    if (!previewErrorKey || dismissedPreviewErrorKey === previewErrorKey) {
      return null;
    }
    return {
      message:
        previewDetail.error instanceof ApiError && previewDetail.error.status === 404
          ? "This document is no longer available."
          : "You do not have clearance to open this document.",
      severity: "error",
    };
  }, [dismissedPreviewErrorKey, previewDetail.error, previewErrorKey]);

  const activeNotice = pageNotice ?? previewAccessNotice ?? workspaceNotice;

  const handleCloseNotice = useCallback(() => {
    if (pageNotice) {
      setPageNotice(null);
      return;
    }
    if (previewAccessNotice && previewErrorKey) {
      setDismissedPreviewErrorKey(previewErrorKey);
      return;
    }
    if (workspaceNotice) {
      clearWorkspaceNotice();
    }
  }, [clearWorkspaceNotice, pageNotice, previewAccessNotice, previewErrorKey, workspaceNotice]);

  // Keyboard shortcuts: Ctrl+K / Cmd+K or "/" focuses the search bar when no overlay/input is active
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (previewItem || isAiDrawerOpen || isMobileFiltersOpen) return;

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
  }, [previewItem, isAiDrawerOpen, isMobileFiltersOpen]);

  const handleOpenPreview = useCallback((item: SearchResultItem) => {
    setPreviewItem(item);
  }, []);

  const handleOpenAiDrawer = useCallback((doc: SearchResultItem | ArchiveDocument) => {
    setAiTargetDoc(doc);
    setIsAiDrawerOpen(true);
  }, []);

  const isLoading = requestState === "loading";
  const hasIndexedResults = items.some((item) => item.processingStatus === "Indexed");
  const shortQueryError = isShortQuery ? "Enter at least 2 characters" : null;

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
          categories={categories}
          facets={facets}
          categoriesState={categoriesState}
          catalogCount={catalogCount}
          recentSearches={recentSearches}
          onClearRecentSearches={clearRecentSearches}
          savedSearches={savedSearches}
          onApplySavedSearch={(saved) => applySavedSearch(saved.criteria)}
          onSelectCategory={(categoryId) =>
            updateState({ categoryId, legacyCategoryName: null, browseAll: false, page: 1 })
          }
          onBrowseAll={browseAllRecords}
          queryError={shortQueryError}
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
              externalError={shortQueryError}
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
                    facets={facets}
                    total={total}
                    categories={categories}
                    activeFacetCount={activeFacetCount}
                    isDateRangeInvalid={dateRangeInvalid}
                    onUpdate={(patch) => updateState(patch)}
                    onResetFilters={resetFacets}
                  />
                </Paper>
              </Box>
            )}

            {/* Main Results Column */}
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                maxWidth: "100%",
              }}
            >
              <ActiveFiltersBar
                totalCount={total}
                page={state.page}
                pageSize={pageSize}
                activeQuery={state.query}
                sortBy={state.sort}
                onSortChange={(sort) => updateState({ sort, page: 1 })}
                activeChips={activeFilterChips}
                onClearAllFilters={resetAllFilters}
                isLoading={isLoading}
                isTruncated={isTruncated}
                savedSearchesSlot={
                  <SavedSearchesMenu
                    currentCriteria={currentCriteria}
                    canSaveCurrent={!isZeroState && !isShortQuery}
                    categories={categories}
                    savedSearchesQuery={savedSearchesQuery}
                    onApplySavedSearch={applySavedSearch}
                    onNotify={notify}
                  />
                }
              />

              {/* Grounded Mayumi AI Synthesis (Keyword + AI summary mode, page 1, with indexed results) */}
              {!isLoading &&
                !isShortQuery &&
                requestState !== "error" &&
                state.mode === "smart" &&
                Boolean(state.query.trim()) &&
                state.page === 1 &&
                hasIndexedResults && (
                  <MayumiAiSynthesisCard
                    searchQuery={state.query}
                    results={items}
                    onPreviewDocument={handleOpenPreview}
                    onAskAi={handleOpenAiDrawer}
                    onNotify={notify}
                  />
                )}

              {/* Results Region: Short-Query Help / Loading / Error / Data / Empty */}
              {isShortQuery ? (
                <Alert severity="info" variant="outlined" sx={{ borderRadius: 2 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Search query is too short
                  </Typography>
                  <Typography variant="body2">
                    Enter at least 2 characters to search, or clear the query to browse records.
                  </Typography>
                </Alert>
              ) : isLoading ? (
                <SmartSearchSkeleton count={4} layout="split" />
              ) : requestState === "error" ? (
                <Alert
                  severity="error"
                  variant="outlined"
                  sx={{ borderRadius: 2, alignItems: "center" }}
                  action={
                    errorStatus !== 422 ? (
                      <Button
                        color="inherit"
                        size="small"
                        onClick={retrySearch}
                        startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                        sx={{ textTransform: "none", fontWeight: 700 }}
                      >
                        Retry
                      </Button>
                    ) : undefined
                  }
                >
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    {errorStatus === 422
                      ? "Adjust your search or filters"
                      : "Could not load search results"}
                  </Typography>
                  <Typography variant="body2">{errorMessage}</Typography>
                </Alert>
              ) : items.length > 0 ? (
                <Box
                  aria-busy={isRefreshing || undefined}
                  sx={{
                    opacity: isRefreshing ? 0.6 : 1,
                    transition: "opacity 0.15s ease",
                  }}
                >
                  <SearchSplitPaneView
                    key={`split-page-${state.page}-${state.query}`}
                    results={items}
                    searchQuery={state.query}
                    onPreview={handleOpenPreview}
                    onAskAi={handleOpenAiDrawer}
                    onNotify={notify}
                  />

                  {totalPages > 1 && (
                    <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
                      <Pagination
                        count={totalPages}
                        page={state.page}
                        onChange={(_, nextPage) => {
                          updateState({ page: nextPage }, { resetPage: false });
                          const prefersReducedMotion =
                            typeof window !== "undefined" &&
                            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                          window.scrollTo({
                            top: 0,
                            behavior: prefersReducedMotion ? "auto" : "smooth",
                          });
                        }}
                        color="primary"
                        shape="rounded"
                        showFirstButton
                        showLastButton
                      />
                    </Box>
                  )}
                </Box>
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
                      onClick={browseAllRecords}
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
              facets={facets}
              total={total}
              categories={categories}
              activeFacetCount={activeFacetCount}
              isDateRangeInvalid={dateRangeInvalid}
              onUpdate={(patch) => updateState(patch)}
              onResetFilters={resetFacets}
              onCloseMobile={() => setIsMobileFiltersOpen(false)}
            />
          </Drawer>
        </Box>
      )}

      {/* Unified High-Resolution Document Reader Preview Modal */}
      <DocumentPreviewModal
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={() => setPreviewItem(null)}
        onAskMayumi={(doc) => {
          setPreviewItem(null);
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
        open={Boolean(activeNotice)}
        autoHideDuration={3000}
        onClose={handleCloseNotice}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {activeNotice ? (
          <Alert
            onClose={handleCloseNotice}
            severity={activeNotice.severity}
            variant="filled"
            sx={{ width: "100%", borderRadius: 1.5 }}
          >
            {activeNotice.message}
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

          <Suspense fallback={<SmartSearchSkeleton count={4} layout="split" />}>
            <SmartSearchWorkspace />
          </Suspense>
        </Box>
      </Box>
    </AppTheme>
  );
}
