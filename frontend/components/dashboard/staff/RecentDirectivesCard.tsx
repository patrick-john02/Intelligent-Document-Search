"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import BookmarkRoundedIcon from "@mui/icons-material/BookmarkRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { RecentDirective } from "@/lib/dashboardApi";
import { BookmarkToggleTarget } from "../hooks/useStaffDashboard";
import { extractSeriesYear } from "./dateUtils";

interface RecentDirectivesCardProps {
  documents: RecentDirective[];
  isLoading: boolean;
  error: string | null;
  bookmarkedIds: Set<number>;
  pendingBookmarkIds: Set<number>;
  previewingDocId: number | null;
  onRetry: () => void;
  onToggleBookmark: (target: BookmarkToggleTarget) => void;
  onPreviewDocument: (documentId: number) => void;
}

export default function RecentDirectivesCard({
  documents,
  isLoading,
  error,
  bookmarkedIds,
  pendingBookmarkIds,
  previewingDocId,
  onRetry,
  onToggleBookmark,
  onPreviewDocument,
}: RecentDirectivesCardProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            flexDirection: { xs: "column", sm: "row" },
            gap: 1,
            mb: 2,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
              Recent Archived Directives
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Locate physical records, preview files, or bookmark directives for quick reference
            </Typography>
          </Box>
          <Button
            component={Link}
            href="/documents"
            size="small"
            endIcon={<ArrowForwardRoundedIcon />}
            sx={{ textTransform: "none", fontWeight: 700, flexShrink: 0 }}
          >
            View All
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
          <Stack spacing={1.5}>
            {[1, 2, 3, 4].map((item) => (
              <Paper key={item} variant="outlined" sx={{ p: 1.75, borderRadius: 2 }}>
                <Skeleton variant="text" width="65%" height={24} />
                <Skeleton variant="text" width="42%" height={18} />
              </Paper>
            ))}
          </Stack>
        ) : documents.length === 0 ? (
          <Box
            sx={{
              py: 5,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <DescriptionOutlinedIcon
              sx={{ fontSize: 36, color: "text.disabled", mb: 1 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No recent directives found
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 2 }}>
              Archived directives matching your clearance level will appear here once uploaded.
            </Typography>
            <Button
              component={Link}
              href="/documents"
              size="small"
              variant="outlined"
              sx={{ textTransform: "none", borderRadius: 1.5 }}
            >
              Browse Document Archive
            </Button>
          </Box>
        ) : (
          <Stack spacing={1.5}>
            {documents.map((doc, idx) => {
              const docId = typeof doc.id === "number" ? doc.id : null;
              const title = doc.title?.trim() || "Untitled Directive";
              const orderNo = doc.department_order?.trim() || "Unspecified";
              const seriesYear = extractSeriesYear(doc.series_years);
              const category = doc.category?.name?.trim() || "General Archival";
              const shelfLocation = doc.physical_shelf_location?.trim() || "Shelf Unassigned";
              const isBookmarked = docId !== null && bookmarkedIds.has(docId);
              const isPendingBookmark = docId !== null && pendingBookmarkIds.has(docId);
              const isPreviewing = docId !== null && previewingDocId === docId;

              return (
                <Paper
                  key={docId ?? `directive-${idx}`}
                  variant="outlined"
                  sx={{
                    p: 1.75,
                    borderRadius: 2,
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "stretch", sm: "center" },
                    gap: 1.5,
                    transition: "border-color 150ms ease, background-color 150ms ease",
                    "&:hover": { borderColor: "text.secondary", bgcolor: "action.hover" },
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 1,
                        mb: 0.5,
                        flexWrap: "wrap",
                      }}
                    >
                      <Typography
                        variant="subtitle2"
                        sx={{
                          fontWeight: 700,
                          color: "text.primary",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {title}
                      </Typography>
                      <Chip
                        size="small"
                        label={category}
                        variant="outlined"
                        sx={{ fontSize: "0.7rem", height: 22 }}
                      />
                    </Box>

                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 2,
                        flexWrap: "wrap",
                      }}
                    >
                      <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                        {orderNo}
                        {seriesYear ? ` (${seriesYear})` : ""}
                      </Typography>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: "primary.main" }}>
                        <PlaceOutlinedIcon sx={{ fontSize: 15 }} aria-hidden="true" />
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {shelfLocation}
                        </Typography>
                      </Box>
                    </Box>
                  </Box>

                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                      alignItems: "center",
                      justifyContent: { xs: "flex-end", sm: "flex-start" },
                      flexShrink: 0,
                    }}
                  >
                    {docId !== null && (
                      <Tooltip title={isBookmarked ? "Remove bookmark" : "Bookmark directive"}>
                        <span>
                          <IconButton
                            onClick={() =>
                              onToggleBookmark({
                                documentId: docId,
                                title,
                                departmentOrder: doc.department_order,
                              })
                            }
                            disabled={isPendingBookmark}
                            aria-label={
                              isBookmarked
                                ? `Remove ${title} from bookmarks`
                                : `Bookmark ${title}`
                            }
                            aria-pressed={isBookmarked}
                            color={isBookmarked ? "warning" : "default"}
                            sx={{ minWidth: 40, minHeight: 40 }}
                          >
                            {isPendingBookmark ? (
                              <CircularProgress size={18} color="inherit" />
                            ) : isBookmarked ? (
                              <BookmarkRoundedIcon fontSize="small" />
                            ) : (
                              <BookmarkBorderRoundedIcon fontSize="small" />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                    )}

                    {docId !== null ? (
                      <Button
                        size="small"
                        variant="outlined"
                        disabled={isPreviewing}
                        startIcon={
                          isPreviewing ? (
                            <CircularProgress size={14} color="inherit" />
                          ) : (
                            <VisibilityOutlinedIcon fontSize="small" />
                          )
                        }
                        onClick={() => onPreviewDocument(docId)}
                        sx={{
                          borderRadius: 1.5,
                          textTransform: "none",
                          fontSize: "0.78rem",
                          minHeight: 36,
                        }}
                      >
                        {isPreviewing ? "Opening..." : "Preview"}
                      </Button>
                    ) : (
                      <Button
                        component={Link}
                        href="/documents"
                        size="small"
                        variant="outlined"
                        sx={{
                          borderRadius: 1.5,
                          textTransform: "none",
                          fontSize: "0.78rem",
                          minHeight: 36,
                        }}
                      >
                        View Archive
                      </Button>
                    )}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
