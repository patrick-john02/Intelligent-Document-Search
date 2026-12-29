"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";

import type { CategoryDistributionItem, RecentIngestion } from "@/lib/adminDashboardApi";
import { formatAuditDateTime } from "@/components/admin/audit/auditUtils";
import {
  ClearanceBadge,
  ProcessingStatusChip,
  ReviewStatusChip,
} from "@/components/admin/audit/IngestionLedgerSection";
import {
  DB_HEALTH_INGESTIONS_LIMIT,
  type HealthSectionState,
  type PipelineBreakdown,
  type PipelineFilter,
} from "./useDatabaseHealth";

interface IndexingHealthSectionProps {
  ingestions: HealthSectionState<RecentIngestion[]>;
  isIngestionsCapped: boolean;
  pipelineBreakdown: PipelineBreakdown;
  pipelineFilter: PipelineFilter;
  onFilterChange: (next: PipelineFilter) => void;
  onRetryIngestions: () => void;
  categoryDistribution: HealthSectionState<CategoryDistributionItem[]>;
  onRetryCategories: () => void;
}

export default function IndexingHealthSection({
  ingestions,
  isIngestionsCapped,
  pipelineBreakdown,
  pipelineFilter,
  onFilterChange,
  onRetryIngestions,
  categoryDistribution,
  onRetryCategories,
}: IndexingHealthSectionProps) {
  const activeCount = pipelineBreakdown.processing + pipelineBreakdown.queued;
  const totalCategoryDocs = categoryDistribution.data.reduce((sum, item) => sum + item.count, 0);

  return (
    <Stack spacing={3}>
      {/* 1. Recent Document Version Indexing Ledger */}
      <Stack spacing={1.75}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", md: "center" },
            gap: 1.25,
          }}
        >
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
              Recent Version Indexing Pipeline
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
              Live status of the {isIngestionsCapped ? `latest ${DB_HEALTH_INGESTIONS_LIMIT}` : pipelineBreakdown.total}{" "}
              document versions passing through extraction, chunking, and PGVector embedding.
            </Typography>
          </Box>

          <Stack
            direction="row"
            spacing={1}
            useFlexGap
            sx={{ alignItems: "center", flexWrap: "wrap", justifyContent: { xs: "flex-start", md: "flex-end" } }}
          >
            <ToggleButtonGroup
              size="small"
              exclusive
              value={pipelineFilter}
              onChange={(_, next: PipelineFilter | null) => {
                if (next) onFilterChange(next);
              }}
              aria-label="Filter recent indexing versions"
              sx={{
                "& .MuiToggleButton-root": {
                  px: 1.5,
                  py: 0.55,
                  fontSize: "0.78rem",
                  fontWeight: 600,
                },
              }}
            >
              <ToggleButton value="all">All ({pipelineBreakdown.total})</ToggleButton>
              <ToggleButton value="active">Active ({activeCount})</ToggleButton>
              <ToggleButton value="failed">Failed ({pipelineBreakdown.failed})</ToggleButton>
            </ToggleButtonGroup>

            <Button
              size="small"
              variant="outlined"
              component={Link}
              href="/admin/audit"
              endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
            >
              Full Audit Ledger
            </Button>
          </Stack>
        </Box>

        {ingestions.error && (
          <Alert
            severity="error"
            sx={{ borderRadius: 2 }}
            action={
              <Button color="inherit" size="small" onClick={onRetryIngestions}>
                Retry
              </Button>
            }
          >
            Could not load indexing pipeline versions: {ingestions.error}
          </Alert>
        )}

        {ingestions.isLoading && ingestions.data.length === 0 ? (
          <Stack spacing={1.25}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} variant="rounded" height={44} />
            ))}
          </Stack>
        ) : ingestions.error && ingestions.data.length === 0 ? null : ingestions.data.length === 0 ? (
          <Paper
            variant="outlined"
            sx={{ p: 4, textAlign: "center", borderRadius: 2, bgcolor: "background.default" }}
          >
            <CheckCircleOutlineRoundedIcon
              sx={{
                fontSize: 38,
                color: pipelineFilter === "failed" ? "success.main" : "text.disabled",
                mb: 0.75,
              }}
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              {pipelineFilter === "failed"
                ? "No failed indexing versions in the recent window"
                : pipelineFilter === "active"
                  ? "No versions currently queued or processing"
                  : "No document versions recorded yet"}
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {pipelineFilter === "all"
                ? "Upload documents to monitor extraction and PGVector indexing progress."
                : "Switch back to All to inspect recently indexed versions."}
            </Typography>
          </Paper>
        ) : (
          <>
            {/* Mobile Card List (CSS responsive, zero hydration flash) */}
            <Stack
              spacing={1.25}
              role="list"
              aria-label="Recent indexing versions"
              sx={{ display: { xs: "flex", md: "none" } }}
            >
              {ingestions.data.map((item) => (
                <Paper
                  key={item.version_id}
                  role="listitem"
                  variant="outlined"
                  sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "background.default" }}
                >
                  <Stack spacing={1}>
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                        {item.title}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                        Doc #{item.document_id} · Ver #{item.version_id} · {item.category}
                      </Typography>
                    </Box>

                    <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                      <ProcessingStatusChip status={item.processing_status} />
                      <ClearanceBadge level={item.clearance_level} />
                      {item.archive_review_status && (
                        <ReviewStatusChip status={item.archive_review_status} />
                      )}
                    </Stack>

                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {item.uploader_office || "Office unspecified"} ·{" "}
                      {formatAuditDateTime(item.uploaded_at)}
                    </Typography>
                  </Stack>
                </Paper>
              ))}
            </Stack>

            {/* Desktop Table */}
            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{
                display: { xs: "none", md: "block" },
                borderRadius: 1.5,
                borderColor: "divider",
              }}
            >
              <Table size="small" aria-label="Recent indexing versions table">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell scope="col">Version / Document</TableCell>
                    <TableCell scope="col">Indexing State</TableCell>
                    <TableCell scope="col">Archive Review</TableCell>
                    <TableCell scope="col">Clearance</TableCell>
                    <TableCell scope="col">Category &amp; Type</TableCell>
                    <TableCell scope="col">Timestamp</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {ingestions.data.map((item) => (
                    <TableRow key={item.version_id} hover>
                      <TableCell sx={{ maxWidth: 300 }}>
                        <Typography variant="body2" noWrap sx={{ fontWeight: 700, fontSize: "0.82rem" }}>
                          {item.title}
                        </Typography>
                        <Typography
                          variant="caption"
                          noWrap
                          sx={{ color: "text.secondary", fontFamily: "monospace", display: "block" }}
                        >
                          doc #{item.document_id} · ver #{item.version_id}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <ProcessingStatusChip status={item.processing_status} />
                      </TableCell>
                      <TableCell>
                        <ReviewStatusChip status={item.archive_review_status} />
                      </TableCell>
                      <TableCell>
                        <ClearanceBadge level={item.clearance_level} />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" noWrap sx={{ fontSize: "0.78rem" }}>
                          {item.category}
                        </Typography>
                        <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                          {item.document_type || "Unclassified"}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Typography variant="caption" noWrap sx={{ color: "text.secondary" }}>
                          {formatAuditDateTime(item.uploaded_at)}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </Stack>

      {/* 2. Category Volume Distribution */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2, bgcolor: "background.default" }}>
        <Stack spacing={1.75}>
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1,
            }}
          >
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                Indexed Archive Distribution by Category
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Live relational record counts across active document categories.
              </Typography>
            </Box>
            {!categoryDistribution.isLoading && !categoryDistribution.error && (
              <Chip
                size="small"
                variant="outlined"
                label={`${totalCategoryDocs} Total Records`}
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
              />
            )}
          </Box>

          {categoryDistribution.error && (
            <Alert
              severity="error"
              sx={{ borderRadius: 1.5 }}
              action={
                <Button color="inherit" size="small" onClick={onRetryCategories}>
                  Retry
                </Button>
              }
            >
              Could not load category distribution: {categoryDistribution.error}
            </Alert>
          )}

          {categoryDistribution.isLoading && categoryDistribution.data.length === 0 ? (
            <Stack spacing={1.25}>
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={34} />
              ))}
            </Stack>
          ) : categoryDistribution.data.length === 0 && !categoryDistribution.error ? (
            <Box sx={{ py: 2, textAlign: "center" }}>
              <FolderOutlinedIcon sx={{ fontSize: 32, color: "text.disabled", mb: 0.5 }} />
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                No archived records indexed across categories yet.
              </Typography>
            </Box>
          ) : (
            <Stack spacing={1.25}>
              {categoryDistribution.data.map((cat) => {
                const pct =
                  totalCategoryDocs > 0 ? Math.round((cat.count / totalCategoryDocs) * 100) : 0;
                return (
                  <Box key={cat.category_id}>
                    <Box
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        mb: 0.4,
                        gap: 1,
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700 }}>
                        {cat.label}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                        {cat.count} ({pct}%)
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={pct}
                      aria-label={`${cat.label}: ${cat.count} records (${pct}%)`}
                      sx={{
                        height: 6,
                        borderRadius: 1,
                        bgcolor: (theme) => alpha(theme.palette.text.primary, 0.08),
                      }}
                    />
                  </Box>
                );
              })}
            </Stack>
          )}
        </Stack>
      </Paper>
    </Stack>
  );
}
