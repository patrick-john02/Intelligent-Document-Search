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
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import type { RecentIngestion } from "@/lib/adminDashboardApi";
import {
  formatClearanceMeta,
  formatIngestionTimestamp,
  formatProcessingMeta,
  formatProposalMeta,
} from "./formatUtils";

interface AdminRecentIngestionsCardProps {
  ingestions: RecentIngestion[];
  isLoading: boolean;
  error: string | null;
  hasActiveIngestions: boolean;
  previewingDocId: number | null;
  onRefresh: () => void;
  onPreviewDocument: (documentId: number) => void;
}

export default function AdminRecentIngestionsCard({
  ingestions,
  isLoading,
  error,
  hasActiveIngestions,
  previewingDocId,
  onRefresh,
  onPreviewDocument,
}: AdminRecentIngestionsCardProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            flexDirection: { xs: "column", sm: "row" },
            gap: 1.5,
            mb: 2,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                Recent Document Ingestions
              </Typography>
              {hasActiveIngestions && (
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  icon={<CircularProgress size={12} color="inherit" />}
                  label="Auto-updating"
                  sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
                />
              )}
            </Box>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Latest visible document versions with processing and archive review status
            </Typography>
          </Box>

          <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>
            <Tooltip title="Refresh recent ingestions">
              <IconButton
                onClick={onRefresh}
                size="small"
                aria-label="Refresh recent ingestions"
                sx={{ minWidth: 36, minHeight: 36 }}
              >
                <RefreshRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Button
              component={Link}
              href="/archive-review"
              size="small"
              variant="outlined"
              endIcon={<ArrowForwardRoundedIcon />}
              sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 700 }}
            >
              Archive Review Queue
            </Button>
          </Stack>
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
                onClick={onRefresh}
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
            {[1, 2, 3, 4].map((item) => (
              <Paper key={item} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Skeleton width="65%" height={22} />
                <Skeleton width="40%" height={18} sx={{ mt: 0.5 }} />
              </Paper>
            ))}
          </Stack>
        ) : ingestions.length === 0 ? (
          <Box
            sx={{
              py: 4.5,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <DescriptionOutlinedIcon
              sx={{ fontSize: 34, color: "text.disabled", mb: 1 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No recent document ingestions found
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Newly uploaded visible document versions will appear here with their indexing and review status.
            </Typography>
          </Box>
        ) : (
          <>
            {/* Mobile & small tablet stacked cards (prevents horizontal table overflow) */}
            <Stack spacing={1.5} sx={{ display: { xs: "flex", md: "none" } }}>
              {ingestions.map((row) => {
                const clearance = formatClearanceMeta(row.clearance_level);
                const processing = formatProcessingMeta(row.processing_status);
                const proposal = formatProposalMeta(row.archive_review_status);
                const isPreviewing = previewingDocId === row.document_id;
                const dateLabel = formatIngestionTimestamp(row.uploaded_at);

                return (
                  <Paper
                    key={row.version_id}
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: 2 }}
                  >
                    <Stack spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 700, color: "text.primary", overflowWrap: "anywhere" }}
                        >
                          {row.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                          {row.reference_number || "No reference"} • {row.category}
                          {row.document_type ? ` (${row.document_type})` : ""}
                        </Typography>
                      </Box>

                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
                        <Chip
                          size="small"
                          label={`Clearance: ${clearance.label}`}
                          color={clearance.color}
                          sx={{ fontSize: "0.7rem", height: 22, fontWeight: 700 }}
                        />
                        <Chip
                          size="small"
                          variant={row.processing_status === "indexed" ? "filled" : "outlined"}
                          label={processing.label}
                          color={processing.color}
                          sx={{ fontSize: "0.7rem", height: 22, fontWeight: 700 }}
                        />
                        {proposal && (
                          <Chip
                            size="small"
                            variant="outlined"
                            label={proposal.label}
                            color={proposal.color}
                            sx={{ fontSize: "0.7rem", height: 22, fontWeight: 700 }}
                          />
                        )}
                      </Stack>

                      <Stack
                        direction="row"
                        sx={{
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 1,
                          pt: 0.25,
                        }}
                      >
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          {row.uploader_office || "Unassigned Office"} • {dateLabel}
                        </Typography>
                        <Button
                          size="small"
                          variant="text"
                          disabled={isPreviewing}
                          startIcon={
                            isPreviewing ? (
                              <CircularProgress size={14} color="inherit" />
                            ) : (
                              <VisibilityOutlinedIcon fontSize="small" />
                            )
                          }
                          onClick={() => onPreviewDocument(row.document_id)}
                          sx={{ textTransform: "none", fontWeight: 600, minHeight: 36, flexShrink: 0 }}
                        >
                          {isPreviewing ? "Opening..." : "Open"}
                        </Button>
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>

            {/* Tablet landscape & desktop table */}
            <TableContainer sx={{ display: { xs: "none", md: "block" }, overflowX: "auto" }}>
              <Table size="small" aria-label="Recent document ingestions">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Document</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Reference</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Category</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Clearance</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Processing</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Archive Review</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Office</TableCell>
                    <TableCell sx={{ fontWeight: 700 }} align="right">
                      Uploaded
                    </TableCell>
                    <TableCell sx={{ fontWeight: 700 }} align="right">
                      Action
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {ingestions.map((row) => {
                    const clearance = formatClearanceMeta(row.clearance_level);
                    const processing = formatProcessingMeta(row.processing_status);
                    const proposal = formatProposalMeta(row.archive_review_status);
                    const isPreviewing = previewingDocId === row.document_id;
                    const dateLabel = formatIngestionTimestamp(row.uploaded_at);

                    return (
                      <TableRow key={row.version_id} hover>
                        <TableCell sx={{ maxWidth: 280 }}>
                          <Typography
                            variant="body2"
                            sx={{ fontWeight: 600, overflowWrap: "anywhere" }}
                          >
                            {row.title}
                          </Typography>
                          {row.document_type && (
                            <Typography variant="caption" sx={{ color: "text.secondary" }}>
                              Type: {row.document_type}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell
                          sx={{
                            color: "text.secondary",
                            fontWeight: 600,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {row.reference_number || "—"}
                        </TableCell>
                        <TableCell>{row.category}</TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            label={clearance.label}
                            color={clearance.color}
                            sx={{ fontSize: "0.7rem", height: 22, fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell>
                          <Chip
                            size="small"
                            variant={row.processing_status === "indexed" ? "filled" : "outlined"}
                            label={processing.label}
                            color={processing.color}
                            sx={{ fontSize: "0.7rem", height: 22, fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell>
                          {proposal ? (
                            <Chip
                              size="small"
                              variant="outlined"
                              label={proposal.label}
                              color={proposal.color}
                              sx={{ fontSize: "0.7rem", height: 22, fontWeight: 700 }}
                            />
                          ) : (
                            <Typography variant="caption" sx={{ color: "text.secondary" }}>
                              —
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary", fontSize: "0.8rem" }}>
                          {row.uploader_office || "Unassigned"}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ color: "text.secondary", whiteSpace: "nowrap" }}
                        >
                          <Tooltip
                            title={
                              row.upload_time_source === "document_created"
                                ? "Estimated from original document creation date"
                                : row.upload_time_source === "version_upload"
                                ? "Recorded version upload timestamp"
                                : "Upload timestamp unavailable for legacy version"
                            }
                          >
                            <span>{dateLabel}</span>
                          </Tooltip>
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="text"
                            disabled={isPreviewing}
                            startIcon={
                              isPreviewing ? (
                                <CircularProgress size={14} color="inherit" />
                              ) : (
                                <VisibilityOutlinedIcon fontSize="small" />
                              )
                            }
                            onClick={() => onPreviewDocument(row.document_id)}
                            sx={{ textTransform: "none", fontWeight: 600, minHeight: 32 }}
                          >
                            {isPreviewing ? "Opening..." : "Open"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </CardContent>
    </Card>
  );
}
