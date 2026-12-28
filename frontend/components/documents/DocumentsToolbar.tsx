"use client";

import React, { useState } from "react";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Badge from "@mui/material/Badge";
import Collapse from "@mui/material/Collapse";
import FormControl from "@mui/material/FormControl";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { Dayjs } from "dayjs";

// Icons
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import SortRoundedIcon from "@mui/icons-material/SortRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import FilterListRoundedIcon from "@mui/icons-material/FilterListRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";

import DocumentDateRangeFilter from "./DocumentDateRangeFilter";
import { CLEARANCE_CONFIGS, resolveClearanceColor } from "./DocumentClearanceFilter";
import { DocumentSortOption, DocumentClearanceFilterOption } from "./types";

interface DocumentsToolbarProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedFileType: string;
  onFileTypeChange: (type: string) => void;
  selectedClearance?: DocumentClearanceFilterOption;
  onClearanceChange?: (clearance: DocumentClearanceFilterOption) => void;
  clearanceCounts?: Record<DocumentClearanceFilterOption, number>;
  fromDate: Dayjs | null;
  toDate: Dayjs | null;
  onFromDateChange: (date: Dayjs | null) => void;
  onToDateChange: (date: Dayjs | null) => void;
  sortBy: DocumentSortOption;
  onSortChange: (sort: DocumentSortOption) => void;
  isFilterActive: boolean;
  activeFilterCount?: number;
  onResetFilters: () => void;
}

const FORMAT_OPTIONS = [
  {
    value: "All",
    shortLabel: "All Formats",
    label: "All Formats",
    icon: <FilterListRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />,
  },
  {
    value: "pdf",
    shortLabel: "PDF (.pdf)",
    label: "PDF Document (.pdf)",
    icon: <PictureAsPdfRoundedIcon sx={{ fontSize: 16, color: "error.main" }} />,
  },
  {
    value: "xlsx",
    shortLabel: "Spreadsheet",
    label: "Spreadsheet (.xlsx, .csv)",
    icon: <TableChartRoundedIcon sx={{ fontSize: 16, color: "success.main" }} />,
  },
  {
    value: "docx",
    shortLabel: "Word (.docx)",
    label: "Word Document (.doc, .docx)",
    icon: <ArticleRoundedIcon sx={{ fontSize: 16, color: "info.main" }} />,
  },
  {
    value: "image",
    shortLabel: "Images",
    label: "Scanned Images (.png, .jpg, .tiff)",
    icon: <ImageOutlinedIcon sx={{ fontSize: 16, color: "secondary.main" }} />,
  },
  {
    value: "other",
    shortLabel: "Other Files",
    label: "Other Files (.txt, .ppt)",
    icon: <InsertDriveFileOutlinedIcon sx={{ fontSize: 16, color: "text.secondary" }} />,
  },
];

