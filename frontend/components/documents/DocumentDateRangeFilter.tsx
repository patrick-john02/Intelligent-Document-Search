"use client";

import React from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { Dayjs } from "dayjs";

interface DocumentDateRangeFilterProps {
  fromDate: Dayjs | null;
  toDate: Dayjs | null;
  onFromDateChange: (date: Dayjs | null) => void;
  onToDateChange: (date: Dayjs | null) => void;
  onClear: () => void;
}

export default function DocumentDateRangeFilter({
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  onClear,
}: DocumentDateRangeFilterProps) {
  const hasActiveDate = Boolean(fromDate || toDate);

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Stack
        direction="row"
        spacing={0.75}
        useFlexGap
        sx={{
          alignItems: "center",
          flexWrap: "wrap",
          width: { xs: "100%", sm: "auto" },
          bgcolor: (theme) =>
            hasActiveDate ? alpha(theme.palette.primary.main, 0.06) : "transparent",
          px: hasActiveDate ? 0.75 : 0,
          py: hasActiveDate ? 0.35 : 0,
          borderRadius: 1.5,
          border: hasActiveDate ? "1px solid" : "none",
          borderColor: hasActiveDate ? "primary.main" : "transparent",
          transition: "all 0.15s ease",
        }}
      >
        <Tooltip title="Filter files by date range (From - To)">
          <CalendarTodayRoundedIcon
            aria-hidden="true"
            sx={{
              fontSize: 16,
              color: hasActiveDate ? "primary.main" : "text.secondary",
              display: { xs: "none", sm: "block" },
              ml: hasActiveDate ? 0.25 : 0,
            }}
          />
        </Tooltip>

        <DatePicker
          label="From"
          value={fromDate}
          onChange={onFromDateChange}
          format="YYYY-MM-DD"
          slotProps={{
            textField: {
              size: "small",
              sx: {
                flex: { xs: "1 1 120px", sm: "0 0 auto" },
                width: { xs: "auto", sm: 135 },
                minWidth: 0,
                "& .MuiOutlinedInput-root": {
                  height: 36,
                  fontSize: "0.8rem",
                  borderRadius: 1,
                  bgcolor: "background.paper",
                },
                "& .MuiInputLabel-root": {
                  fontSize: "0.78rem",
                  top: -6,
                },
                "& .MuiInputLabel-shrink": {
                  top: 0,
                },
                "& .MuiSvgIcon-root": {
                  fontSize: 16,
                },
              },
            },
            field: {
              clearable: true,
            },
          }}
        />

        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontWeight: 700,
            fontSize: "0.76rem",
            px: 0.25,
          }}
        >
          to
        </Typography>

        <DatePicker
          label="To"
          value={toDate}
          onChange={onToDateChange}
          format="YYYY-MM-DD"
          minDate={fromDate || undefined}
          slotProps={{
            textField: {
              size: "small",
              sx: {
                flex: { xs: "1 1 120px", sm: "0 0 auto" },
                width: { xs: "auto", sm: 135 },
                minWidth: 0,
                "& .MuiOutlinedInput-root": {
                  height: 36,
                  fontSize: "0.8rem",
                  borderRadius: 1,
                  bgcolor: "background.paper",
                },
                "& .MuiInputLabel-root": {
                  fontSize: "0.78rem",
                  top: -6,
                },
                "& .MuiInputLabel-shrink": {
                  top: 0,
                },
                "& .MuiSvgIcon-root": {
                  fontSize: 16,
                },
              },
            },
            field: {
              clearable: true,
            },
          }}
        />

        {hasActiveDate && (
          <Tooltip title="Clear date filter">
            <IconButton
              size="small"
              aria-label="Clear date range filter"
              onClick={onClear}
              sx={{
                color: "text.secondary",
                "&:hover": { color: "error.main" },
              }}
            >
              <ClearRoundedIcon sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
    </LocalizationProvider>
  );
}
