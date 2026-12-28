"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import { alpha } from "@mui/material/styles";

import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import BookmarkRoundedIcon from "@mui/icons-material/BookmarkRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";

import Highlighter from "./Highlighter";
import { SearchMatchedPassage, SearchResultItem } from "./types";
import { useBookmarks } from "@/context/BookmarkContext";
import { DocumentClearance, NoticeSeverity } from "@/components/documents/types";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import { downloadDocumentVersion, getDocument, saveBlob } from "@/lib/documentsApi";
import { queryKeys, STALE_TIMES } from "@/lib/queryKeys";
import {
  apiPassageToMatchedPassage,
  fetchDocumentMatches,
  formatSearchExcerpt,
  searchErrorMessage,
} from "@/lib/searchApi";

export interface SearchSplitPaneViewProps {
  results: SearchResultItem[];
  searchQuery: string;
  onPreview: (item: SearchResultItem) => void;
  onAskAi: (item: SearchResultItem) => void;
  onNotify?: (message: string, severity?: NoticeSeverity) => void;
}

const CLEARANCE_COLOR: Record<DocumentClearance, "success" | "info" | "warning" | "error"> = {
  Public: "success",
  Internal: "info",
  Confidential: "warning",
  Restricted: "warning",
  Secret: "error",
  "Top Secret": "error",
};

function getMatchChip(
  item: SearchResultItem,
  compact = false
): { label: string; color: "success" | "primary" } | null {
  if (item.matchType === "exact_reference") {
    return { label: compact ? "Exact ref" : "Exact reference", color: "success" };
  }
  if (item.matchType === "metadata") {
    return { label: compact ? "Metadata" : "Title/metadata match", color: "primary" };
  }
  if (item.matchType === "keyword") {
    if (compact) {
      return {
        label: item.matchCount > 0 ? `Content · ${item.matchCount}` : "Content",
        color: "primary",
      };
    }
    return {
      label:
        item.matchCount > 0
          ? `Content match · ${item.matchCount} ${item.matchCount === 1 ? "passage" : "passages"}`
          : "Content match",
      color: "primary",
    };
  }
  return null;
}

function previewButtonLabel(item: SearchResultItem): string {
  const ext = item.fileExtension.toLowerCase();
  if (ext === "pdf") return "Open PDF Reader";
  if (["png", "jpg", "jpeg", "webp", "bmp", "tiff"].includes(ext)) return "Open Image Preview";
  return "Open Document Preview";
}

function formatSnippetForDisplay(raw: string): string {
  const cleaned = formatSearchExcerpt(raw);
  if (!cleaned) return "";
  const needsLeadingEllipsis = !/^(\.{3}|…)/.test(cleaned) && /^[a-z]/.test(cleaned);
  const needsTrailingEllipsis = !/[.!?…]$/.test(cleaned);
  return `${needsLeadingEllipsis ? "… " : ""}${cleaned}${needsTrailingEllipsis ? " …" : ""}`;
}

interface ExtraPassagesState {
  key: string;
  passages: SearchMatchedPassage[];
  hasMore: boolean;
  isLoading: boolean;
  error: string | null;
}