export default function DocumentsToolbar({
  searchQuery,
  onSearchChange,
  selectedFileType,
  onFileTypeChange,
  selectedClearance = "All",
  onClearanceChange,
  clearanceCounts,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  sortBy,
  onSortChange,
  isFilterActive,
  activeFilterCount = 0,
  onResetFilters,
}: DocumentsToolbarProps) {
  const theme = useTheme();
  const isCompact = useMediaQuery(theme.breakpoints.down("md"));
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const filterControls = (
    <Box
      sx={{
        display: "flex",
        flexWrap: "wrap",
        gap: 1,
        alignItems: "center",
        width: { xs: "100%", md: "auto" },
        flex: { md: "1 1 auto" },
        justifyContent: { md: "space-between" },
      }}
    >
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center", width: { xs: "100%", md: "auto" } }}>
        {/* Format Dropdown Selector */}
        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 150 }, flex: { xs: "1 1 140px", sm: "0 0 auto" } }}>
          <Select
            value={selectedFileType}
            onChange={(e) => onFileTypeChange(e.target.value)}
            displayEmpty
            inputProps={{ "aria-label": "Filter by file format" }}
            renderValue={(val) => {
              const opt = FORMAT_OPTIONS.find((o) => o.value === val) ?? FORMAT_OPTIONS[0];
              return (
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.85 }}>
                  {opt.icon}
                  <Typography variant="body2" noWrap sx={{ fontSize: "0.82rem", fontWeight: 600 }}>
                    {opt.shortLabel}
                  </Typography>
                </Box>
              );
            }}
            sx={{
              borderRadius: 1.5,
              fontSize: "0.82rem",
              height: 36,
              bgcolor: "background.paper",
              "& .MuiSelect-select": { py: 0.5, fontWeight: 600 },
            }}
          >
            {FORMAT_OPTIONS.map((opt) => (
              <MenuItem key={opt.value} value={opt.value} sx={{ fontSize: "0.82rem" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  {opt.icon}
                  <span>{opt.label}</span>
                </Box>
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {/* Security Clearance Dropdown Selector */}
        {onClearanceChange && (
          <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 165 }, flex: { xs: "1 1 140px", sm: "0 0 auto" } }}>
            <Select
              value={selectedClearance}
              onChange={(e) => onClearanceChange(e.target.value as DocumentClearanceFilterOption)}
              displayEmpty
              inputProps={{ "aria-label": "Filter by security clearance" }}
              renderValue={(val) => {
                const cfg = CLEARANCE_CONFIGS.find((c) => c.value === val) || CLEARANCE_CONFIGS[0];
                const toneColor = resolveClearanceColor(theme, cfg.paletteKey);
                const count = clearanceCounts ? clearanceCounts[cfg.value] : undefined;
                return (
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.85, overflow: "hidden" }}>
                    <Box component="span" sx={{ display: "flex", alignItems: "center", color: toneColor }}>
                      {cfg.icon}
                    </Box>
                    <Typography variant="body2" noWrap sx={{ fontSize: "0.82rem", fontWeight: 600, color: "text.primary" }}>
                      {val === "All" ? "All Clearances" : val}
                    </Typography>
                    {count !== undefined && (
                      <Box
                        component="span"
                        sx={{
                          fontSize: "0.68rem",
                          fontWeight: 700,
                          px: 0.6,
                          py: 0.05,
                          borderRadius: 1,
                          bgcolor: val === "All" ? "action.hover" : alpha(toneColor, 0.14),
                          color: val === "All" ? "text.secondary" : toneColor,
                          ml: "auto",
                        }}
                      >
                        {count}
                      </Box>
                    )}
                  </Box>
                );
              }}
              sx={{
                borderRadius: 1.5,
                fontSize: "0.82rem",
                height: 36,
                bgcolor: "background.paper",
                "& .MuiSelect-select": { py: 0.5, fontWeight: 600 },
              }}
            >
              {CLEARANCE_CONFIGS.map((cfg) => {
                const count = clearanceCounts ? clearanceCounts[cfg.value] : undefined;
                const toneColor = resolveClearanceColor(theme, cfg.paletteKey);
                return (
                  <MenuItem key={cfg.value} value={cfg.value} sx={{ fontSize: "0.82rem", py: 0.75 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "100%" }}>
                      <Box component="span" sx={{ display: "flex", alignItems: "center", color: toneColor }}>
                        {cfg.icon}
                      </Box>
                      <Box sx={{ flexGrow: 1 }}>
                        <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600 }}>
                          {cfg.label}
                        </Typography>
                      </Box>
                      {count !== undefined && (
                        <Box
                          component="span"
                          sx={{
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            px: 0.6,
                            py: 0.1,
                            borderRadius: 1,
                            bgcolor: alpha(toneColor, 0.12),
                            color: toneColor,
                          }}
                        >
                          {count}
                        </Box>
                      )}
                    </Box>
                  </MenuItem>
                );
              })}
            </Select>
          </FormControl>
        )}
      </Box>

      {/* Date Range & Sort Selector */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", width: { xs: "100%", lg: "auto" } }}>
        <DocumentDateRangeFilter
          fromDate={fromDate}
          toDate={toDate}
          onFromDateChange={onFromDateChange}
          onToDateChange={onToDateChange}
          onClear={() => {
            onFromDateChange(null);
            onToDateChange(null);
          }}
        />

        <FormControl size="small" sx={{ minWidth: { xs: 0, sm: 165 }, flex: { xs: "1 1 160px", sm: "0 0 auto" } }}>
          <Select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as DocumentSortOption)}
            displayEmpty
            inputProps={{ "aria-label": "Sort documents" }}
            startAdornment={
              <InputAdornment position="start">
                <SortRoundedIcon sx={{ fontSize: 17, color: "text.secondary" }} />
              </InputAdornment>
            }
            sx={{
              borderRadius: 1.5,
              fontSize: "0.82rem",
              height: 36,
              bgcolor: "background.paper",
              "& .MuiSelect-select": { py: 0.5, fontWeight: 600 },
            }}
          >
            <MenuItem value="date-desc" sx={{ fontSize: "0.82rem" }}>
              Date (Newest First)
            </MenuItem>
            <MenuItem value="date-asc" sx={{ fontSize: "0.82rem" }}>
              Date (Oldest First)
            </MenuItem>
            <MenuItem value="title-asc" sx={{ fontSize: "0.82rem" }}>
              Title (A–Z)
            </MenuItem>
            <MenuItem value="title-desc" sx={{ fontSize: "0.82rem" }}>
              Title (Z–A)
            </MenuItem>
            <MenuItem value="order-asc" sx={{ fontSize: "0.82rem" }}>
              Order No. (A–Z)
            </MenuItem>
            <MenuItem value="size-desc" sx={{ fontSize: "0.82rem" }}>
              File Size (Largest)
            </MenuItem>
            <MenuItem value="type" sx={{ fontSize: "0.82rem" }}>
              File Format
            </MenuItem>
          </Select>
        </FormControl>

        {isFilterActive && (
          <Button
            size="small"
            onClick={onResetFilters}
            startIcon={<CloseRoundedIcon sx={{ fontSize: 15 }} />}
            sx={{
              fontSize: "0.76rem",
              textTransform: "none",
              fontWeight: 600,
              color: "text.secondary",
              height: 36,
              px: 1,
            }}
          >
            Clear Filters
          </Button>
        )}
      </Box>
    </Box>
  );

  return (
    <Box
      role="toolbar"
      aria-label="Search, filter and sort documents"
      sx={{
        py: 1,
        mb: 1.5,
        borderBottom: "1px solid",
        borderColor: "divider",
        flexShrink: 0,
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        flexWrap: { md: "wrap" },
        gap: 1,
        alignItems: { xs: "stretch", md: "center" },
      }}
    >
      {/* Search Row (+ Mobile Filter Toggle) */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: { xs: "100%", md: "auto" } }}>
        <TextField
          size="small"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search title, order no., shelf, or file..."
          slotProps={{
            htmlInput: { "aria-label": "Search documents" },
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
                    aria-label="Clear search query"
                    onClick={() => onSearchChange("")}
                  >
                    <ClearRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
          sx={{
            flex: { xs: 1, md: "0 0 auto" },
            width: { md: "280px", lg: "320px" },
            minWidth: 0,
            "& .MuiOutlinedInput-root": {
              borderRadius: 2,
              fontSize: "0.84rem",
              height: 36,
              bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
            },
          }}
        />

        {isCompact && (
          <Badge badgeContent={activeFilterCount} color="primary" overlap="rectangular">
            <Button
              size="small"
              variant={mobileFiltersOpen || activeFilterCount > 0 ? "contained" : "outlined"}
              color={mobileFiltersOpen || activeFilterCount > 0 ? "primary" : "inherit"}
              aria-expanded={mobileFiltersOpen}
              aria-label="Toggle document filters"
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

      {isCompact ? (
        <Collapse in={mobileFiltersOpen} timeout="auto" unmountOnExit>
          <Box sx={{ pt: 0.5 }}>{filterControls}</Box>
        </Collapse>
      ) : (
        filterControls
      )}
    </Box>
  );
}
