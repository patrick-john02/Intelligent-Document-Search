"use client";

import React, { useState, useSyncExternalStore } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Badge from "@mui/material/Badge";
import Chip from "@mui/material/Chip";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import TextFieldsRoundedIcon from "@mui/icons-material/TextFieldsRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import FilterListOffRoundedIcon from "@mui/icons-material/FilterListOffRounded";

import { isQueryTooShort } from "./searchUrlState";
import { SearchMode } from "./types";

export interface SearchCommandBarProps {
  variant: "hero" | "compact";
  inputRef: React.RefObject<HTMLInputElement | null>;
  draftQuery: string;
  onDraftQueryChange: (value: string) => void;
  onSubmit: (query?: string) => void;
  onClear: () => void;
  searchMode: SearchMode;
  onSearchModeChange: (mode: SearchMode) => void;
  activeFacetCount?: number;
  isDesktopRailOpen?: boolean;
  onToggleDesktopRail?: () => void;
  onOpenMobileFilters?: () => void;
  isLoading?: boolean;
  externalError?: string | null;
}

const noopSubscribe = () => () => {};
const getIsMacSnapshot = () =>
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform);
const getIsMacServerSnapshot = () => false;

const SEARCH_PLACEHOLDER =
  'Search titles, order numbers, or document text (use "quotes" for exact phrases)';

