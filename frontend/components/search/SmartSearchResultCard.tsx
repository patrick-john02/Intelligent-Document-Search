"use client";

import React from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";

import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import BookmarkRoundedIcon from "@mui/icons-material/BookmarkRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import PublicRoundedIcon from "@mui/icons-material/PublicRounded";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import GppMaybeRoundedIcon from "@mui/icons-material/GppMaybeRounded";
import LockPersonRoundedIcon from "@mui/icons-material/LockPersonRounded";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";

import Highlighter from "./Highlighter";
import { SearchResultItem } from "./types";
import { useBookmarks } from "@/context/BookmarkContext";
import { DocumentClearance, NoticeSeverity } from "@/components/documents/types";

export interface SmartSearchResultCardProps {
  item: SearchResultItem;
  searchQuery?: string;
  onPreview?: (item: SearchResultItem) => void;
  onAskAi?: (item: SearchResultItem) => void;
  onNotify?: (message: string, severity?: NoticeSeverity) => void;
}

const CLEARANCE_META: Record<
  DocumentClearance,
  { color: "success" | "info" | "warning" | "error"; icon: React.ReactElement }
> = {
  Public: { color: "success", icon: <PublicRoundedIcon sx={{ fontSize: 14 }} /> },
  Internal: { color: "info", icon: <ShieldRoundedIcon sx={{ fontSize: 14 }} /> },
  Restricted: { color: "warning", icon: <GppMaybeRoundedIcon sx={{ fontSize: 14 }} /> },
  Confidential: { color: "error", icon: <LockPersonRoundedIcon sx={{ fontSize: 14 }} /> },
};

function renderFileTypeIcon(fileType: SearchResultItem["fileType"]) {
  if (fileType === "pdf") {
    return <PictureAsPdfRoundedIcon sx={{ fontSize: 15, color: "error.main" }} aria-hidden="true" />;
  }
  if (fileType === "xlsx") {
    return <TableChartRoundedIcon sx={{ fontSize: 15, color: "success.main" }} aria-hidden="true" />;
  }
  if (fileType === "docx") {
    return <ArticleRoundedIcon sx={{ fontSize: 15, color: "info.main" }} aria-hidden="true" />;
  }
  return <InsertDriveFileOutlinedIcon sx={{ fontSize: 15, color: "text.secondary" }} aria-hidden="true" />;
}