export default function SearchSplitPaneView({
  results,
  searchQuery,
  onPreview,
  onAskAi,
  onNotify,
}: SearchSplitPaneViewProps) {
  const [selectedId, setSelectedId] = useState<number | null>(results[0]?.id ?? null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [extraPassagesState, setExtraPassagesState] = useState<ExtraPassagesState>({
    key: "",
    passages: [],
    hasMore: false,
    isLoading: false,
    error: null,
  });
  const matchesAbortRef = useRef<AbortController | null>(null);
  const { isBookmarked, toggleBookmark } = useBookmarks();

  const activeIndex = Math.max(
    0,
    results.findIndex((r) => r.id === selectedId)
  );
  const activeDoc = results[activeIndex] || results[0];
  const activeDocId = activeDoc?.id ?? null;
  const passagesKey = activeDoc
    ? `${activeDoc.id}:${activeDoc.currentVersionId ?? 0}:${searchQuery.trim()}`
    : "";

  useEffect(() => {
    return () => {
      matchesAbortRef.current?.abort();
      matchesAbortRef.current = null;
    };
  }, [passagesKey]);

  // Shared cache entry with DocumentPreviewModal (avoids duplicate fetch when opening preview)
  const detailQuery = useQuery({
    queryKey: queryKeys.documents.detail(activeDocId ?? 0),
    queryFn: ({ signal }) => {
      if (activeDocId === null) {
        return Promise.reject(new Error("No active document"));
      }
      return getDocument(activeDocId, signal);
    },
    enabled: activeDocId !== null,
    staleTime: STALE_TIMES.documentDetail,
  });

  if (!activeDoc) return null;

  const detailArchive = detailQuery.data ? apiDocumentToArchive(detailQuery.data) : null;
  const uploadedBy = detailArchive?.uploadedBy ?? activeDoc.uploadedBy;
  const activeMatchChip = getMatchChip(activeDoc);

  const basePassages: SearchMatchedPassage[] =
    activeDoc.matches && activeDoc.matches.length > 0
      ? activeDoc.matches
      : activeDoc.excerptSnippet
      ? [
          {
            chunkId: 0,
            pageNumber: activeDoc.matchedPages?.[0],
            excerpt: activeDoc.excerptSnippet,
          },
        ]
      : [];

  const activeExtra =
    extraPassagesState.key === passagesKey
      ? extraPassagesState
      : {
          key: passagesKey,
          passages: [],
          hasMore: activeDoc.matchCount > basePassages.length,
          isLoading: false,
          error: null,
        };

  const seenChunkIds = new Set<number>(basePassages.map((p) => p.chunkId));
  const displayedPassages: SearchMatchedPassage[] = [...basePassages];
  for (const extra of activeExtra.passages) {
    if (!seenChunkIds.has(extra.chunkId)) {
      seenChunkIds.add(extra.chunkId);
      displayedPassages.push(extra);
    }
  }

  const trimmedSearchQuery = searchQuery.trim();
  const canLoadMorePassages =
    Boolean(activeDoc.currentVersionId) &&
    trimmedSearchQuery.replace(/"/g, "").trim().length >= 2 &&
    activeExtra.hasMore &&
    displayedPassages.length < Math.max(activeDoc.matchCount, displayedPassages.length + 1);

  const handleLoadMorePassages = async () => {
    if (!activeDoc.currentVersionId || activeExtra.isLoading) return;
    matchesAbortRef.current?.abort();
    const controller = new AbortController();
    matchesAbortRef.current = controller;

    const currentKey = passagesKey;
    const offset = displayedPassages.length;
    setExtraPassagesState({
      key: currentKey,
      passages: activeExtra.passages,
      hasMore: activeExtra.hasMore,
      isLoading: true,
      error: null,
    });

    try {
      const response = await fetchDocumentMatches(
        activeDoc.id,
        {
          query: trimmedSearchQuery,
          version_id: activeDoc.currentVersionId,
          offset,
          page_size: 5,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      const incoming = response.matches
        .map(apiPassageToMatchedPassage)
        .filter((p) => Boolean(p.excerpt));
      setExtraPassagesState((prev) => {
        const existing = prev.key === currentKey ? prev.passages : [];
        return {
          key: currentKey,
          passages: [...existing, ...incoming],
          hasMore: response.has_more,
          isLoading: false,
          error: null,
        };
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      setExtraPassagesState((prev) => ({
        key: currentKey,
        passages: prev.key === currentKey ? prev.passages : [],
        hasMore: prev.key === currentKey ? prev.hasMore : true,
        isLoading: false,
        error: searchErrorMessage(err),
      }));
    }
  };

  const handleListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = results[Math.min(activeIndex + 1, results.length - 1)];
      if (next) setSelectedId(next.id);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = results[Math.max(activeIndex - 1, 0)];
      if (prev) setSelectedId(prev.id);
    }
  };

  const handleToggleBookmark = (item: SearchResultItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const added = toggleBookmark(item);
    onNotify?.(
      added ? "Document saved to your bookmarks." : "Document removed from bookmarks.",
      "success"
    );
  };

  const handleCopyCitation = async (doc: SearchResultItem) => {
    const text = [
      doc.orderNo,
      doc.title,
      doc.seriesYear ? `Series ${doc.seriesYear}` : "",
      doc.shelfLocation ? `[${doc.shelfLocation}]` : "",
    ]
      .filter(Boolean)
      .join(" — ");

    if (!navigator.clipboard) {
      onNotify?.("Clipboard is unavailable in this browser.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.("Reference citation copied to clipboard.", "success");
    } catch {
      onNotify?.("Could not copy reference citation.", "error");
    }
  };

  const handleDownload = async (doc: SearchResultItem) => {
    if (!doc.currentVersionId) {
      onNotify?.("No downloadable file is attached to this record.", "info");
      return;
    }
    setIsDownloading(true);
    try {
      const blob = await downloadDocumentVersion(doc.currentVersionId);
      saveBlob(blob, doc.fileName || `document-${doc.id}`);
      onNotify?.(`Downloaded ${doc.fileName}.`, "success");
    } catch (err) {
      onNotify?.(
        `Download failed: ${err instanceof Error ? err.message : "Unexpected error"}`,
        "error"
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        borderRadius: 2,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
        overflow: "hidden",
        height: { xs: "auto", md: "calc(100vh - 280px)" },
        minHeight: { xs: "auto", md: 480 },
        maxHeight: { xs: "none", md: 760 },
      }}
    >
      {/* LEFT PANE: Keyboard-Navigable Results List */}
      <Box
        role="listbox"
        aria-label="Search results list"
        tabIndex={0}
        onKeyDown={handleListKeyDown}
        sx={{
          width: { xs: "100%", md: 340, lg: 380 },
          maxHeight: { xs: 280, md: "none" },
          flexShrink: 0,
          borderRight: { xs: "none", md: "1px solid" },
          borderBottom: { xs: "1px solid", md: "none" },
          borderColor: "divider",
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Box
          sx={{
            p: 1.5,
            borderBottom: "1px solid",
            borderColor: "divider",
            bgcolor: "action.hover",
            position: "sticky",
            top: 0,
            zIndex: 1,
          }}
        >
          <Typography
            variant="caption"
            sx={{ fontWeight: 700, color: "text.secondary", textTransform: "uppercase" }}
          >
            Matches on Page ({results.length})
          </Typography>
        </Box>

        <Stack spacing={0}>
          {results.map((item) => {
            const isSelected = item.id === activeDoc.id;
            const rowMatchChip = getMatchChip(item, true);
            const isSaved = isBookmarked(item.id);

            return (
              <Box
                key={item.id}
                role="option"
                aria-selected={isSelected}
                sx={{
                  borderBottom: "1px solid",
                  borderColor: "divider",
                  bgcolor: isSelected ? "action.selected" : "transparent",
                  borderLeft: "3px solid",
                  borderLeftColor: isSelected ? "primary.main" : "transparent",
                  display: "flex",
                  alignItems: "flex-start",
                  "&:hover": {
                    bgcolor: isSelected ? "action.selected" : "action.hover",
                  },
                }}
              >
                <ButtonBase
                  onClick={() => setSelectedId(item.id)}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    p: 1.75,
                    pr: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    textAlign: "left",
                  }}
                >
                  <Box
                    sx={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 1,
                      mb: 0.5,
                    }}
                  >
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{
                        fontWeight: 700,
                        color: "primary.main",
                        fontSize: "0.74rem",
                        fontFamily: "monospace",
                        minWidth: 0,
                      }}
                    >
                      {item.orderNo || `DOC-${item.id}`}
                    </Typography>

                    {rowMatchChip && (
                      <Chip
                        label={rowMatchChip.label}
                        size="small"
                        color={rowMatchChip.color}
                        variant="outlined"
                        sx={{
                          height: 18,
                          fontSize: "0.65rem",
                          fontWeight: 700,
                          borderRadius: 1,
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </Box>

                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: isSelected ? 700 : 600,
                      fontSize: "0.84rem",
                      color: "text.primary",
                      lineHeight: 1.35,
                      mb: 0.5,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    <Highlighter text={item.title} query={searchQuery} />
                  </Typography>

                  <Typography
                    variant="caption"
                    sx={{
                      color: "text.secondary",
                      fontSize: "0.74rem",
                      display: "-webkit-box",
                      WebkitLineClamp: 1,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {item.category}
                    {item.shelfLocation ? ` • ${item.shelfLocation}` : ""}
                  </Typography>
                </ButtonBase>

                <Tooltip title={isSaved ? "Remove bookmark" : "Save bookmark"}>
                  <IconButton
                    size="small"
                    onClick={(e) => handleToggleBookmark(item, e)}
                    aria-label={isSaved ? `Remove ${item.title} from bookmarks` : `Save ${item.title}`}
                    sx={{ mt: 1.25, mr: 1 }}
                  >
                    {isSaved ? (
                      <BookmarkRoundedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                    ) : (
                      <BookmarkBorderRoundedIcon sx={{ fontSize: 17, color: "text.secondary" }} />
                    )}
                  </IconButton>
                </Tooltip>
              </Box>
            );
          })}
        </Stack>
      </Box>

      {/* RIGHT PANE: Selected Document Dossier & Actions */}
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          p: { xs: 2, sm: 3 },
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <Box>
          {/* Header & Badges */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 1.5,
              mb: 2,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography
                variant="overline"
                sx={{ fontWeight: 700, color: "primary.main", letterSpacing: "0.06em" }}
              >
                {activeDoc.category}
                {activeDoc.orderNo ? ` • ${activeDoc.orderNo}` : ""}
              </Typography>
              <Typography
                variant="h6"
                sx={{ fontWeight: 800, lineHeight: 1.32, mt: 0.25, overflowWrap: "anywhere" }}
              >
                <Highlighter text={activeDoc.title} query={searchQuery} />
              </Typography>
            </Box>

            <Stack direction="row" spacing={0.75} sx={{ flexShrink: 0, flexWrap: "wrap", justifyContent: "flex-end" }}>
              {activeMatchChip && (
                <Chip
                  label={activeMatchChip.label}
                  size="small"
                  color={activeMatchChip.color}
                  variant="outlined"
                  sx={{ fontWeight: 700, borderRadius: 1, height: 24, fontSize: "0.72rem" }}
                />
              )}
              <Chip
                label={activeDoc.clearance}
                size="small"
                color={CLEARANCE_COLOR[activeDoc.clearance] || "info"}
                variant="outlined"
                sx={{ fontWeight: 700, borderRadius: 1, height: 24, fontSize: "0.72rem" }}
              />
            </Stack>
          </Box>

          {/* Backend Processing Status Notice */}
          {activeDoc.processingStatus !== "Indexed" && (
            <Alert
              severity={activeDoc.processingStatus === "Failed" ? "error" : "info"}
              variant="outlined"
              sx={{ mb: 2, borderRadius: 1.5, py: 0.5, fontSize: "0.8rem" }}
            >
              {activeDoc.processingStatus === "Failed"
                ? `Backend indexing failed (${activeDoc.ingestionStage || "unknown error"}). File preview and download remain available if stored.`
                : `Backend ingestion is currently in progress (${activeDoc.ingestionStage || "queued"}). AI analysis will unlock once indexing completes.`}
            </Alert>
          )}

          {/* Metadata Specs Grid */}
          <Paper
            variant="outlined"
            sx={{
              p: 1.75,
              mb: 2.5,
              borderRadius: 1.5,
              bgcolor: "action.hover",
              borderColor: "divider",
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" },
              gap: 1.5,
            }}
          >
            <Box>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Series Date
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {activeDoc.seriesDate || activeDoc.seriesYear || "—"}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Physical Archive
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                {activeDoc.shelfLocation || "Not assigned"}
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                File &amp; Version
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap title={activeDoc.fileName}>
                {activeDoc.fileName} ({activeDoc.version})
              </Typography>
            </Box>
            <Box>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Size &amp; Status
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {activeDoc.fileSize} • {activeDoc.processingStatus}
              </Typography>
            </Box>
          </Paper>

          {/* Matched Passages */}
          {displayedPassages.length > 0 && (
            <Box sx={{ mb: 2.5 }}>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  {activeDoc.matchCount > 1 || displayedPassages.length > 1
                    ? `Matched Passages (${Math.max(activeDoc.matchCount, displayedPassages.length)})`
                    : "Matched Passage"}
                </Typography>
              </Stack>

              <Stack spacing={1.25}>
                {displayedPassages.map((passage, index) => {
                  const formatted = formatSnippetForDisplay(passage.excerpt);
                  if (!formatted) return null;
                  return (
                    <Paper
                      key={passage.chunkId || index}
                      variant="outlined"
                      sx={(theme) => ({
                        position: "relative",
                        overflow: "hidden",
                        pl: 2.25,
                        pr: 2,
                        py: 1.5,
                        borderRadius: 1.5,
                        bgcolor: alpha(theme.palette.primary.main, 0.03),
                        borderColor: "divider",
                        "&::before": {
                          content: '""',
                          position: "absolute",
                          top: 0,
                          bottom: 0,
                          left: 0,
                          width: 3,
                          bgcolor: "primary.main",
                        },
                      })}
                    >
                      {(passage.pageNumber !== undefined || passage.sectionTitle) && (
                        <Stack
                          direction="row"
                          spacing={0.75}
                          sx={{ alignItems: "center", flexWrap: "wrap", mb: 0.75 }}
                        >
                          {passage.pageNumber !== undefined && (
                            <Chip
                              label={`Page ${passage.pageNumber}`}
                              size="small"
                              variant="outlined"
                              sx={{
                                height: 20,
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                borderRadius: 1,
                                borderColor: "divider",
                              }}
                            />
                          )}
                          {passage.sectionTitle && (
                            <Typography
                              variant="caption"
                              sx={{
                                color: "text.secondary",
                                fontWeight: 600,
                                overflowWrap: "anywhere",
                              }}
                            >
                              {passage.sectionTitle}
                            </Typography>
                          )}
                        </Stack>
                      )}

                      <Typography
                        variant="body2"
                        sx={{
                          lineHeight: 1.65,
                          fontSize: "0.86rem",
                          color: "text.primary",
                          overflowWrap: "anywhere",
                          wordBreak: "break-word",
                        }}
                      >
                        <Highlighter text={formatted} query={searchQuery} />
                      </Typography>
                    </Paper>
                  );
                })}
              </Stack>

              {activeExtra.error && (
                <Typography
                  variant="caption"
                  sx={{ color: "error.main", display: "block", mt: 0.75 }}
                >
                  {activeExtra.error}
                </Typography>
              )}

              {canLoadMorePassages && (
                <Button
                  size="small"
                  variant="text"
                  disabled={activeExtra.isLoading}
                  onClick={() => void handleLoadMorePassages()}
                  startIcon={
                    activeExtra.isLoading ? <CircularProgress size={13} /> : undefined
                  }
                  sx={{
                    mt: 0.75,
                    px: 1,
                    textTransform: "none",
                    fontWeight: 600,
                    fontSize: "0.78rem",
                  }}
                >
                  {activeExtra.isLoading
                    ? "Loading passages..."
                    : `Show more passages (${activeDoc.matchCount - displayedPassages.length} more)`}
                </Button>
              )}
            </Box>
          )}

          {/* Uploaded By (loaded via shared document detail query; hidden on error) */}
          {detailQuery.isPending ? (
            <Box sx={{ mb: 2.5 }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.5 }}
              >
                Custodian / Uploaded By
              </Typography>
              <Skeleton variant="text" width={180} height={22} />
            </Box>
          ) : uploadedBy ? (
            <Box sx={{ mb: 2.5 }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.5 }}
              >
                Custodian / Uploaded By
              </Typography>
              <Typography variant="body2" sx={{ color: "text.primary", fontWeight: 600 }}>
                {uploadedBy.name}
                {uploadedBy.division ? ` — ${uploadedBy.division}` : ""}
              </Typography>
            </Box>
          ) : null}

          {/* Tags */}
          {activeDoc.tags.length > 0 && (
            <Box sx={{ mb: 2 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.75 }}>
                Assigned Tags
              </Typography>
              <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.75 }}>
                {activeDoc.tags.map((tag) => (
                  <Chip
                    key={tag.name}
                    label={tag.name}
                    size="small"
                    variant="outlined"
                    sx={{ fontSize: "0.74rem", borderRadius: 1 }}
                  />
                ))}
              </Stack>
            </Box>
          )}
        </Box>

        {/* Footer Actions */}
        <Box
          sx={{
            pt: 2,
            mt: 2,
            borderTop: "1px solid",
            borderColor: "divider",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1.25,
          }}
        >
          <Stack direction="row" spacing={0.75}>
            <Button
              size="small"
              variant="text"
              startIcon={<ContentCopyRoundedIcon sx={{ fontSize: 16 }} />}
              onClick={() => handleCopyCitation(activeDoc)}
              sx={{ fontSize: "0.78rem", textTransform: "none", color: "text.secondary" }}
            >
              Copy Citation
            </Button>

            {activeDoc.currentVersionId && (
              <Button
                size="small"
                variant="text"
                disabled={isDownloading}
                startIcon={<DownloadRoundedIcon sx={{ fontSize: 16 }} />}
                onClick={() => handleDownload(activeDoc)}
                sx={{ fontSize: "0.78rem", textTransform: "none", color: "text.secondary" }}
              >
                {isDownloading ? "Downloading..." : "Download"}
              </Button>
            )}
          </Stack>

          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
            <Button
              size="small"
              variant="outlined"
              color="primary"
              onClick={() => onAskAi(activeDoc)}
              startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />}
              sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600, fontSize: "0.82rem", px: 1.75 }}
            >
              Ask Mayumi
            </Button>
            <Button
              size="small"
              variant="contained"
              color="primary"
              onClick={() => onPreview(activeDoc)}
              startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 16 }} />}
              sx={{
                borderRadius: 1.5,
                textTransform: "none",
                fontWeight: 700,
                fontSize: "0.82rem",
                px: 2,
                boxShadow: "none",
              }}
            >
              {previewButtonLabel(activeDoc)}
            </Button>
          </Stack>
        </Box>
      </Box>
    </Box>
  );
}
