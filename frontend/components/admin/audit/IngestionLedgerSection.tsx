"use client";

import React, { useState } from "react";
import Alert from "@mui/material/Alert";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import FormControl from "@mui/material/FormControl";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import HourglassTopRoundedIcon from "@mui/icons-material/HourglassTopRounded";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type {
  ClearanceLevel,
  ProposalStatus,
  RecentIngestion,
} from "@/lib/adminDashboardApi";
import type { DashboardUploadStatus } from "@/lib/dashboardApi";
import {
  CLEARANCE_COLORS,
  CLEARANCE_LABELS,
  PROCESSING_STATUS_LABELS,
  PROPOSAL_STATUS_LABELS,
  type AuditSectionState,
  formatAuditDateTime,
} from "./useAdminAudit";

interface IngestionLedgerSectionProps {
  section: AuditSectionState<RecentIngestion[]>;
  totalCount: number;
  selectedVersionId: number | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  clearanceFilter: ClearanceLevel | "All";
  onClearanceChange: (value: ClearanceLevel | "All") => void;
  processingFilter: DashboardUploadStatus | "All";
  onProcessingChange: (value: DashboardUploadStatus | "All") => void;
  reviewFilter: ProposalStatus | "none" | "All";
  onReviewChange: (value: ProposalStatus | "none" | "All") => void;
  officeFilter: string;
  onOfficeChange: (value: string) => void;
  availableOffices: string[];
  activeFilterCount: number;
  isFilterActive: boolean;
  onResetFilters: () => void;
  onRetry: () => void;
  onInspect: (record: RecentIngestion) => void;
}

export function ClearanceBadge({ level }: { level: ClearanceLevel }) {
  const icon =
    level === "public" ? (
      <PublicOutlinedIcon sx={{ fontSize: 13 }} />
    ) : level === "internal" ? (
      <ShieldOutlinedIcon sx={{ fontSize: 13 }} />
    ) : (
      <LockOutlinedIcon sx={{ fontSize: 13 }} />
    );

  return (
    <Chip
      size="small"
      variant="outlined"
      color={CLEARANCE_COLORS[level]}
      icon={icon}
      label={CLEARANCE_LABELS[level]}
      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
    />
  );
}

export function ProcessingStatusChip({ status }: { status: DashboardUploadStatus }) {
  const config: Record<
    DashboardUploadStatus,
    { color: "success" | "info" | "warning" | "error" | "default"; icon: React.ReactElement }
  > = {
    indexed: {
      color: "success",
      icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />,
    },
    processing: {
      color: "info",
      icon: <SyncRoundedIcon sx={{ fontSize: 13 }} />,
    },
    queued: {
      color: "warning",
      icon: <HourglassTopRoundedIcon sx={{ fontSize: 13 }} />,
    },
    failed: {
      color: "error",
      icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 13 }} />,
    },
    unknown: {
      color: "default",
      icon: <HourglassTopRoundedIcon sx={{ fontSize: 13 }} />,
    },
  };
  const { color, icon } = config[status];

  return (
    <Chip
      size="small"
      variant="outlined"
      color={color}
      icon={icon}
      label={PROCESSING_STATUS_LABELS[status]}
      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
    />
  );
}

export function ReviewStatusChip({ status }: { status: ProposalStatus | null }) {
  if (!status) {
    return (
      <Typography variant="caption" sx={{ color: "text.secondary" }}>
        Not queued
      </Typography>
    );
  }
  const colorMap: Record<ProposalStatus, "warning" | "success" | "info" | "error" | "default"> = {
    pending: "warning",
    accepted: "success",
    edited: "info",
    rejected: "error",
    failed: "error",
    superseded: "default",
  };
  const icon =
    status === "accepted" || status === "edited" ? (
      <CheckCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />
    ) : status === "failed" || status === "rejected" ? (
      <ErrorOutlineRoundedIcon sx={{ fontSize: 13 }} />
    ) : (
      <HourglassTopRoundedIcon sx={{ fontSize: 13 }} />
    );

  return (
    <Chip
      size="small"
      variant="outlined"
      color={colorMap[status]}
      icon={icon}
      label={PROPOSAL_STATUS_LABELS[status]}
      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
    />
  );
}