export default function SmartSearchResultCard({
  item,
  searchQuery = "",
  onPreview,
  onAskAi,
  onNotify,
}: SmartSearchResultCardProps) {
  const { isBookmarked: checkIsBookmarked, toggleBookmark } = useBookmarks();
  const isBookmarked = checkIsBookmarked(item.id);
  const clearanceMeta = CLEARANCE_META[item.clearance] || CLEARANCE_META.Public;

  const matchPercentage =
    typeof item.relevanceScore === "number" ? Math.round(item.relevanceScore * 100) : null;

  const handleCopyCitation = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const parts = [
      item.orderNo,
      item.title,
      item.seriesYear ? `Series ${item.seriesYear}` : "",
      item.shelfLocation ? `[${item.shelfLocation}]` : "",
    ].filter(Boolean);
    const citation = parts.join(" — ");

    if (!navigator.clipboard) {
      onNotify?.("Clipboard is unavailable in this browser.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(citation);
      onNotify?.("Document citation copied to clipboard.", "success");
    } catch {
      onNotify?.("Could not copy document citation.", "error");
    }
  };

  const handleToggleBookmark = (e: React.MouseEvent) => {
    e.stopPropagation();
    const added = toggleBookmark(item);
    onNotify?.(
      added ? "Document saved to your bookmarks." : "Document removed from bookmarks.",
      "success"
    );
  };

  const extLabel = (item.fileExtension || item.fileType).toUpperCase();

  return (
    <Card
      component="article"
      variant="outlined"
      sx={{
        borderRadius: 1.5,
        borderColor: "divider",
        bgcolor: "background.paper",
        width: "100%",
        transition: "border-color 0.15s ease",
        "&:hover": {
          borderColor: "primary.main",
        },
      }}
    >
      <CardContent sx={{ p: { xs: 2, sm: 2.5 }, "&:last-child": { pb: { xs: 2, sm: 2.5 } } }}>
        {/* Header Row: Format + Category + Status/Clearance/Real Match */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            mb: 1,
          }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <Chip
              size="small"
              variant="outlined"
              icon={renderFileTypeIcon(item.fileType)}
              label={extLabel}
              sx={{
                height: 22,
                fontSize: "0.68rem",
                fontWeight: 700,
                borderRadius: 1,
                borderColor: "divider",
              }}
            />
            <Typography
              variant="caption"
              sx={{ fontWeight: 600, color: "text.secondary", fontSize: "0.76rem" }}
            >
              {item.category}
            </Typography>
          </Stack>

          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            {/* Explicit backend processing status badge when not yet Indexed */}
            {item.processingStatus === "Processing" && (
              <Chip
                icon={<AutorenewRoundedIcon sx={{ fontSize: 14 }} />}
                label={`Processing${item.ingestionStage ? ` (${item.ingestionStage})` : ""}`}
                size="small"
                color="info"
                variant="outlined"
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600, borderRadius: 1 }}
              />
            )}
            {item.processingStatus === "Failed" && (
              <Chip
                icon={<ErrorOutlineRoundedIcon sx={{ fontSize: 14 }} />}
                label="Indexing Failed"
                size="small"
                color="error"
                variant="outlined"
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600, borderRadius: 1 }}
              />
            )}

            <Chip
              icon={clearanceMeta.icon}
              label={item.clearance}
              size="small"
              color={clearanceMeta.color}
              variant="outlined"
              sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600, borderRadius: 1 }}
            />

            {matchPercentage !== null && (
              <Chip
                label={`${matchPercentage}% match`}
                size="small"
                color={matchPercentage >= 85 ? "success" : "primary"}
                variant="outlined"
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
              />
            )}
          </Stack>
        </Box>

        {/* Semantic Clickable Document Title */}
        <Box sx={{ mb: 0.75 }}>
          {onPreview ? (
            <ButtonBase
              onClick={() => onPreview(item)}
              sx={(theme) => ({
                textAlign: "left",
                display: "inline-block",
                borderRadius: 0.75,
                maxWidth: "100%",
                "&:hover .search-doc-title": {
                  color: "primary.main",
                  textDecoration: "underline",
                },
                "&:focus-visible": {
                  outline: `2px solid ${theme.palette.primary.main}`,
                  outlineOffset: 2,
                },
              })}
            >
              <Typography
                variant="h6"
                component="h3"
                className="search-doc-title"
                sx={{
                  fontWeight: 700,
                  fontSize: { xs: "0.98rem", sm: "1.06rem" },
                  color: "text.primary",
                  lineHeight: 1.38,
                  wordBreak: "break-word",
                }}
              >
                <Highlighter text={item.title} query={searchQuery} />
              </Typography>
            </ButtonBase>
          ) : (
            <Typography
              variant="h6"
              component="h3"
              sx={{
                fontWeight: 700,
                fontSize: { xs: "0.98rem", sm: "1.06rem" },
                color: "text.primary",
                lineHeight: 1.38,
                wordBreak: "break-word",
              }}
            >
              <Highlighter text={item.title} query={searchQuery} />
            </Typography>
          )}
        </Box>

        {/* Structured Metadata Line */}
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            fontSize: "0.82rem",
            mb: 1.5,
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 0.75,
          }}
        >
          {item.orderNo && (
            <>
              <Box
                component="span"
                sx={{ fontWeight: 700, color: "text.primary", fontFamily: "monospace" }}
              >
                <Highlighter text={item.orderNo} query={searchQuery} />
              </Box>
              <Box component="span" aria-hidden="true">•</Box>
            </>
          )}
          {item.seriesYear && (
            <>
              <Box component="span">Series {item.seriesYear}</Box>
              <Box component="span" aria-hidden="true">•</Box>
            </>
          )}
          {item.shelfLocation && (
            <>
              <Box component="span">
                <Highlighter text={item.shelfLocation} query={searchQuery} />
              </Box>
              <Box component="span" aria-hidden="true">•</Box>
            </>
          )}
          <Box component="span">{item.fileName}</Box>
        </Typography>

        {/* Matched Passage (if returned by backend retrieval) or Processing Note */}
        {item.excerptSnippet ? (
          <Box
            sx={(theme) => ({
              p: 1.5,
              borderRadius: 1,
              bgcolor: alpha(theme.palette.primary.main, 0.04),
              borderLeft: "3px solid",
              borderColor: "primary.main",
              mb: 1.75,
            })}
          >
            <Typography
              variant="body2"
              sx={{ color: "text.primary", lineHeight: 1.6, fontSize: "0.85rem" }}
            >
              &ldquo;<Highlighter text={item.excerptSnippet} query={searchQuery} />&rdquo;
            </Typography>
            {item.matchedPages && item.matchedPages.length > 0 && (
              <Typography
                variant="caption"
                sx={{ color: "text.secondary", fontWeight: 600, display: "block", mt: 0.5 }}
              >
                Matched on {item.matchedPages.length === 1 ? "page" : "pages"}{" "}
                {item.matchedPages.join(", ")}
              </Typography>
            )}
          </Box>
        ) : item.summary ? (
          <Typography
            variant="body2"
            sx={{ color: "text.secondary", lineHeight: 1.55, fontSize: "0.84rem", mb: 1.5 }}
          >
            {item.summary}
          </Typography>
        ) : null}

        {/* Classification Tags */}
        {item.tags.length > 0 && (
          <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.75, mb: 1.75 }}>
            {item.tags.slice(0, 5).map((tag) => (
              <Chip
                key={tag.name}
                label={tag.name}
                size="small"
                variant="outlined"
                sx={{ height: 24, fontSize: "0.72rem", borderRadius: 1, borderColor: "divider" }}
              />
            ))}
          </Stack>
        )}

        {/* Footer Actions */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pt: 1.25,
            borderTop: "1px solid",
            borderColor: "divider",
            flexWrap: "wrap",
            gap: 1,
          }}
        >
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            {item.fileSize}
            {item.version ? ` • ${item.version}` : ""}
            {item.ingestedDate ? ` • Uploaded ${item.ingestedDate}` : ""}
          </Typography>

          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexWrap: "wrap" }}>
            <Tooltip title="Copy citation">
              <IconButton
                size="small"
                onClick={handleCopyCitation}
                aria-label={`Copy citation for ${item.title}`}
                sx={{ minWidth: 36, minHeight: 36 }}
              >
                <ContentCopyRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>

            <Tooltip title={isBookmarked ? "Remove bookmark" : "Save bookmark"}>
              <IconButton
                size="small"
                onClick={handleToggleBookmark}
                color={isBookmarked ? "primary" : "default"}
                aria-label={
                  isBookmarked ? `Remove ${item.title} from bookmarks` : `Save ${item.title} to bookmarks`
                }
                aria-pressed={isBookmarked}
                sx={{ minWidth: 36, minHeight: 36 }}
              >
                {isBookmarked ? (
                  <BookmarkRoundedIcon sx={{ fontSize: 19 }} />
                ) : (
                  <BookmarkBorderRoundedIcon sx={{ fontSize: 19 }} />
                )}
              </IconButton>
            </Tooltip>

            {onPreview && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => onPreview(item)}
                startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  borderRadius: 1.25,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  minHeight: 34,
                  px: 1.5,
                }}
              >
                Preview
              </Button>
            )}

            {onAskAi && (
              <Button
                size="small"
                variant="contained"
                onClick={() => onAskAi(item)}
                startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  borderRadius: 1.25,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.8rem",
                  minHeight: 34,
                  px: 1.5,
                  boxShadow: "none",
                }}
              >
                Ask Mayumi
              </Button>
            )}
          </Stack>
        </Box>
      </CardContent>
    </Card>
  );
}
