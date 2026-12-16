"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import BookmarkRemoveOutlinedIcon from "@mui/icons-material/BookmarkRemoveOutlined";
import BookmarkRoundedIcon from "@mui/icons-material/BookmarkRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { BookmarkListItem } from "@/lib/dashboardApi";
import { formatDashboardTimestamp } from "./dateUtils";

interface BookmarkedDirectivesCardProps {
  bookmarks: BookmarkListItem[];
  isLoading: boolean;
  isLoadingMore: boolean;
  hasMore: boolean;
  error: string | null;
  pendingBookmarkIds: Set<number>;
  previewingDocId: number | null;
  onRetry: () => void;
  onLoadMore: () => void;
  onRemoveBookmark: (documentId: number) => void;
  onPreviewDocument: (documentId: number) => void;
}

export default function BookmarkedDirectivesCard({
  bookmarks,
  isLoading,
  isLoadingMore,
  hasMore,
  error,
  pendingBookmarkIds,
  previewingDocId,
  onRetry,
  onLoadMore,
  onRemoveBookmark,
  onPreviewDocument,
}: BookmarkedDirectivesCardProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            mb: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            <BookmarkRoundedIcon fontSize="small" sx={{ color: "warning.main" }} aria-hidden="true" />
            <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 800 }}>
              Bookmarked Directives
            </Typography>
          </Box>
          <Button
            component={Link}
            href="/bookmarks"
            size="small"
            sx={{ textTransform: "none", fontWeight: 700, flexShrink: 0 }}
          >
            Manage
          </Button>
        </Box>

        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2, borderRadius: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                startIcon={<RefreshRoundedIcon fontSize="small" />}
                onClick={onRetry}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                Retry
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {isLoading ? (
          <Stack spacing={1.25}>
            {[1, 2, 3].map((item) => (
              <Box
                key={item}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Skeleton variant="text" width="75%" height={20} />
                <Skeleton variant="text" width="45%" height={16} />
              </Box>
            ))}
          </Stack>
        ) : bookmarks.length === 0 ? (
          <Box
            sx={{
              py: 3.5,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <BookmarkBorderRoundedIcon
              sx={{ fontSize: 30, color: "text.disabled", mb: 0.75 }}
              aria-hidden="true"
            />
            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No bookmarked directives
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Use the bookmark icon on any recent directive to pin it here.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.25}>
            {bookmarks.map((bm) => {
              const isRemoving = pendingBookmarkIds.has(bm.document_id);
              const isPreviewing = previewingDocId === bm.document_id;
              const savedLabel = formatDashboardTimestamp(bm.created_at);

              return (
                <Box
                  key={bm.document_id}
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: "divider",
                    display: "flex",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    gap: 1,
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: 700,
                        color: "text.primary",
                        mb: 0.25,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {bm.title || `Directive #${bm.document_id}`}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                      {bm.department_order || "Unspecified order"}
                      {savedLabel ? ` • Saved ${savedLabel}` : ""}
                    </Typography>
                  </Box>

                  <Stack direction="row" spacing={0.25} sx={{ flexShrink: 0 }}>
                    <Tooltip title="Preview directive">
                      <span>
                        <IconButton
                          size="small"
                          disabled={isPreviewing}
                          onClick={() => onPreviewDocument(bm.document_id)}
                          aria-label={`Preview ${bm.title || `directive ${bm.document_id}`}`}
                          sx={{ minWidth: 36, minHeight: 36 }}
                        >
                          {isPreviewing ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <VisibilityOutlinedIcon fontSize="small" />
                          )}
                        </IconButton>
                      </span>
                    </Tooltip>

                    <Tooltip title="Remove bookmark">
                      <span>
                        <IconButton
                          size="small"
                          disabled={isRemoving}
                          onClick={() => onRemoveBookmark(bm.document_id)}
                          aria-label={`Remove bookmark for ${bm.title || `directive ${bm.document_id}`}`}
                          color="default"
                          sx={{ minWidth: 36, minHeight: 36 }}
                        >
                          {isRemoving ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <BookmarkRemoveOutlinedIcon fontSize="small" />
                          )}
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </Box>
              );
            })}

            {hasMore && (
              <Button
                size="small"
                variant="outlined"
                fullWidth
                disabled={isLoadingMore}
                onClick={onLoadMore}
                sx={{ textTransform: "none", borderRadius: 1.5, mt: 0.5 }}
              >
                {isLoadingMore ? "Loading more..." : "Load more bookmarks"}
              </Button>
            )}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
