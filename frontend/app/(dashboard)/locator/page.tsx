"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CssBaseline from "@mui/material/CssBaseline";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import { ApiError } from "@/lib/api";
import { downloadDocumentVersion, getDocument, saveBlob } from "@/lib/documentsApi";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import type { ArchiveDocument } from "@/components/documents/types";
import DocumentPreviewModal from "@/components/documents/preview/DocumentPreviewModal";

import CabinetRackView from "@/components/locator/CabinetRackView";
import ShelfContentsTable from "@/components/locator/ShelfContentsTable";
import MoveLocationDialog from "@/components/locator/MoveLocationDialog";
import { usePhysicalLocator } from "@/components/locator/usePhysicalLocator";

interface NoticeState {
  message: string;
  severity: "success" | "error" | "info";
}

export default function DocumentLocatorPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const {
    totalDocumentsCount,
    totalAssignedCount,
    totalUnassignedCount,
    cabinets,
    availableCabinetNames,
    activeCabinet,
    activeShelf,
    isLoading,
    isFetching,
    error,
    refresh,
    searchQuery,
    setSearchQuery,
    submittedQuery,
    searchMatches,
    highlightedDocId,
    selectCabinet,
    selectShelf,
    locateDocuments,
    jumpToMatch,
    clearSearch,
    relocateDocument,
    isRelocating,
  } = usePhysicalLocator();

  const [previewDoc, setPreviewDoc] = useState<ArchiveDocument | null>(null);
  const [relocateTarget, setRelocateTarget] = useState<ArchiveDocument | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | number | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [liveStatusMessage, setLiveStatusMessage] = useState("");
  const previewAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      previewAbortRef.current?.abort();
    };
  }, []);

  const handleLocateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { count, firstMatch } = locateDocuments(searchQuery);
    if (!searchQuery.trim()) return;
    if (firstMatch) {
      setLiveStatusMessage(
        `Found ${count} matching record${count === 1 ? "" : "s"}. Showing ${firstMatch.document.title} in ${firstMatch.cabinetLabel}, ${firstMatch.shelfLabel}.`
      );
    } else {
      setLiveStatusMessage(`No accessible records matched "${searchQuery.trim()}".`);
    }
  };

  const handleRefresh = async () => {
    setLiveStatusMessage("Refreshing physical document coordinates...");
    await refresh();
    setLiveStatusMessage("Physical document coordinates refreshed.");
  };

  const handleOpenPreview = async (doc: ArchiveDocument) => {
    setPreviewDoc(doc);
    if (typeof doc.id !== "number") return;
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    try {
      const fullDoc = await getDocument(doc.id, controller.signal);
      if (controller.signal.aborted) return;
      setPreviewDoc(apiDocumentToArchive(fullDoc));
    } catch {
      // Keep the already-loaded ArchiveDocument in the preview modal if detail refresh fails or aborts
    }
  };

  const handleDownload = async (doc: ArchiveDocument) => {
    if (!doc.currentVersionId) {
      setNotice({ message: "No downloadable file version found for this record.", severity: "info" });
      return;
    }
    setDownloadingDocId(doc.id);
    try {
      const blob = await downloadDocumentVersion(doc.currentVersionId);
      const fallbackName = `${doc.title || "document"}.${doc.fileExtension || "pdf"}`;
      saveBlob(blob, doc.fileName || fallbackName);
      setNotice({ message: `Downloaded "${doc.title}"`, severity: "success" });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Could not download the file. Please try again.";
      setNotice({ message: msg, severity: "error" });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleSaveRelocation = async (
    doc: ArchiveDocument,
    nextLocation: { cabinet: string; shelf: string; folder: string }
  ) => {
    const result = await relocateDocument(doc, nextLocation);
    if (result.ok) {
      const coord = [nextLocation.cabinet, nextLocation.shelf, nextLocation.folder]
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" • ");
      setNotice({
        message: `Updated shelf location for "${doc.title}" to ${coord}`,
        severity: "success",
      });
      setLiveStatusMessage(`Updated shelf location to ${coord}.`);
    }
    return result;
  };

  const totalDenominator = Math.max(totalDocumentsCount, 1);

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

          {/* Screen-reader announcements */}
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
            {/* Page Header & Locate Search */}
            <Box
              sx={{
                display: "flex",
                flexDirection: { xs: "column", lg: "row" },
                justifyContent: "space-between",
                alignItems: { xs: "stretch", lg: "center" },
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
                    Physical Document Locator
                  </Typography>
                  <Chip
                    icon={<PlaceOutlinedIcon sx={{ fontSize: 14 }} />}
                    label="Live Archive Coordinates"
                    size="small"
                    color="primary"
                    variant="outlined"
                    sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                  />
                </Stack>
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                  {isLoading
                    ? "Loading clearance-authorized physical shelf coordinates..."
                    : `${totalDocumentsCount} accessible ${totalDocumentsCount === 1 ? "record" : "records"} · ${totalAssignedCount} assigned to cabinets${totalUnassignedCount > 0 ? ` · ${totalUnassignedCount} unassigned` : ""}`}
                </Typography>
              </Box>

              {/* Locate Form & Refresh */}
              <Stack
                direction={{ xs: "column", sm: "row" }}
                spacing={1}
                sx={{ alignItems: { xs: "stretch", sm: "center" }, flexShrink: 0 }}
              >
                <Box
                  component="form"
                  onSubmit={handleLocateSubmit}
                  sx={{
                    display: "flex",
                    gap: 1,
                    alignItems: "center",
                    width: { xs: "100%", sm: "auto" },
                  }}
                >
                  <TextField
                    size="small"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find directive no., title, binder, or shelf..."
                    slotProps={{
                      htmlInput: { "aria-label": "Locate physical document by order number, title, or shelf" },
                      input: {
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchRoundedIcon sx={{ fontSize: 18, color: "text.secondary" }} />
                          </InputAdornment>
                        ),
                        endAdornment: searchQuery ? (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              aria-label="Clear locator search"
                              onClick={clearSearch}
                            >
                              <ClearRoundedIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </InputAdornment>
                        ) : null,
                      },
                    }}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      width: { xs: "100%", sm: 290, md: 320 },
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 2,
                        fontSize: "0.84rem",
                        height: 36,
                        bgcolor: "background.paper",
                      },
                    }}
                  />
                  <Button
                    type="submit"
                    variant="contained"
                    color="primary"
                    size="small"
                    disabled={isLoading || !searchQuery.trim()}
                    sx={{ height: 36, px: 2, flexShrink: 0 }}
                  >
                    Locate
                  </Button>
                </Box>

                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={isFetching}
                  onClick={() => void handleRefresh()}
                  startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                  sx={{
                    height: 36,
                    borderColor: "divider",
                    color: "text.secondary",
                    flexShrink: 0,
                  }}
                >
                  Refresh
                </Button>
              </Stack>
            </Box>

            {isFetching && !isLoading && <LinearProgress sx={{ borderRadius: 1 }} />}

            {/* Search Results Banner */}
            {submittedQuery && (
              <Alert
                severity={searchMatches.length > 0 ? "info" : "warning"}
                sx={{ borderRadius: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={clearSearch}>
                    Clear
                  </Button>
                }
              >
                {searchMatches.length > 0 ? (
                  <Stack spacing={1}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      Located {searchMatches.length} matching{" "}
                      {searchMatches.length === 1 ? "record" : "records"} for &ldquo;{submittedQuery}
                      &rdquo;
                    </Typography>
                    {searchMatches.length > 1 && (
                      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                        {searchMatches.slice(0, 8).map((match) => {
                          const isCurrent =
                            highlightedDocId !== null &&
                            String(highlightedDocId) === String(match.document.id);
                          return (
                            <Chip
                              key={match.document.id}
                              size="small"
                              clickable
                              color={isCurrent ? "primary" : "default"}
                              variant={isCurrent ? "filled" : "outlined"}
                              onClick={() => jumpToMatch(match)}
                              label={`${match.document.orderNo || match.document.title.slice(0, 26)} · ${match.cabinetLabel} / ${match.shelfLabel}`}
                              sx={{ height: 24, fontSize: "0.72rem", fontWeight: 600 }}
                            />
                          );
                        })}
                        {searchMatches.length > 8 && (
                          <Typography variant="caption" sx={{ alignSelf: "center", color: "text.secondary" }}>
                            +{searchMatches.length - 8} more
                          </Typography>
                        )}
                      </Stack>
                    )}
                  </Stack>
                ) : (
                  <Typography variant="body2">
                    No accessible physical records matched &ldquo;{submittedQuery}&rdquo;. Check the
                    directive number, title, or clearance scope.
                  </Typography>
                )}
              </Alert>
            )}

            {/* Error State */}
            {error && (
              <Alert
                severity="error"
                sx={{ borderRadius: 2 }}
                action={
                  <Button color="inherit" size="small" onClick={() => void handleRefresh()}>
                    Retry
                  </Button>
                }
              >
                Could not load physical document coordinates: {error}
              </Alert>
            )}

            {/* Loading State */}
            {isLoading ? (
              <Stack spacing={2}>
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
                    gap: 1.5,
                  }}
                >
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                      <Skeleton variant="text" width="55%" height={24} />
                      <Skeleton variant="text" width="75%" height={16} sx={{ mb: 1 }} />
                      <Skeleton variant="rounded" height={6} sx={{ mb: 1 }} />
                      <Skeleton variant="text" width="45%" height={16} />
                    </Paper>
                  ))}
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", md: "row" },
                    gap: 2,
                  }}
                >
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, width: { xs: "100%", md: 380 } }}>
                    <Stack spacing={1.25}>
                      {Array.from({ length: 4 }).map((_, idx) => (
                        <Skeleton key={idx} variant="rounded" height={72} />
                      ))}
                    </Stack>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, flex: 1 }}>
                    <Stack spacing={1.25}>
                      {Array.from({ length: 3 }).map((_, idx) => (
                        <Skeleton key={idx} variant="rounded" height={112} />
                      ))}
                    </Stack>
                  </Paper>
                </Box>
              </Stack>
            ) : error && cabinets.length === 0 ? null : cabinets.length === 0 ? (
              <Paper
                variant="outlined"
                sx={{
                  p: { xs: 4, sm: 6 },
                  textAlign: "center",
                  borderRadius: 2,
                  borderColor: "divider",
                  bgcolor: "background.paper",
                }}
              >
                <Inventory2OutlinedIcon sx={{ fontSize: 44, color: "text.disabled", mb: 1 }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                  No accessible documents recorded yet
                </Typography>
                <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
                  Upload documents with cabinet, shelf, and binder coordinates to map your physical
                  archive here.
                </Typography>
                <Button
                  size="small"
                  variant="contained"
                  component={Link}
                  href="/documents"
                  startIcon={<FolderOpenOutlinedIcon sx={{ fontSize: 16 }} />}
                >
                  Open Document Archive
                </Button>
              </Paper>
            ) : (
              <>
                {/* Cabinet Selection Grid */}
                <Box
                  component="section"
                  aria-label="Storage cabinets overview"
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
                    gap: 1.5,
                  }}
                >
                  {cabinets.map((cab) => {
                    const isSelected = activeCabinet?.key === cab.key;
                    const sharePct = Math.round((cab.documentCount / totalDenominator) * 100);

                    return (
                      <Paper
                        key={cab.key}
                        component="button"
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectCabinet(cab.key)}
                        variant="outlined"
                        sx={{
                          p: 1.75,
                          textAlign: "left",
                          borderRadius: 2,
                          bgcolor: isSelected ? "action.selected" : "background.paper",
                          borderColor: isSelected
                            ? "primary.main"
                            : cab.isUnassigned
                              ? "warning.light"
                              : "divider",
                          borderLeft: isSelected ? "4px solid" : "1px solid",
                          borderLeftColor: isSelected
                            ? "primary.main"
                            : cab.isUnassigned
                              ? "warning.main"
                              : "divider",
                          cursor: "pointer",
                          transition: "border-color 0.15s ease, background-color 0.15s ease",
                          color: "inherit",
                          "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
                          "&:focus-visible": {
                            outline: "2px solid",
                            outlineColor: "primary.main",
                            outlineOffset: 2,
                          },
                        }}
                      >
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 1,
                            mb: 0.5,
                          }}
                        >
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                            {cab.isUnassigned ? (
                              <WarningAmberRoundedIcon
                                color="warning"
                                sx={{ fontSize: 17, flexShrink: 0 }}
                              />
                            ) : (
                              <Inventory2OutlinedIcon
                                sx={{
                                  fontSize: 16,
                                  color: isSelected ? "primary.main" : "text.secondary",
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            <Typography
                              variant="subtitle2"
                              noWrap
                              sx={{
                                fontWeight: 800,
                                color: isSelected ? "primary.main" : "text.primary",
                              }}
                            >
                              {cab.label}
                            </Typography>
                          </Stack>

                          <Chip
                            label={`${cab.documentCount} ${cab.documentCount === 1 ? "doc" : "docs"}`}
                            size="small"
                            color={cab.isUnassigned ? "warning" : isSelected ? "primary" : "default"}
                            variant={isSelected ? "filled" : "outlined"}
                            sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
                          />
                        </Box>

                        <Typography
                          variant="caption"
                          noWrap
                          sx={{ color: "text.secondary", display: "block", fontSize: "0.73rem", mb: 1 }}
                        >
                          Primary: {cab.primaryCategory}
                        </Typography>

                        <LinearProgress
                          variant="determinate"
                          value={sharePct}
                          aria-label={`${cab.label} contains ${sharePct}% of accessible records`}
                          sx={{
                            height: 5,
                            borderRadius: 1,
                            mb: 0.85,
                            bgcolor: (theme) => alpha(theme.palette.text.primary, 0.08),
                            "& .MuiLinearProgress-bar": {
                              bgcolor: cab.isUnassigned ? "warning.main" : "primary.main",
                            },
                          }}
                        />

                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ justifyContent: "space-between", alignItems: "center" }}
                        >
                          <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.7rem", fontWeight: 600 }}>
                            {cab.shelvesCount} {cab.shelvesCount === 1 ? "shelf" : "shelves"} ·{" "}
                            {sharePct}% of archive
                          </Typography>
                          {cab.restrictedCount > 0 && (
                            <Stack direction="row" spacing={0.35} sx={{ alignItems: "center", color: "warning.main" }}>
                              <LockOutlinedIcon sx={{ fontSize: 12 }} />
                              <Typography variant="caption" sx={{ fontSize: "0.68rem", fontWeight: 700 }}>
                                {cab.restrictedCount}
                              </Typography>
                            </Stack>
                          )}
                        </Stack>
                      </Paper>
                    );
                  })}
                </Box>

                {/* Responsive Split-Pane: Stacked on mobile/tablet, side-by-side on desktop */}
                {activeCabinet && activeShelf && (
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: { xs: "column", md: "row" },
                      alignItems: "flex-start",
                      gap: 2,
                      width: "100%",
                    }}
                  >
                    <Box
                      sx={{
                        width: { xs: "100%", md: 360, lg: 400 },
                        flexShrink: 0,
                      }}
                    >
                      <CabinetRackView
                        cabinet={activeCabinet}
                        selectedShelfKey={activeShelf.key}
                        onSelectShelf={selectShelf}
                      />
                    </Box>

                    <Box sx={{ flex: 1, minWidth: 0, width: "100%" }}>
                      <ShelfContentsTable
                        cabinetLabel={activeCabinet.label}
                        shelf={activeShelf}
                        highlightedDocId={highlightedDocId}
                        downloadingDocId={downloadingDocId}
                        onPreview={(doc) => void handleOpenPreview(doc)}
                        onDownload={(doc) => void handleDownload(doc)}
                        onRelocate={(doc) => setRelocateTarget(doc)}
                      />
                    </Box>
                  </Box>
                )}
              </>
            )}
          </Stack>
        </Box>
      </Box>

      {/* Inline Digital Document Preview */}
      <DocumentPreviewModal
        document={previewDoc}
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
      />

      {/* Relocate Physical Shelf Coordinate Dialog */}
      <MoveLocationDialog
        document={relocateTarget}
        open={Boolean(relocateTarget)}
        existingCabinets={availableCabinetNames}
        isSubmitting={isRelocating}
        onClose={() => setRelocateTarget(null)}
        onSave={handleSaveRelocation}
      />

      {/* Action Feedback Snackbar */}
      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={4500}
        onClose={() => setNotice(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        {notice ? (
          <Alert severity={notice.severity} variant="filled" onClose={() => setNotice(null)}>
            {notice.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </AppTheme>
  );
}
