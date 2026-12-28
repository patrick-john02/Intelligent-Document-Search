"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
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

import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import FolderOpenOutlinedIcon from "@mui/icons-material/FolderOpenOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { ClearanceLevel } from "@/lib/adminDashboardApi";
import type { ApiDocument } from "@/lib/documentsApi";
import {
  CLEARANCE_LABELS,
  type AuditSectionState,
  formatAuditDateTime,
  getDocumentUploaderName,
} from "./useAdminAudit";
import { ClearanceBadge } from "./IngestionLedgerSection";

interface RetentionVaultSectionProps {
  section: AuditSectionState<ApiDocument[]>;
  totalCount: number;
  selectedDocumentId: number | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  clearanceFilter: ClearanceLevel | "All";
  onClearanceChange: (value: ClearanceLevel | "All") => void;
  isFilterActive: boolean;
  onResetFilters: () => void;
  onRetry: () => void;
  onInspect: (doc: ApiDocument) => void;
}

export default function RetentionVaultSection({
  section,
  totalCount,
  selectedDocumentId,
  searchQuery,
  onSearchChange,
  clearanceFilter,
  onClearanceChange,
  isFilterActive,
  onResetFilters,
  onRetry,
  onInspect,
}: RetentionVaultSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  return (
    <Stack spacing={2}>
      {/* Controls */}
      <Box
        role="toolbar"
        aria-label="Filter retention vault records"
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          gap: 1.25,
          alignItems: { xs: "stretch", md: "center" },
          justifyContent: "space-between",
        }}
      >
        <TextField
          size="small"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search vaulted title, order no., category, or uploader..."
          slotProps={{
            htmlInput: { "aria-label": "Search retention vault records" },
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
                    aria-label="Clear retention vault search"
                    onClick={() => onSearchChange("")}
                  >
                    <ClearRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
          sx={{
            flex: { md: "1 1 280px" },
            maxWidth: { md: 420 },
            "& .MuiOutlinedInput-root": {
              borderRadius: 2,
              fontSize: "0.84rem",
              height: 36,
              bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
            },
          }}
        />

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <Select
              value={clearanceFilter}
              onChange={(e) => onClearanceChange(e.target.value as ClearanceLevel | "All")}
              displayEmpty
              inputProps={{ "aria-label": "Filter retention vault by clearance" }}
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

          {isFilterActive && (
            <Button
              size="small"
              onClick={onResetFilters}
              startIcon={<CloseRoundedIcon sx={{ fontSize: 15 }} />}
              sx={{ fontSize: "0.76rem", color: "text.secondary", height: 36 }}
            >
              Clear Filters
            </Button>
          )}

          <Button
            size="small"
            variant="outlined"
            component={Link}
            href="/documents"
            startIcon={<FolderOpenOutlinedIcon sx={{ fontSize: 15 }} />}
            sx={{ height: 36, fontSize: "0.78rem" }}
          >
            Manage in Archive
          </Button>
        </Stack>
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
          Could not load Retention Vault records: {section.error}
        </Alert>
      )}

      {/* Loading */}
      {section.isLoading && section.data.length === 0 ? (
        <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
          <Stack spacing={1.25}>
            {Array.from({ length: 4 }).map((_, idx) => (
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
          {isFilterActive ? (
            <>
              <FilterAltOffRoundedIcon sx={{ fontSize: 42, color: "text.disabled", mb: 1 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                No matching Retention Vault records
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
                Try adjusting your search text or clearance tier filter.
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
              <DeleteSweepOutlinedIcon sx={{ fontSize: 42, color: "text.disabled", mb: 1 }} />
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                Retention Vault is empty
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                Soft-deleted documents awaiting retention review or restoration will appear here.
              </Typography>
            </>
          )}
        </Paper>
      ) : (
        <>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Showing {section.data.length} of {totalCount} soft-deleted record
            {totalCount === 1 ? "" : "s"} in the Retention Vault (read-only compliance view)
          </Typography>

          {isMobile ? (
            <Stack spacing={1.5} role="list" aria-label="Retention vault records">
              {section.data.map((doc) => {
                const isSelected = selectedDocumentId === doc.id;
                return (
                  <Paper
                    key={doc.id}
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
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                          {doc.title || "Untitled Document"}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                          {doc.department_order || "No order no."} · {doc.category?.name || "Uncategorized"}
                        </Typography>
                      </Box>

                      <Box>
                        <ClearanceBadge level={doc.clearance_level} />
                      </Box>

                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        Uploaded by {getDocumentUploaderName(doc)} · Updated{" "}
                        {formatAuditDateTime(doc.updated_at ?? doc.created_at)}
                      </Typography>

                      <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => onInspect(doc)}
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
              <Table size="small" aria-label="Retention vault compliance ledger">
                <TableHead>
                  <TableRow sx={{ bgcolor: "action.hover" }}>
                    <TableCell scope="col">Document &amp; Order No.</TableCell>
                    <TableCell scope="col">Clearance</TableCell>
                    <TableCell scope="col">Category</TableCell>
                    <TableCell scope="col">Uploaded By</TableCell>
                    <TableCell scope="col">Vaulted / Updated</TableCell>
                    <TableCell scope="col" align="right">
                      Actions
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {section.data.map((doc) => {
                    const isSelected = selectedDocumentId === doc.id;
                    return (
                      <TableRow
                        key={doc.id}
                        hover
                        selected={isSelected}
                        tabIndex={0}
                        onClick={() => onInspect(doc)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onInspect(doc);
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
                        <TableCell sx={{ maxWidth: 300 }}>
                          <Typography variant="body2" noWrap sx={{ fontWeight: 700, fontSize: "0.83rem" }}>
                            {doc.title || "Untitled Document"}
                          </Typography>
                          <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                            {doc.department_order || "No reference number"}
                          </Typography>
                        </TableCell>

                        <TableCell>
                          <ClearanceBadge level={doc.clearance_level} />
                        </TableCell>

                        <TableCell>
                          <Typography variant="body2" sx={{ fontSize: "0.8rem" }}>
                            {doc.category?.name || "Uncategorized"}
                          </Typography>
                        </TableCell>

                        <TableCell>
                          <Typography variant="body2" noWrap sx={{ fontSize: "0.8rem" }}>
                            {getDocumentUploaderName(doc)}
                          </Typography>
                          {doc.created_by?.office && (
                            <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                              {doc.created_by.office}
                            </Typography>
                          )}
                        </TableCell>

                        <TableCell>
                          <Typography variant="caption" sx={{ color: "text.secondary" }}>
                            {formatAuditDateTime(doc.updated_at ?? doc.created_at)}
                          </Typography>
                        </TableCell>

                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="text"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect(doc);
                            }}
                            startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                            sx={{ fontSize: "0.75rem" }}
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
