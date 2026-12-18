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

import {
  CLEARANCE_OPTIONS,
  ClearanceLevelValue,
  DocumentCategory,
} from "@/lib/documentsApi";
import type { ApiFacetOption } from "@/lib/searchApi";
import {
  SearchFileTypeFilter,
  SearchQueryState,
  SearchStatusValue,
} from "./types";

export interface SearchFacetPanelProps {
  state: SearchQueryState;
  facets: Record<string, ApiFacetOption[]>;
  total: number;
  categories: DocumentCategory[];
  activeFacetCount: number;
  isDateRangeInvalid: boolean;
  onUpdate: (patch: Partial<SearchQueryState>) => void;
  onResetFilters: () => void;
  onCloseMobile?: () => void;
}

type SemanticColorKey = "primary" | "success" | "info" | "warning" | "error";

const CLEARANCE_VISUAL_META: Record<
  ClearanceLevelValue,
  { colorKey: SemanticColorKey; icon: React.ReactNode }
> = {
  public: { colorKey: "success", icon: <PublicRoundedIcon sx={{ fontSize: 16 }} /> },
  internal: { colorKey: "info", icon: <ShieldRoundedIcon sx={{ fontSize: 16 }} /> },
  confidential: { colorKey: "error", icon: <LockPersonRoundedIcon sx={{ fontSize: 16 }} /> },
  secret: { colorKey: "warning", icon: <GppMaybeRoundedIcon sx={{ fontSize: 16 }} /> },
  top_secret: { colorKey: "error", icon: <LockPersonRoundedIcon sx={{ fontSize: 16 }} /> },
};

const FILE_FORMAT_META: Record<
  Exclude<SearchFileTypeFilter, "All">,
  { label: string; colorKey?: SemanticColorKey; icon: React.ReactNode }
> = {
  pdf: { label: "PDF", colorKey: "error", icon: <PictureAsPdfRoundedIcon sx={{ fontSize: 16 }} /> },
  docx: { label: "Word", colorKey: "info", icon: <ArticleRoundedIcon sx={{ fontSize: 16 }} /> },
  xlsx: {
    label: "Excel / CSV",
    colorKey: "success",
    icon: <TableChartRoundedIcon sx={{ fontSize: 16 }} />,
  },
  other: {
    label: "Images & Other",
    icon: <InsertDriveFileOutlinedIcon sx={{ fontSize: 16 }} />,
  },
};

const FILE_FORMAT_ORDER: readonly Exclude<SearchFileTypeFilter, "All">[] = [
  "pdf",
  "docx",
  "xlsx",
  "other",
];

const STATUS_META: Record<
  SearchStatusValue,
  { label: string; colorKey: SemanticColorKey; icon: React.ReactNode }
> = {
  indexed: {
    label: "Indexed & Ready",
    colorKey: "success",
    icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />,
  },
  processing: {
    label: "Processing",
    colorKey: "info",
    icon: <AutorenewRoundedIcon sx={{ fontSize: 15 }} />,
  },
  failed: {
    label: "Ingestion Failed",
    colorKey: "error",
    icon: <ErrorOutlineRoundedIcon sx={{ fontSize: 15 }} />,
  },
};

