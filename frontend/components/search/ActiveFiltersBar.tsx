"use client";

import React from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import Select, { SelectChangeEvent } from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";

import ViewStreamRoundedIcon from "@mui/icons-material/ViewStreamRounded";
import VerticalSplitRoundedIcon from "@mui/icons-material/VerticalSplitRounded";
import SortRoundedIcon from "@mui/icons-material/SortRounded";

import { ActiveFilterChip, SearchViewLayout, SortOption } from "./types";

export interface ActiveFiltersBarProps {
  totalCount: number;
  page: number;
  pageSize: number;
  activeQuery: string;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewLayout: SearchViewLayout;
  onViewLayoutChange: (layout: SearchViewLayout) => void;
  activeChips: ActiveFilterChip[];
  onClearAllFilters: () => void;
  isLoading?: boolean;
}

export default function ActiveFiltersBar({
  totalCount,
  page,
  pageSize,
  activeQuery,
  sortBy,
  onSortChange,
  viewLayout,
  onViewLayoutChange,
  activeChips,
  onClearAllFilters,
  isLoading = false,
}: ActiveFiltersBarProps) {
  const startIndex = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, totalCount);

  return (
    <Box sx={{ mb: 2 }}>
      {/* Top Row: Live Result Count + Sort + Desktop View Switcher */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.5,
          mb: activeChips.length > 0 ? 1.25 : 0,
        }}
      >
        <Typography
          variant="body2"
          aria-live="polite"
          aria-atomic="true"
          sx={{ color: "text.secondary", fontWeight: 600, fontSize: "0.84rem" }}
        >
          {isLoading ? (
            "Searching archive records..."
          ) : totalCount === 0 ? (
            activeQuery ? (
              <>
                No records found for{" "}
                <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                  &ldquo;{activeQuery}&rdquo;
                </Box>
              </>
            ) : (
              "No records match the current filters"
            )
          ) : (
            <>
              Showing{" "}
              <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                {startIndex}–{endIndex}
              </Box>{" "}
              of{" "}
              <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                {totalCount}
              </Box>{" "}
              {totalCount === 1 ? "record" : "records"}
              {activeQuery && (
                <>
                  {" "}
                  for{" "}
                  <Box component="span" sx={{ color: "text.primary", fontWeight: 700 }}>
                    &ldquo;{activeQuery}&rdquo;
                  </Box>
                </>
              )}
            </>
          )}
        </Typography>

        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <Select
              value={sortBy}
              onChange={(e: SelectChangeEvent) => onSortChange(e.target.value as SortOption)}
              inputProps={{ "aria-label": "Sort search results" }}
              startAdornment={
                <SortRoundedIcon
                  sx={{ fontSize: 16, color: "text.secondary", mr: 0.75 }}
                  aria-hidden="true"
                />
              }
              sx={{ borderRadius: 1.5, fontSize: "0.8rem", height: 36 }}
            >
              <MenuItem value="relevance" sx={{ fontSize: "0.82rem" }}>
                Most Relevant
              </MenuItem>
              <MenuItem value="newest" sx={{ fontSize: "0.82rem" }}>
                Newest Series
              </MenuItem>
              <MenuItem value="oldest" sx={{ fontSize: "0.82rem" }}>
                Oldest Series
              </MenuItem>
              <MenuItem value="title" sx={{ fontSize: "0.82rem" }}>
                Title (A–Z)
              </MenuItem>
            </Select>
          </FormControl>

          {/* Split-pane toggle is md+ only; mobile always stays in card list */}
          <ToggleButtonGroup
            value={viewLayout}
            exclusive
            onChange={(_, next: SearchViewLayout | null) => next && onViewLayoutChange(next)}
            size="small"
            aria-label="Results layout"
            sx={{
              display: { xs: "none", md: "inline-flex" },
              "& .MuiToggleButton-root": {
                borderRadius: 1.5,
                px: 1.25,
                height: 36,
                fontSize: "0.78rem",
                textTransform: "none",
                fontWeight: 600,
              },
            }}
          >
            <Tooltip title="Card list view">
              <ToggleButton value="cards" aria-label="Card list view">
                <ViewStreamRoundedIcon sx={{ fontSize: 16, mr: 0.5 }} aria-hidden="true" />
                List
              </ToggleButton>
            </Tooltip>
            <Tooltip title="Split-pane reader">
              <ToggleButton value="split" aria-label="Split-pane reader view">
                <VerticalSplitRoundedIcon sx={{ fontSize: 16, mr: 0.5 }} aria-hidden="true" />
                Split
              </ToggleButton>
            </Tooltip>
          </ToggleButtonGroup>
        </Stack>
      </Box>

      {/* Active Filter Chips Row */}
      {activeChips.length > 0 && (
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 0.75,
          }}
        >
          {activeChips.map((chip) => (
            <Chip
              key={chip.key}
              label={chip.label}
              size="small"
              color="primary"
              variant="outlined"
              onDelete={chip.onRemove}
              sx={{
                borderRadius: 1.5,
                fontSize: "0.76rem",
                fontWeight: 600,
                height: 28,
              }}
            />
          ))}
          <Button
            size="small"
            variant="text"
            onClick={onClearAllFilters}
            sx={{
              textTransform: "none",
              fontSize: "0.76rem",
              fontWeight: 600,
              minHeight: 28,
              px: 1,
            }}
          >
            Clear all
          </Button>
        </Box>
      )}
    </Box>
  );
}
