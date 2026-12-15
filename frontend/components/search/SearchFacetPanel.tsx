"use client";

import React from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Divider from "@mui/material/Divider";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import FormControl from "@mui/material/FormControl";
import Select, { SelectChangeEvent } from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import Chip from "@mui/material/Chip";
import { alpha } from "@mui/material/styles";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import dayjs, { Dayjs } from "dayjs";

import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import PublicRoundedIcon from "@mui/icons-material/PublicRounded";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import GppMaybeRoundedIcon from "@mui/icons-material/GppMaybeRounded";
import LockPersonRoundedIcon from "@mui/icons-material/LockPersonRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import AutorenewRoundedIcon from "@mui/icons-material/AutorenewRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";

import { DocumentClearanceFilterOption } from "@/components/documents/types";
import {
  SearchFileTypeFilter,
  SearchQueryState,
  SearchStatusFilter,
} from "./types";

export interface SearchFacetPanelProps {
  state: SearchQueryState;
  availableCategories: string[];
  availableCabinets: string[];
  clearanceCounts: Record<DocumentClearanceFilterOption, number>;
  activeFacetCount: number;
  onUpdate: (patch: Partial<SearchQueryState>) => void;
  onResetFilters: () => void;
  onCloseMobile?: () => void;
}

type SemanticColorKey = "primary" | "success" | "info" | "warning" | "error";

const CLEARANCE_ITEMS: {
  value: DocumentClearanceFilterOption;
  label: string;
  colorKey?: SemanticColorKey;
  icon: React.ReactNode;
}[] = [
  { value: "All", label: "All Clearances", icon: <SecurityRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "Public", label: "Public", colorKey: "success", icon: <PublicRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "Internal", label: "Internal", colorKey: "info", icon: <ShieldRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "Restricted", label: "Restricted", colorKey: "warning", icon: <GppMaybeRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "Confidential", label: "Confidential", colorKey: "error", icon: <LockPersonRoundedIcon sx={{ fontSize: 16 }} /> },
];

const FILE_FORMAT_ITEMS: {
  value: SearchFileTypeFilter;
  label: string;
  colorKey?: SemanticColorKey;
  icon: React.ReactNode;
}[] = [
  { value: "All", label: "All Formats", icon: <InsertDriveFileOutlinedIcon sx={{ fontSize: 16 }} /> },
  { value: "pdf", label: "PDF", colorKey: "error", icon: <PictureAsPdfRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "docx", label: "Word", colorKey: "info", icon: <ArticleRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "xlsx", label: "Excel / CSV", colorKey: "success", icon: <TableChartRoundedIcon sx={{ fontSize: 16 }} /> },
  { value: "other", label: "Images & Other", icon: <InsertDriveFileOutlinedIcon sx={{ fontSize: 16 }} /> },
];

const STATUS_ITEMS: {
  value: SearchStatusFilter;
  label: string;
  colorKey?: SemanticColorKey;
  icon?: React.ReactNode;
}[] = [
  { value: "All", label: "All Records" },
  {
    value: "Indexed",
    label: "Indexed & Ready",
    colorKey: "success",
    icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />,
  },
  {
    value: "Processing",
    label: "Processing",
    colorKey: "info",
    icon: <AutorenewRoundedIcon sx={{ fontSize: 15 }} />,
  },
  {
    value: "Failed",
    label: "Ingestion Failed",
    colorKey: "error",
    icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 15 }} />,
  },
];

function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      variant="caption"
      component="h3"
      sx={{
        fontWeight: 700,
        color: "text.secondary",
        textTransform: "uppercase",
        letterSpacing: "0.05em",
        fontSize: "0.72rem",
        mb: 1,
        display: "block",
      }}
    >
      {children}
    </Typography>
  );
}