const STATUS_ORDER: readonly SearchStatusValue[] = ["indexed", "processing", "failed"];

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
  facets,
  total,
  categories,
  activeFacetCount,
  isDateRangeInvalid,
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

  // 1. Category options from facets.category_id (always keep currently selected category visible)
  const categoryOptions: ApiFacetOption[] = [...(facets.category_id ?? [])];
  if (
    state.categoryId !== null &&
    !categoryOptions.some((opt) => opt.value === String(state.categoryId))
  ) {
    const fallbackLabel =
      categories.find((cat) => cat.id === state.categoryId)?.name ??
      `Category #${state.categoryId}`;
    categoryOptions.push({
      value: String(state.categoryId),
      label: fallbackLabel,
      count: 0,
    });
  }

  // 2. Clearance options from facets.clearance (only levels user can see; always keep selected)
  const clearanceCountMap = new Map<string, number>();
  for (const opt of facets.clearance ?? []) {
    clearanceCountMap.set(opt.value.toLowerCase(), opt.count);
  }
  const visibleClearanceOptions = CLEARANCE_OPTIONS.filter(
    (opt) => clearanceCountMap.has(opt.value) || state.clearance === opt.value
  ).map((opt) => ({
    value: opt.value,
    label: opt.label,
    count: clearanceCountMap.get(opt.value) ?? 0,
    ...CLEARANCE_VISUAL_META[opt.value],
  }));

  // 3. File format options from facets.file_type (always keep selected)
  const fileTypeCountMap = new Map<string, number>();
  for (const opt of facets.file_type ?? []) {
    fileTypeCountMap.set(opt.value.toLowerCase(), opt.count);
  }
  const visibleFileFormats = FILE_FORMAT_ORDER.filter(
    (ft) => fileTypeCountMap.has(ft) || state.fileType === ft
  ).map((ft) => ({
    value: ft,
    count: fileTypeCountMap.get(ft) ?? 0,
    ...FILE_FORMAT_META[ft],
  }));

  // 4. Cabinet options from facets.cabinet (always keep selected)
  const cabinetOptions: ApiFacetOption[] = (facets.cabinet ?? []).filter(
    (opt) => Boolean(opt.value?.trim())
  );
  if (
    state.cabinet !== "All" &&
    !cabinetOptions.some((opt) => opt.value === state.cabinet)
  ) {
    cabinetOptions.push({ value: state.cabinet, label: state.cabinet, count: 0 });
  }

  // 5. Status options from facets.status (always keep selected)
  const statusCountMap = new Map<string, number>();
  for (const opt of facets.status ?? []) {
    statusCountMap.set(opt.value.toLowerCase(), opt.count);
  }
  const visibleStatuses = STATUS_ORDER.filter(
    (st) => statusCountMap.has(st) || state.status === st
  ).map((st) => ({
    value: st,
    count: statusCountMap.get(st) ?? 0,
    ...STATUS_META[st],
  }));

  const selectedCategoryValue = state.categoryId !== null ? String(state.categoryId) : "All";
  const dateErrorText = isDateRangeInvalid ? "Start date must be on or before end date" : undefined;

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
              value={selectedCategoryValue}
              onChange={(e: SelectChangeEvent) => {
                const raw = e.target.value;
                if (raw === "All") {
                  onUpdate({ categoryId: null, legacyCategoryName: null });
                } else {
                  const parsed = Number(raw);
                  onUpdate({
                    categoryId: Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null,
                    legacyCategoryName: null,
                  });
                }
              }}
              inputProps={{ "aria-label": "Filter by document category" }}
              sx={{ borderRadius: 1.5, fontSize: "0.82rem", height: 38, bgcolor: "background.paper" }}
            >
              <MenuItem value="All" sx={{ fontSize: "0.82rem" }}>
                All Categories
              </MenuItem>
              {categoryOptions.map((cat) => (
                <MenuItem key={cat.value} value={cat.value} sx={{ fontSize: "0.82rem" }}>
                  <Box
                    sx={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 1,
                    }}
                  >
                    <Typography
                      variant="body2"
                      component="span"
                      noWrap
                      sx={{ fontSize: "0.82rem", minWidth: 0 }}
                    >
                      {cat.label}
                    </Typography>
                    <Typography
                      variant="caption"
                      component="span"
                      sx={{ color: "text.secondary", fontWeight: 600, flexShrink: 0 }}
                    >
                      {cat.count}
                    </Typography>
                  </Box>
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>

        {/* 2. Clearance Tier */}
        <Box>
          <SectionHeading>Clearance Tier</SectionHeading>
          <Stack spacing={0.5} role="radiogroup" aria-label="Filter by security clearance">
            <ButtonBase
              role="radio"
              aria-checked={state.clearance === "All"}
              onClick={() => onUpdate({ clearance: "All" })}
              sx={(theme) => {
                const isSelected = state.clearance === "All";
                const accent = theme.palette.primary.main;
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
                <Box component="span" aria-hidden="true" sx={{ display: "flex", color: "text.secondary" }}>
                  <SecurityRoundedIcon sx={{ fontSize: 16 }} />
                </Box>
                <Typography
                  variant="body2"
                  sx={{ fontSize: "0.82rem", fontWeight: state.clearance === "All" ? 700 : 500 }}
                >
                  All Clearances
                </Typography>
              </Stack>
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  fontSize: "0.72rem",
                  color: state.clearance === "All" ? "text.primary" : "text.secondary",
                }}
              >
                {total}
              </Typography>
            </ButtonBase>

            {visibleClearanceOptions.map((item) => {
              const isSelected = state.clearance === item.value;
              return (
                <ButtonBase
                  key={item.value}
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onUpdate({ clearance: item.value })}
                  sx={(theme) => {
                    const accent = theme.palette[item.colorKey].main;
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
                        color: `${item.colorKey}.main`,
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
                    {item.count}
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
            <Chip
              label="All Formats"
              icon={
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{ display: "inline-flex", color: "text.secondary" }}
                >
                  <InsertDriveFileOutlinedIcon sx={{ fontSize: 16 }} />
                </Box>
              }
              size="small"
              variant={state.fileType === "All" ? "filled" : "outlined"}
              color={state.fileType === "All" ? "primary" : "default"}
              onClick={() => onUpdate({ fileType: "All" })}
              aria-pressed={state.fileType === "All"}
              sx={{
                borderRadius: 1.25,
                minHeight: 32,
                fontSize: "0.76rem",
                fontWeight: state.fileType === "All" ? 700 : 500,
              }}
            />
            {visibleFileFormats.map((item) => {
              const isSelected = state.fileType === item.value;
              return (
                <Chip
                  key={item.value}
                  label={`${item.label} (${item.count})`}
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
        {cabinetOptions.length > 0 && (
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
                {cabinetOptions.map((cab) => (
                  <MenuItem key={cab.value} value={cab.value} sx={{ fontSize: "0.82rem" }}>
                    <Box
                      sx={{
                        width: "100%",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 1,
                      }}
                    >
                      <Typography
                        variant="body2"
                        component="span"
                        noWrap
                        sx={{ fontSize: "0.82rem", minWidth: 0 }}
                      >
                        {cab.label}
                      </Typography>
                      <Typography
                        variant="caption"
                        component="span"
                        sx={{ color: "text.secondary", fontWeight: 600, flexShrink: 0 }}
                      >
                        {cab.count}
                      </Typography>
                    </Box>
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
                maxDate={toDayjs && toDayjs.isValid() ? toDayjs : undefined}
                onChange={(val) => handleDateChange("fromDate", val)}
                format="YYYY-MM-DD"
                slotProps={{
                  textField: {
                    size: "small",
                    fullWidth: true,
                    error: isDateRangeInvalid,
                    helperText: dateErrorText,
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
                minDate={fromDayjs && fromDayjs.isValid() ? fromDayjs : undefined}
                onChange={(val) => handleDateChange("toDate", val)}
                format="YYYY-MM-DD"
                slotProps={{
                  textField: {
                    size: "small",
                    fullWidth: true,
                    error: isDateRangeInvalid,
                    helperText: dateErrorText,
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
              {isDateRangeInvalid && (
                <Button
                  size="small"
                  variant="outlined"
                  color="error"
                  onClick={() => onUpdate({ fromDate: "", toDate: "" })}
                  sx={{
                    alignSelf: "flex-start",
                    textTransform: "none",
                    fontSize: "0.76rem",
                    fontWeight: 600,
                    borderRadius: 1.25,
                    minHeight: 32,
                  }}
                >
                  Clear dates
                </Button>
              )}
            </Stack>
          </LocalizationProvider>
        </Box>

        {/* 6. Backend Processing Status */}
        <Box>
          <SectionHeading>Index Status</SectionHeading>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            <Chip
              label="All Records"
              size="small"
              variant={state.status === "All" ? "filled" : "outlined"}
              color={state.status === "All" ? "primary" : "default"}
              onClick={() => onUpdate({ status: "All" })}
              aria-pressed={state.status === "All"}
              sx={{
                borderRadius: 1.25,
                minHeight: 32,
                fontSize: "0.76rem",
                fontWeight: state.status === "All" ? 700 : 500,
              }}
            />
            {visibleStatuses.map((item) => {
              const isSelected = state.status === item.value;
              return (
                <Chip
                  key={item.value}
                  label={`${item.label} (${item.count})`}
                  icon={
                    <Box component="span" aria-hidden="true" sx={{ display: "inline-flex" }}>
                      {item.icon}
                    </Box>
                  }
                  size="small"
                  variant={isSelected ? "filled" : "outlined"}
                  color={isSelected ? item.colorKey : "default"}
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
