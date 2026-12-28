"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { ArchiveProposal } from "@/lib/archiveReviewApi";
import {
  type AuditReviewStatusFilter,
  type AuditSectionState,
  PROPOSAL_STATUS_LABELS,
  formatAuditDateTime,
} from "./useAdminAudit";
import { ReviewStatusChip } from "./IngestionLedgerSection";

interface ReviewDecisionsSectionProps {
  section: AuditSectionState<ArchiveProposal[]>;
  totalCount: number;
  selectedProposalId: number | null;
  statusFilter: AuditReviewStatusFilter;
  onStatusChange: (value: AuditReviewStatusFilter) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onRetry: () => void;
  onInspect: (proposal: ArchiveProposal) => void;
}

const STATUS_OPTIONS: { value: AuditReviewStatusFilter; label: string }[] = [
  { value: "accepted", label: "Accepted" },
  { value: "edited", label: "Edited" },
  { value: "rejected", label: "Rejected" },
  { value: "failed", label: "Failed" },
  { value: "pending", label: "Pending" },
];

export default function ReviewDecisionsSection({
  section,
  totalCount,
  selectedProposalId,
  statusFilter,
  onStatusChange,
  searchQuery,
  onSearchChange,
  onRetry,
  onInspect,
}: ReviewDecisionsSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  return (
    <Stack spacing={2}>
      {/* Controls */}
      <Box
        role="toolbar"
        aria-label="Filter archive review decisions"
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 1.25,
          alignItems: { xs: "stretch", md: "center" },
          justifyContent: "space-between",
        }}
      >
        <Box sx={{ overflowX: "auto", pb: { xs: 0.5, md: 0 } }}>
          <ToggleButtonGroup
            size="small"
            exclusive
            value={statusFilter}
            onChange={(_, next: AuditReviewStatusFilter | null) => {
              if (next) onStatusChange(next);
            }}
            aria-label="Filter review decisions by outcome"
            sx={{
              flexWrap: "nowrap",
              "& .MuiToggleButton-root": {
                textTransform: "none",
                px: 1.5,
                py: 0.65,
                fontSize: "0.78rem",
                fontWeight: 600,
                whiteSpace: "nowrap",
              },
            }}
          >
            {STATUS_OPTIONS.map((option) => (
              <ToggleButton key={option.value} value={option.value}>
                {option.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>

        <TextField
          size="small"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search proposal ID, document title, file, or note..."
          slotProps={{
            htmlInput: { "aria-label": "Search review decisions" },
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
                    aria-label="Clear review decision search"
                    onClick={() => onSearchChange("")}
                  >
                    <ClearRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
          sx={{
            width: { xs: "100%", md: 320 },
            "& .MuiOutlinedInput-root": {
              borderRadius: 2,
              fontSize: "0.84rem",
              height: 36,
              bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
            },
          }}
        />
      </Box>

      {/* Error */}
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
          Could not load review decisions: {section.error}
        </Alert>
      )}

      {/* Loading */}
      {section.isLoading && section.data.length === 0 ? (
        <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
          <Stack spacing={1.25}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} variant="rounded" height={44} />
            ))}
          </Stack>
        </Paper>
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
          <FactCheckOutlinedIcon sx={{ fontSize: 42, color: "text.disabled", mb: 1 }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
            {searchQuery.trim()
              ? "No matching review decisions"
              : `No ${PROPOSAL_STATUS_LABELS[statusFilter].toLowerCase()} proposals found`}
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary", mb: searchQuery.trim() ? 2 : 0 }}>
            {searchQuery.trim()
              ? "Try clearing your search query or switching to another outcome status."
              : "Persisted human-in-the-loop archive review actions with this status will appear here."}
          </Typography>
          {searchQuery.trim() && (
            <Button size="small" variant="outlined" onClick={() => onSearchChange("")}>
              Clear Search
            </Button>
          )}
        </Paper>
      ) : (
        <>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Showing {section.data.length} of {totalCount}{" "}
            {PROPOSAL_STATUS_LABELS[statusFilter].toLowerCase()} proposal
            {totalCount === 1 ? "" : "s"}
          </Typography>

          {isMobile ? (
            <Stack spacing={1.5} role="list" aria-label="Archive review decisions">
              {section.data.map((proposal) => {
                const isSelected = selectedProposalId === proposal.id;
                return (
                  <Paper
                    key={proposal.id}
                    role="listitem"
                    variant="outlined"
                    sx={{
                      p: 2,
                      borderRadius: 2,
                      bgcolor: isSelected ? "action.selected" : "background.paper",
                      borderColor: isSelected ? "primary.main" : "divider",
                    }}
                  >
                    <Stack spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                          {proposal.current.title || proposal.file_name}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                          Proposal #{proposal.id} · {proposal.file_name}
                        </Typography>
                      </Box>

                      <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                        <ReviewStatusChip status={proposal.status} />
                      </Stack>

                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        {proposal.reviewed_by_id !== null
                          ? `Reviewer ID #${proposal.reviewed_by_id}`
                          : "Unreviewed"}{" "}
                        · {formatAuditDateTime(proposal.reviewed_at ?? proposal.created_at)}
                      </Typography>

                      {proposal.review_note && (
                        <Typography
                          variant="caption"
                          sx={{
                            color: "text.secondary",
                            bgcolor: "background.default",
                            p: 1,
                            borderRadius: 1,
                            border: "1px solid",
                            borderColor: "divider",
                          }}
                        >
                          Note: {proposal.review_note}
                        </Typography>
                      )}

                      <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end", pt: 0.5 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => onInspect(proposal)}
                          startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                        >
                          Inspect
                        </Button>
                        <Button
                          size="small"
                          variant="text"
                          component={Link}
                          href={`/archive-review?proposal=${proposal.id}`}
                          endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                        >
                          Review Queue
                        </Button>
                      </Stack>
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
              <Table size="small" aria-label="Archive review decisions ledger">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell scope="col">Proposal</TableCell>
                    <TableCell scope="col">Document &amp; File</TableCell>
                    <TableCell scope="col">Outcome</TableCell>
                    <TableCell scope="col">Reviewer</TableCell>
                    <TableCell scope="col">Timestamp</TableCell>
                    <TableCell scope="col" align="right">
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {section.data.map((proposal) => {
                    const isSelected = selectedProposalId === proposal.id;
                    return (
                      <TableRow
                        key={proposal.id}
                        hover
                        selected={isSelected}
                        tabIndex={0}
                        onClick={() => onInspect(proposal)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onInspect(proposal);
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
                        <TableCell>
                          <Typography variant="body2" sx={{ fontFamily: "monospace", fontWeight: 700, fontSize: "0.78rem" }}>
                            #{proposal.id}
                          </Typography>
                        </TableCell>

                        <TableCell sx={{ maxWidth: 320 }}>
                          <Typography variant="body2" noWrap sx={{ fontWeight: 700, fontSize: "0.83rem" }}>
                            {proposal.current.title || proposal.file_name}
                          </Typography>
                          <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                            {proposal.file_name}
                            {proposal.review_note ? ` · Note: ${proposal.review_note}` : ""}
                          </Typography>
                        </TableCell>

                        <TableCell>
                          <ReviewStatusChip status={proposal.status} />
                        </TableCell>

                        <TableCell>
                          <Typography variant="body2" sx={{ fontSize: "0.8rem" }}>
                            {proposal.reviewed_by_id !== null
                              ? `User #${proposal.reviewed_by_id}`
                              : "Awaiting review"}
                          </Typography>
                        </TableCell>

                        <TableCell>
                          <Typography variant="caption" sx={{ color: "text.secondary" }}>
                            {formatAuditDateTime(proposal.reviewed_at ?? proposal.created_at)}
                          </Typography>
                        </TableCell>

                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                            <Button
                              size="small"
                              variant="text"
                              onClick={(e) => {
                                e.stopPropagation();
                                onInspect(proposal);
                              }}
                              startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                              sx={{ fontSize: "0.75rem" }}
                            >
                              Inspect
                            </Button>
                            <Button
                              size="small"
                              variant="text"
                              component={Link}
                              href={`/archive-review?proposal=${proposal.id}`}
                              onClick={(e) => e.stopPropagation()}
                              endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                              sx={{ fontSize: "0.75rem" }}
                            >
                              Open
                            </Button>
                          </Stack>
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