export default function SearchFacetPanel({
  state,
  availableCategories,
  availableCabinets,
  clearanceCounts,
  activeFacetCount,
  onUpdate,
  onResetFilters,
  onCloseMobile,
}: SearchFacetPanelProps) {
  const fromDayjs: Dayjs | null = state.fromDate ? dayjs(state.fromDate) : null;
  const toDayjs: Dayjs | null = state.toDate ? dayjs(state.toDate) : null;

  const handleDateChange = (field: "fromDate" | "toDate", val: Dayjs | null) => {
    const formatted = val && val.isValid() ? val.format("YYYY-MM-DD") : "";
    onUpdate({ [field]: formatted });
  };

  return (
    <Box component="nav" aria-label="Search filters" sx={{ width: "100%" }}>
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 1.5,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography variant="subtitle2" component="h2" sx={{ fontWeight: 700, fontSize: "0.88rem" }}>
            Refine Results
          </Typography>
          {activeFacetCount > 0 && (
            <Chip
              label={activeFacetCount}
              size="small"
              color="primary"
              sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
            />
          )}
        </Stack>

        {activeFacetCount > 0 && (
          <Button
            size="small"
            variant="text"
            onClick={onResetFilters}
            startIcon={<RestartAltRoundedIcon sx={{ fontSize: 15 }} />}
            sx={{
              textTransform: "none",
              fontSize: "0.76rem",
              fontWeight: 600,
              color: "text.secondary",
              minHeight: 30,
              px: 1,
            }}
          >
            Reset
          </Button>
        )}
      </Box>

      <Divider sx={{ mb: 2 }} />

      <Stack spacing={2.5}>
        {/* 1. Category */}
        <Box>
          <SectionHeading>Category</SectionHeading>
          <FormControl fullWidth size="small">
            <Select
              value={state.category}
              onChange={(e: SelectChangeEvent) => onUpdate({ category: e.target.value })}
              inputProps={{ "aria-label": "Filter by document category" }}
              sx={{ borderRadius: 1.5, fontSize: "0.82rem", height: 38, bgcolor: "background.paper" }}
            >
              <MenuItem value="All" sx={{ fontSize: "0.82rem" }}>
                All Categories
              </MenuItem>
              {availableCategories.map((cat) => (
                <MenuItem key={cat} value={cat} sx={{ fontSize: "0.82rem" }}>
                  {cat}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        {/* 2. Clearance Level */}
        <Box>
          <SectionHeading>Clearance Tier</SectionHeading>
          <Stack spacing={0.5} role="radiogroup" aria-label="Filter by security clearance">
            {CLEARANCE_ITEMS.map((item) => {
              const isSelected = state.clearance === item.value;
              const count = clearanceCounts[item.value];
              return (
                <ButtonBase
                  key={item.value}
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onUpdate({ clearance: item.value })}
                  sx={(theme) => {
                    const accent = item.colorKey
                      ? theme.palette[item.colorKey].main
                      : theme.palette.primary.main;
                    return {
                      width: "100%",
                      justifyContent: "space-between",
                      alignItems: "center",
                      px: 1.25,
                      py: 0.75,
                      minHeight: 36,
                      borderRadius: 1.25,
                      border: "1px solid",
                      borderColor: isSelected ? accent : "transparent",
                      bgcolor: isSelected ? alpha(accent, 0.1) : "transparent",
                      color: isSelected ? "text.primary" : "text.secondary",
                      transition: "background-color 0.15s ease, border-color 0.15s ease",
                      "&:hover": {
                        bgcolor: isSelected ? alpha(accent, 0.14) : theme.palette.action.hover,
                      },
                    };
                  }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        display: "flex",
                        color: item.colorKey ? `${item.colorKey}.main` : "text.secondary",
                      }}
                    >
                      {item.icon}
                    </Box>
                    <Typography
                      variant="body2"
                      sx={{ fontSize: "0.82rem", fontWeight: isSelected ? 700 : 500 }}
                    >
                      {item.label}
                    </Typography>
                  </Stack>
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 700,
                      fontSize: "0.72rem",
                      color: isSelected ? "text.primary" : "text.secondary",
                    }}
                  >
                    {count}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Stack>
        </Box>

        {/* 3. File Format */}
        <Box>
          <SectionHeading>File Format</SectionHeading>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            {FILE_FORMAT_ITEMS.map((item) => {
              const isSelected = state.fileType === item.value;
              return (
                <Chip
                  key={item.value}
                  label={item.label}
                  icon={
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        display: "inline-flex",
                        color: item.colorKey ? `${item.colorKey}.main` : "text.secondary",
                      }}
                    >
                      {item.icon}
                    </Box>
                  }
                  size="small"
                  variant={isSelected ? "filled" : "outlined"}
                  color={isSelected ? "primary" : "default"}
                  onClick={() => onUpdate({ fileType: item.value })}
                  aria-pressed={isSelected}
                  sx={{
                    borderRadius: 1.25,
                    minHeight: 32,
                    fontSize: "0.76rem",
                    fontWeight: isSelected ? 700 : 500,
                  }}
                />
              );
            })}
          </Box>
        </Box>

        {/* 4. Physical Archive Cabinet */}
        {availableCabinets.length > 0 && (
          <Box>
            <SectionHeading>Physical Cabinet</SectionHeading>
            <FormControl fullWidth size="small">
              <Select
                value={state.cabinet}
                onChange={(e: SelectChangeEvent) => onUpdate({ cabinet: e.target.value })}
                inputProps={{ "aria-label": "Filter by physical archive cabinet" }}
                sx={{ borderRadius: 1.5, fontSize: "0.82rem", height: 38, bgcolor: "background.paper" }}
              >
                <MenuItem value="All" sx={{ fontSize: "0.82rem" }}>
                  All Locations
                </MenuItem>
                {availableCabinets.map((cab) => (
                  <MenuItem key={cab} value={cab} sx={{ fontSize: "0.82rem" }}>
                    {cab}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        )}

        {/* 5. Series Date Range */}
        <Box>
          <SectionHeading>Series Date</SectionHeading>
          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <Stack spacing={1.25}>
              <DatePicker
                label="From"
                value={fromDayjs}
                onChange={(val) => handleDateChange("fromDate", val)}
                format="YYYY-MM-DD"
                slotProps={{
                  textField: {
                    size: "small",
                    fullWidth: true,
                    sx: {
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 1.5,
                        fontSize: "0.82rem",
                        bgcolor: "background.paper",
                      },
                    },
                  },
                  field: { clearable: true },
                }}
              />
              <DatePicker
                label="To"
                value={toDayjs}
                minDate={fromDayjs || undefined}
                onChange={(val) => handleDateChange("toDate", val)}
                format="YYYY-MM-DD"
                slotProps={{
                  textField: {
                    size: "small",
                    fullWidth: true,
                    sx: {
                      "& .MuiOutlinedInput-root": {
                        borderRadius: 1.5,
                        fontSize: "0.82rem",
                        bgcolor: "background.paper",
                      },
                    },
                  },
                  field: { clearable: true },
                }}
              />
            </Stack>
          </LocalizationProvider>
        </Box>

        {/* 6. Backend Processing Status */}
        <Box>
          <SectionHeading>Index Status</SectionHeading>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            {STATUS_ITEMS.map((item) => {
              const isSelected = state.status === item.value;
              return (
                <Chip
                  key={item.value}
                  label={item.label}
                  icon={item.icon ? <Box component="span" sx={{ display: "inline-flex" }}>{item.icon}</Box> : undefined}
                  size="small"
                  variant={isSelected ? "filled" : "outlined"}
                  color={isSelected ? item.colorKey || "primary" : "default"}
                  onClick={() => onUpdate({ status: item.value })}
                  aria-pressed={isSelected}
                  sx={{
                    borderRadius: 1.25,
                    minHeight: 32,
                    fontSize: "0.76rem",
                    fontWeight: isSelected ? 700 : 500,
                  }}
                />
              );
            })}
          </Box>
        </Box>

        {onCloseMobile && (
          <Button
            variant="contained"
            fullWidth
            onClick={onCloseMobile}
            sx={{
              mt: 1,
              minHeight: 42,
              borderRadius: 1.5,
              textTransform: "none",
              fontWeight: 700,
              boxShadow: "none",
            }}
          >
            Apply Filters
          </Button>
        )}
      </Stack>
    </Box>
  );
}