export default function SearchCommandBar({
  variant,
  inputRef,
  draftQuery,
  onDraftQueryChange,
  onSubmit,
  onClear,
  searchMode,
  onSearchModeChange,
  activeFacetCount = 0,
  isDesktopRailOpen = true,
  onToggleDesktopRail,
  onOpenMobileFilters,
  isLoading = false,
  externalError = null,
}: SearchCommandBarProps) {
  const isMac = useSyncExternalStore(noopSubscribe, getIsMacSnapshot, getIsMacServerSnapshot);
  const shortcutLabel = isMac ? "⌘K" : "Ctrl+K";
  const [submitErrorForQuery, setSubmitErrorForQuery] = useState<string | null>(null);

  const isHero = variant === "hero";
  const inlineError =
    submitErrorForQuery === draftQuery && isQueryTooShort(draftQuery)
      ? "Enter at least 2 characters"
      : externalError;

  const handleInputChange = (value: string) => {
    if (submitErrorForQuery !== null) {
      setSubmitErrorForQuery(null);
    }
    onDraftQueryChange(value);
  };

  const handleClear = () => {
    setSubmitErrorForQuery(null);
    onClear();
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isQueryTooShort(draftQuery)) {
      setSubmitErrorForQuery(draftQuery);
      return;
    }
    setSubmitErrorForQuery(null);
    onSubmit();
  };

  return (
    <Box
      component="form"
      role="search"
      aria-label="Search archival documents"
      onSubmit={handleFormSubmit}
      sx={{ width: "100%" }}
    >
      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        sx={{ alignItems: { xs: "stretch", sm: "flex-start" } }}
      >
        <TextField
          fullWidth
          inputRef={inputRef}
          value={draftQuery}
          onChange={(e) => handleInputChange(e.target.value)}
          placeholder={SEARCH_PLACEHOLDER}
          size={isHero ? "medium" : "small"}
          error={Boolean(inlineError)}
          helperText={inlineError || undefined}
          slotProps={{
            htmlInput: {
              "aria-label": "Search documents by keyword, order number, or document text",
              autoComplete: "off",
              maxLength: 300,
            },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon
                    sx={{ color: "text.secondary", fontSize: isHero ? 22 : 19 }}
                    aria-hidden="true"
                  />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  {draftQuery && (
                    <Tooltip title="Clear search">
                      <IconButton
                        size="small"
                        onClick={handleClear}
                        aria-label="Clear search query"
                        sx={{ minWidth: 32, minHeight: 32, mr: 0.25 }}
                      >
                        <ClearRoundedIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Chip
                    label={shortcutLabel}
                    size="small"
                    variant="outlined"
                    aria-hidden="true"
                    sx={{
                      height: 22,
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      borderRadius: 1,
                      borderColor: "divider",
                      color: "text.secondary",
                      display: { xs: "none", md: "inline-flex" },
                    }}
                  />
                </InputAdornment>
              ),
            },
          }}
          sx={{
            "& .MuiOutlinedInput-root": {
              borderRadius: 1.5,
              bgcolor: "background.paper",
              fontSize: isHero ? "0.95rem" : "0.88rem",
              minHeight: isHero ? 48 : 40,
            },
          }}
        />

        <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
          <Button
            type="submit"
            variant="contained"
            color="primary"
            disabled={isLoading}
            sx={{
              px: isHero ? 3.5 : 2.5,
              minHeight: isHero ? 48 : 40,
              flex: { xs: 1, sm: "none" },
              minWidth: { sm: isHero ? 124 : 96 },
              borderRadius: 1.5,
              fontWeight: 700,
              textTransform: "none",
              boxShadow: "none",
              whiteSpace: "nowrap",
            }}
          >
            {isLoading ? "Searching..." : "Search"}
          </Button>

          {/* Mobile/Tablet Filter Drawer Trigger (only in compact active mode) */}
          {!isHero && onOpenMobileFilters && (
            <Button
              type="button"
              variant="outlined"
              color={activeFacetCount > 0 ? "primary" : "inherit"}
              onClick={onOpenMobileFilters}
              aria-label={`Open filters${activeFacetCount > 0 ? ` (${activeFacetCount} active)` : ""}`}
              startIcon={
                <Badge badgeContent={activeFacetCount} color="primary" max={9}>
                  <TuneRoundedIcon sx={{ fontSize: 18 }} />
                </Badge>
              }
              sx={{
                display: { xs: "inline-flex", lg: "none" },
                minHeight: 40,
                px: 1.75,
                borderRadius: 1.5,
                borderColor: activeFacetCount > 0 ? "primary.main" : "divider",
                textTransform: "none",
                fontWeight: 600,
                whiteSpace: "nowrap",
              }}
            >
              Filters
            </Button>
          )}
        </Stack>
      </Stack>

      {/* Mode Switcher & Optional Rail Toggle Row */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.25,
          mt: isHero ? 1.5 : 1,
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          <ToggleButtonGroup
            value={searchMode}
            exclusive
            onChange={(_, next: SearchMode | null) => next && onSearchModeChange(next)}
            size="small"
            aria-label="Search display mode"
            sx={{
              "& .MuiToggleButton-root": {
                borderRadius: 1.5,
                textTransform: "none",
                fontWeight: 600,
                fontSize: "0.78rem",
                px: 1.5,
                minHeight: 36,
              },
            }}
          >
            <ToggleButton value="keyword" aria-label="Keyword mode">
              <TextFieldsRoundedIcon sx={{ fontSize: 15, mr: 0.65 }} aria-hidden="true" />
              Keyword
            </ToggleButton>
            <ToggleButton value="smart" aria-label="Keyword plus AI summary mode">
              <Tooltip title="Same results, plus an optional AI summary of the top indexed matches.">
                <Box component="span" sx={{ display: "inline-flex", alignItems: "center" }}>
                  <AutoAwesomeRoundedIcon
                    sx={{ fontSize: 15, mr: 0.65, color: "primary.main" }}
                    aria-hidden="true"
                  />
                  Keyword + AI summary
                </Box>
              </Tooltip>
            </ToggleButton>
          </ToggleButtonGroup>

          <Typography variant="caption" sx={{ color: "text.secondary", display: { xs: "none", sm: "inline" } }}>
            {searchMode === "smart"
              ? "Same keyword results, plus an optional AI summary of top indexed matches"
              : 'Matches document text, titles, order numbers, and "quoted phrases"'}
          </Typography>
        </Stack>

        {/* Desktop Left Facet Rail Toggle (lg+) */}
        {!isHero && onToggleDesktopRail && (
          <Button
            type="button"
            size="small"
            variant="text"
            color="inherit"
            onClick={onToggleDesktopRail}
            aria-expanded={isDesktopRailOpen}
            startIcon={
              isDesktopRailOpen ? (
                <FilterListOffRoundedIcon sx={{ fontSize: 17 }} />
              ) : (
                <TuneRoundedIcon sx={{ fontSize: 17 }} />
              )
            }
            sx={{
              display: { xs: "none", lg: "inline-flex" },
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.78rem",
              color: "text.secondary",
              borderRadius: 1.5,
              minHeight: 34,
            }}
          >
            {isDesktopRailOpen
              ? "Hide Filters"
              : `Show Filters${activeFacetCount > 0 ? ` (${activeFacetCount})` : ""}`}
          </Button>
        )}
      </Box>
    </Box>
  );
}
