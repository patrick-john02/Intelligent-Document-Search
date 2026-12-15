"use client";

import React, { useState } from "react";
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
import { alpha } from "@mui/material/styles";

import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import BookmarkRoundedIcon from "@mui/icons-material/BookmarkRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";

import Highlighter from "./Highlighter";
import { SearchResultItem } from "./types";
import { useBookmarks } from "@/context/BookmarkContext";
import { DocumentClearance, NoticeSeverity } from "@/components/documents/types";
import { downloadDocumentVersion, saveBlob } from "@/lib/documentsApi";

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
  Restricted: "warning",
  Confidential: "error",
};

function previewButtonLabel(item: SearchResultItem): string {
  const ext = item.fileExtension.toLowerCase();
  if (ext === "pdf") return "Open PDF Reader";
  if (["png", "jpg", "jpeg", "webp", "bmp", "tiff"].includes(ext)) return "Open Image Preview";
  return "Open Document Preview";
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
  const { isBookmarked, toggleBookmark } = useBookmarks();

  const activeIndex = Math.max(
    0,
    results.findIndex((r) => r.id === selectedId)
  );
  const activeDoc = results[activeIndex] || results[0];

  if (!activeDoc) return null;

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
        flexDirection: "row",
        borderRadius: 2,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
        overflow: "hidden",
        height: "calc(100vh - 280px)",
        minHeight: 480,
        maxHeight: 760,
      }}
    >
      {/* LEFT PANE: Keyboard-Navigable Results List */}
      <Box
        role="listbox"
        aria-label="Search results list"
        tabIndex={0}
        onKeyDown={handleListKeyDown}
        sx={{
          width: { md: 340, lg: 380 },
          flexShrink: 0,
          borderRight: "1px solid",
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
            const matchScore =
              typeof item.relevanceScore === "number"
                ? Math.round(item.relevanceScore * 100)
                : null;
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
                      sx={{
                        fontWeight: 700,
                        color: "primary.main",
                        fontSize: "0.74rem",
                        fontFamily: "monospace",
                      }}
                    >
                      {item.orderNo || `DOC-${item.id}`}
                    </Typography>

                    {matchScore !== null && (
                      <Chip
                        label={`${matchScore}%`}
                        size="small"
                        color={matchScore >= 85 ? "success" : "primary"}
                        variant="outlined"
                        sx={{ height: 18, fontSize: "0.65rem", fontWeight: 700, borderRadius: 1 }}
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
          p: 3,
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
              <Typography variant="h6" sx={{ fontWeight: 800, lineHeight: 1.32, mt: 0.25 }}>
                <Highlighter text={activeDoc.title} query={searchQuery} />
              </Typography>
            </Box>

            <Chip
              label={activeDoc.clearance}
              size="small"
              color={CLEARANCE_COLOR[activeDoc.clearance] || "info"}
              variant="outlined"
              sx={{ fontWeight: 700, borderRadius: 1, height: 24, fontSize: "0.72rem", flexShrink: 0 }}
            />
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
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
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
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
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

          {/* Matched Excerpt */}
          {activeDoc.excerptSnippet && (
            <Box sx={{ mb: 2.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
                Matched Passage
              </Typography>
              <Paper
                variant="outlined"
                sx={(theme) => ({
                  p: 2,
                  borderRadius: 1.5,
                  bgcolor: alpha(theme.palette.primary.main, 0.04),
                  borderColor: alpha(theme.palette.primary.main, 0.25),
                  borderLeft: "3px solid",
                  borderLeftColor: "primary.main",
                })}
              >
                <Typography variant="body2" sx={{ lineHeight: 1.65, fontSize: "0.88rem" }}>
                  &ldquo;<Highlighter text={activeDoc.excerptSnippet} query={searchQuery} />&rdquo;
                </Typography>
              </Paper>
            </Box>
          )}

          {/* Uploaded By */}
          {activeDoc.uploadedBy && (
            <Box sx={{ mb: 2.5 }}>
              <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.5 }}>
                Custodian / Uploaded By
              </Typography>
              <Typography variant="body2" sx={{ color: "text.primary", fontWeight: 600 }}>
                {activeDoc.uploadedBy.name}
                {activeDoc.uploadedBy.division ? ` — ${activeDoc.uploadedBy.division}` : ""}
              </Typography>
            </Box>
          )}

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

          <Stack direction="row" spacing={1}>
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