export default function IngestionLedgerSection({
  section,
  totalCount,
  selectedVersionId,
  searchQuery,
  onSearchChange,
  clearanceFilter,
  onClearanceChange,
  processingFilter,
  onProcessingChange,
  reviewFilter,
  onReviewChange,
  officeFilter,
  onOfficeChange,
  availableOffices,
  activeFilterCount,
  isFilterActive,
  onResetFilters,
  onRetry,
  onInspect,
}: IngestionLedgerSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const filterControls = (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: 1,
        alignItems: "center",
        width: { xs: "100%", md: "auto" },
      }}
    >
      <FormControl
        size="small"
        sx={{ minWidth: { xs: 0, sm: 145 }, flex: { xs: "1 1 135px", sm: "0 0 auto" } }}
      >
        <Select
          value={clearanceFilter}
          onChange={(e) => onClearanceChange(e.target.value as ClearanceLevel | "All")}
          displayEmpty
          inputProps={{ "aria-label": "Filter by clearance level" }}
          sx={{ borderRadius: 1.5, fontSize: "0.8rem", height: 36, bgcolor: "background.paper" }}
        >
          <MenuItem value="All" sx={{ fontSize: "0.8rem" }}>
            All Clearances
          </MenuItem>
          {(Object.keys(CLEARANCE_LABELS) as ClearanceLevel[]).map((tier) => (
            <MenuItem key={tier} value={tier} sx={{ fontSize: "0.8rem" }}>
              {CLEARANCE_LABELS[tier]}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      <FormControl
        size="small"
        sx={{ minWidth: { xs: 0, sm: 145 }, flex: { xs: "1 1 135px", sm: "0 0 auto" } }}
      >
        <Select
          value={processingFilter}
          onChange={(e) => onProcessingChange(e.target.value as DashboardUploadStatus | "All")}
          displayEmpty
          inputProps={{ "aria-label": "Filter by processing status" }}
          sx={{ borderRadius: 1.5, fontSize: "0.8rem", height: 36, bgcolor: "background.paper" }}
        >
          <MenuItem value="All" sx={{ fontSize: "0.8rem" }}>
            All Pipeline States
          </MenuItem>
          <MenuItem value="indexed" sx={{ fontSize: "0.8rem" }}>
            Indexed
          </MenuItem>
          <MenuItem value="processing" sx={{ fontSize: "0.8rem" }}>
            Processing
          </MenuItem>
          <MenuItem value="queued" sx={{ fontSize: "0.8rem" }}>
            Queued
          </MenuItem>
          <MenuItem value="failed" sx={{ fontSize: "0.8rem" }}>
            Failed
          </MenuItem>
        </Select>
      </FormControl>

      <FormControl
        size="small"
        sx={{ minWidth: { xs: 0, sm: 155 }, flex: { xs: "1 1 140px", sm: "0 0 auto" } }}
      >
        <Select
          value={reviewFilter}
          onChange={(e) => onReviewChange(e.target.value as ProposalStatus | "none" | "All")}
          displayEmpty
          inputProps={{ "aria-label": "Filter by archive review status" }}
          sx={{ borderRadius: 1.5, fontSize: "0.8rem", height: 36, bgcolor: "background.paper" }}
        >
          <MenuItem value="All" sx={{ fontSize: "0.8rem" }}>
            All Review States
          </MenuItem>
          <MenuItem value="pending" sx={{ fontSize: "0.8rem" }}>
            Pending Review
          </MenuItem>
          <MenuItem value="accepted" sx={{ fontSize: "0.8rem" }}>
            Accepted
          </MenuItem>
          <MenuItem value="edited" sx={{ fontSize: "0.8rem" }}>
            Accepted (Edited)
          </MenuItem>
          <MenuItem value="rejected" sx={{ fontSize: "0.8rem" }}>
            Rejected
          </MenuItem>
          <MenuItem value="failed" sx={{ fontSize: "0.8rem" }}>
            Failed
          </MenuItem>
          <MenuItem value="none" sx={{ fontSize: "0.8rem" }}>
            Not Queued
          </MenuItem>
        </Select>
      </FormControl>

      {availableOffices.length > 0 && (
        <FormControl
          size="small"
          sx={{ minWidth: { xs: 0, sm: 155 }, flex: { xs: "1 1 145px", sm: "0 0 auto" } }}
        >
          <Select
            value={officeFilter}
            onChange={(e) => onOfficeChange(e.target.value)}
            displayEmpty
            inputProps={{ "aria-label": "Filter by uploader office" }}
            sx={{ borderRadius: 1.5, fontSize: "0.8rem", height: 36, bgcolor: "background.paper" }}
          >
            <MenuItem value="All" sx={{ fontSize: "0.8rem" }}>
              All Offices
            </MenuItem>
            {availableOffices.map((office) => (
              <MenuItem key={office} value={office} sx={{ fontSize: "0.8rem" }}>
                {office}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      )}

      {isFilterActive && (
        <Button
          size="small"
          onClick={onResetFilters}
          startIcon={<CloseRoundedIcon sx={{ fontSize: 15 }} />}
          sx={{ fontSize: "0.76rem", color: "text.secondary", height: 36, px: 1 }}
        >
          Clear Filters
        </Button>
      )}
    </Box>
  );

  return (
    <Stack spacing={2}>
      {/* Search & Filter Toolbar */}
      <Box
        role="toolbar"
        aria-label="Filter document ingestions ledger"
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          flexWrap: { md: "wrap" },
          gap: 1.25,
          alignItems: { xs: "stretch", md: "center" },
          justifyContent: "space-between",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1,
            flex: { md: "1 1 280px" },
            minWidth: 0,
          }}
        >
          <TextField
            size="small"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search title, reference no., category, or office..."
            slotProps={{
              htmlInput: { "aria-label": "Search ingestion records" },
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
                      aria-label="Clear ingestion search"
                      onClick={() => onSearchChange("")}
                    >
                      <ClearRoundedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
            sx={{
              flex: 1,
              maxWidth: { md: 420 },
              minWidth: 0,
              "& .MuiOutlinedInput-root": {
                borderRadius: 2,
                fontSize: "0.84rem",
                height: 36,
                bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
              },
            }}
          />

          {isMobile && (
            <Badge badgeContent={activeFilterCount} color="primary" overlap="rectangular">
              <Button
                size="small"
                variant={mobileFiltersOpen || activeFilterCount > 0 ? "contained" : "outlined"}
                color={mobileFiltersOpen || activeFilterCount > 0 ? "primary" : "inherit"}
                aria-expanded={mobileFiltersOpen}
                aria-label="Toggle ingestion filters"
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                startIcon={<TuneRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  height: 36,
                  borderRadius: 1.5,
                  flexShrink: 0,
                  ...(!(mobileFiltersOpen || activeFilterCount > 0) && {
                    borderColor: "divider",
                    color: "text.secondary",
                  }),
                }}
              >
                Filters
              </Button>
            </Badge>
          )}
        </Box>

        {isMobile ? (
          <Collapse in={mobileFiltersOpen} timeout="auto" unmountOnExit>
            <Box sx={{ pt: 0.25 }}>{filterControls}</Box>
          </Collapse>
        ) : (
          filterControls
        )}
      </Box>

      {/* Error State */}
      {section.error && (
        <Alert
          severity="error"
          sx={{ borderRadius: 2 }}
          action={
            <Button color="inherit" size="small" onClick={onRetry}>
              Retry
            </Button>
          }
        >
          Could not load ingestion ledger: {section.error}
        </Alert>
      )}

      {/* Loading Skeletons */}
      {section.isLoading && section.data.length === 0 ? (
        isMobile ? (
          <Stack spacing={1.5}>
            {Array.from({ length: 4 }).map((_, idx) => (
              <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
                <Skeleton variant="text" width="75%" height={22} />
                <Skeleton variant="text" width="45%" height={16} sx={{ mb: 1 }} />
                <Skeleton variant="rounded" width={180} height={22} />
              </Paper>
            ))}
          </Stack>
        ) : (
          <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
            <Stack spacing={1.25}>
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={44} />
              ))}
            </Stack>
          </Paper>
        )
      ) : section.error && section.data.length === 0 ? null : section.data.length === 0 ? (
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 4, sm: 5 },
            textAlign: "center",
            borderRadius: 2,
            borderColor: "divider",
            bgcolor: "background.paper",
          }}
        >
          {isFilterActive ? (
            <>
              <FilterAltOffRoundedIcon sx={{ fontSize: 42, color: "text.disabled", mb: 1 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                No matching ingestion records
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
                No recent ingestions match your current search or clearance filters.
              </Typography>
              <Button
                size="small"
                variant="outlined"
                onClick={onResetFilters}
                startIcon={<FilterAltOffRoundedIcon />}
              >
                Clear Filters
              </Button>
            </>
          ) : (
            <>
              <DescriptionOutlinedIcon sx={{ fontSize: 42, color: "text.disabled", mb: 1 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                No document ingestions recorded yet
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                Newly uploaded document versions and their clearance assignments will appear here.
              </Typography>
            </>
          )}
        </Paper>
      ) : (
        <>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Showing {section.data.length} of {totalCount} recent ingestion
            {totalCount === 1 ? " record" : " records"}
          </Typography>

          {isMobile ? (
            <Stack spacing={1.5} role="list" aria-label="Document ingestion and clearance records">
              {section.data.map((record) => {
                const isSelected = selectedVersionId === record.version_id;
                return (
                  <Paper
                    key={record.version_id}
                    role="listitem"
                    variant="outlined"
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      bgcolor: isSelected ? "action.selected" : "background.paper",
                      borderColor: isSelected ? "primary.main" : "divider",
                    }}
                  >
                    <Stack spacing={1.1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                          {record.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                          {record.reference_number || "No reference"} · {record.category}
                        </Typography>
                      </Box>

                      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                        <ClearanceBadge level={record.clearance_level} />
                        <ProcessingStatusChip status={record.processing_status} />
                        {record.archive_review_status && (
                          <ReviewStatusChip status={record.archive_review_status} />
                        )}
                      </Stack>

                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        {record.uploader_office || "Office unspecified"} ·{" "}
                        {formatAuditDateTime(record.uploaded_at)}
                      </Typography>

                      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => onInspect(record)}
                          startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                        >
                          Inspect Record
                        </Button>
                      </Box>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          ) : (
            <TableContainer
              component={Paper}
              variant="outlined"
              sx={{ borderRadius: 2, borderColor: "divider", bgcolor: "background.paper" }}
            >
              <Table size="small" aria-label="Document ingestion and clearance ledger">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell scope="col">Document &amp; Reference</TableCell>
                    <TableCell scope="col">Clearance</TableCell>
                    <TableCell scope="col">Pipeline</TableCell>
                    <TableCell scope="col">Archive Review</TableCell>
                    <TableCell scope="col">Office &amp; Timestamp</TableCell>
                    <TableCell scope="col" align="right">
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {section.data.map((record) => {
                    const isSelected = selectedVersionId === record.version_id;
                    return (
                      <TableRow
                        key={record.version_id}
                        hover
                        selected={isSelected}
                        tabIndex={0}
                        onClick={() => onInspect(record)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onInspect(record);
                          }
                        }}
                        sx={{
                          cursor: "pointer",
                          "&:focus-visible": {
                            outline: "2px solid",
                            outlineColor: "primary.main",
                            outlineOffset: -2,
                          },
                        }}
                      >
                        <TableCell sx={{ maxWidth: 320 }}>
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{ fontWeight: 700, fontSize: "0.83rem" }}
                          >
                            {record.title}
                          </Typography>
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{ color: "text.secondary", display: "block" }}
                          >
                            {record.reference_number || "No ref"} · {record.category}
                            {record.document_type ? ` · ${record.document_type}` : ""}
                          </Typography>
                        </TableCell>

                        <TableCell>
                          <ClearanceBadge level={record.clearance_level} />
                        </TableCell>

                        <TableCell>
                          <ProcessingStatusChip status={record.processing_status} />
                        </TableCell>

                        <TableCell>
                          <ReviewStatusChip status={record.archive_review_status} />
                        </TableCell>

                        <TableCell>
                          <Typography variant="body2" noWrap sx={{ fontSize: "0.78rem", fontWeight: 600 }}>
                            {record.uploader_office || "Unspecified office"}
                          </Typography>
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{ color: "text.secondary", display: "block" }}
                          >
                            {formatAuditDateTime(record.uploaded_at)}
                          </Typography>
                        </TableCell>

                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="text"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect(record);
                            }}
                            startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                            sx={{ fontSize: "0.76rem" }}
                          >
                            Inspect
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}
    </Stack>
  );
}
