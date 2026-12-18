"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import Skeleton from "@mui/material/Skeleton";
import { alpha } from "@mui/material/styles";

import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import BookmarkBorderRoundedIcon from "@mui/icons-material/BookmarkBorderRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import TipsAndUpdatesOutlinedIcon from "@mui/icons-material/TipsAndUpdatesOutlined";

import type { DocumentCategory } from "@/lib/documentsApi";
import type { ApiFacetOption, ApiSavedSearch } from "@/lib/searchApi";
import SearchCommandBar from "./SearchCommandBar";
import { BackendRequestState, SearchMode } from "./types";

export interface SearchZeroStateProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  draftQuery: string;
  onDraftQueryChange: (value: string) => void;
  onSubmitSearch: (query?: string) => void;
  onClearSearch: () => void;
  searchMode: SearchMode;
  onSearchModeChange: (mode: SearchMode) => void;
  categories: DocumentCategory[];
  facets: Record<string, ApiFacetOption[]>;
  categoriesState: BackendRequestState;
  catalogCount: number;
  recentSearches: string[];
  onClearRecentSearches: () => void;
  savedSearches: ApiSavedSearch[];
  onApplySavedSearch: (saved: ApiSavedSearch) => void;
  onSelectCategory: (categoryId: number) => void;
  onBrowseAll: () => void;
  queryError?: string | null;
}

const SUPPORTED_TIPS = [
  {
    label: "Order & Reference Codes",
    example: "BLGF-DO-2024",
    desc: "Match department orders, memoranda, or series years directly.",
  },
  {
    label: "Exact Phrase Matching",
    example: '"property tax"',
    desc: "Wrap words in double quotes to require an exact contiguous phrase.",
  },
  {
    label: "Full-Text Content Search",
    example: "penalty assessment",
    desc: "Search inside indexed document text as well as titles, file names, and shelf labels.",
  },
];

export default function SearchZeroState({
  inputRef,
  draftQuery,
  onDraftQueryChange,
  onSubmitSearch,
  onClearSearch,
  searchMode,
  onSearchModeChange,
  categories,
  facets,
  categoriesState,
  catalogCount,
  recentSearches,
  onClearRecentSearches,
  savedSearches,
  onApplySavedSearch,
  onSelectCategory,
  onBrowseAll,
  queryError,
}: SearchZeroStateProps) {
  const categoryCountMap = new Map<number, number>();
  for (const opt of facets.category_id ?? []) {
    const id = Number(opt.value);
    if (Number.isSafeInteger(id)) {
      categoryCountMap.set(id, opt.count);
    }
  }
  const hasFacetCounts = facets.category_id !== undefined;
  const visibleSavedSearches = savedSearches.slice(0, 6);

  return (
    <Box sx={{ width: "100%", maxWidth: 920, mx: "auto", py: { xs: 1.5, md: 3 } }}>
      {/* Centered Discovery Hero */}
      <Paper
        elevation={0}
        variant="outlined"
        sx={{
          p: { xs: 2.5, sm: 4 },
          mb: 3.5,
          borderRadius: 2,
          bgcolor: "background.paper",
          borderColor: "divider",
        }}
      >
        <Box sx={{ textAlign: "center", mb: 3 }}>
          <Box
            sx={(theme) => ({
              width: 48,
              height: 48,
              borderRadius: 2,
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              color: "primary.main",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              mx: "auto",
              mb: 1.5,
            })}
          >
            <SearchRoundedIcon sx={{ fontSize: 26 }} aria-hidden="true" />
          </Box>

          <Typography
            variant="h5"
            component="h1"
            sx={{ fontWeight: 800, fontSize: { xs: "1.3rem", sm: "1.55rem" }, mb: 0.75 }}
          >
            Archive Document Search
          </Typography>

          <Typography
            variant="body2"
            sx={{ color: "text.secondary", maxWidth: 560, mx: "auto", lineHeight: 1.6 }}
          >
            Search administrative directives, treasury guidelines, and archived municipal records
            across document text, titles, order codes, and shelf locations.
          </Typography>
        </Box>

        <SearchCommandBar
          variant="hero"
          inputRef={inputRef}
          draftQuery={draftQuery}
          onDraftQueryChange={onDraftQueryChange}
          onSubmit={onSubmitSearch}
          onClear={onClearSearch}
          searchMode={searchMode}
          onSearchModeChange={onSearchModeChange}
          externalError={queryError}
        />

        {/* Recent & Saved Searches */}
        {(recentSearches.length > 0 || visibleSavedSearches.length > 0) && (
          <Stack
            spacing={1.25}
            sx={{
              mt: 2,
              pt: 1.75,
              borderTop: "1px solid",
              borderColor: "divider",
            }}
          >
            {visibleSavedSearches.length > 0 && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 0.75,
                }}
              >
                <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", mr: 0.5 }}>
                  <BookmarkBorderRoundedIcon
                    sx={{ fontSize: 15, color: "primary.main" }}
                    aria-hidden="true"
                  />
                  <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                    Saved:
                  </Typography>
                </Stack>
                {visibleSavedSearches.map((saved) => (
                  <Chip
                    key={saved.id}
                    label={saved.name}
                    size="small"
                    variant="outlined"
                    color="primary"
                    onClick={() => onApplySavedSearch(saved)}
                    sx={{
                      borderRadius: 1.25,
                      fontSize: "0.76rem",
                      minHeight: 30,
                      cursor: "pointer",
                    }}
                  />
                ))}
              </Box>
            )}

            {recentSearches.length > 0 && (
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 1,
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.75 }}>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", mr: 0.5 }}>
                    <HistoryRoundedIcon sx={{ fontSize: 15, color: "text.secondary" }} aria-hidden="true" />
                    <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                      Recent:
                    </Typography>
                  </Stack>
                  {recentSearches.map((term) => (
                    <Chip
                      key={term}
                      label={term}
                      size="small"
                      variant="outlined"
                      onClick={() => onSubmitSearch(term)}
                      sx={{
                        borderRadius: 1.25,
                        fontSize: "0.76rem",
                        minHeight: 30,
                        cursor: "pointer",
                      }}
                    />
                  ))}
                </Box>

                <Button
                  size="small"
                  variant="text"
                  onClick={onClearRecentSearches}
                  sx={{
                    textTransform: "none",
                    fontSize: "0.74rem",
                    color: "text.secondary",
                    minHeight: 30,
                  }}
                >
                  Clear history
                </Button>
              </Box>
            )}
          </Stack>
        )}
      </Paper>

      {/* Live Category Directory */}
      <Box sx={{ mb: 3 }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 1,
            mb: 1.5,
          }}
        >
          <Typography
            variant="subtitle2"
            component="h2"
            sx={{
              fontWeight: 700,
              fontSize: "0.8rem",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "text.secondary",
            }}
          >
            Browse by Category
          </Typography>

          <Button
            size="small"
            variant="outlined"
            onClick={onBrowseAll}
            endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 16 }} />}
            sx={{
              borderRadius: 1.5,
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.8rem",
              minHeight: 34,
            }}
          >
            {catalogCount > 0 ? `Browse All ${catalogCount} Records` : "Browse All Records"}
          </Button>
        </Box>

        {categoriesState === "loading" ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(3, 1fr)" },
              gap: 1.5,
            }}
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} variant="rectangular" height={86} sx={{ borderRadius: 2 }} />
            ))}
          </Box>
        ) : categories.length > 0 ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(3, 1fr)" },
              gap: 1.5,
            }}
          >
            {categories.map((category) => {
              const count = hasFacetCounts ? categoryCountMap.get(category.id) ?? 0 : undefined;
              return (
                <ButtonBase
                  key={category.id}
                  onClick={() => onSelectCategory(category.id)}
                  sx={(theme) => ({
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    textAlign: "left",
                    p: 2,
                    minHeight: 88,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: "divider",
                    bgcolor: "background.paper",
                    transition: "border-color 0.15s ease, background-color 0.15s ease",
                    "&:hover": {
                      borderColor: "primary.main",
                      bgcolor: alpha(theme.palette.primary.main, 0.04),
                    },
                    "&:focus-visible": {
                      outline: `2px solid ${theme.palette.primary.main}`,
                      outlineOffset: 2,
                    },
                  })}
                >
                  <Box
                    sx={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      mb: 1,
                    }}
                  >
                    <FolderOutlinedIcon
                      sx={{ fontSize: 20, color: "primary.main" }}
                      aria-hidden="true"
                    />
                    {count !== undefined && (
                      <Chip
                        label={`${count} ${count === 1 ? "record" : "records"}`}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          borderRadius: 1,
                          bgcolor: "action.hover",
                        }}
                      />
                    )}
                  </Box>
                  <Typography
                    variant="subtitle2"
                    sx={{ fontWeight: 700, color: "text.primary", lineHeight: 1.35 }}
                  >
                    {category.name}
                  </Typography>
                </ButtonBase>
              );
            })}
          </Box>
        ) : (
          <Paper
            variant="outlined"
            sx={{ p: 2.5, borderRadius: 2, textAlign: "center", borderColor: "divider" }}
          >
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              No document categories are configured yet. Use the search bar above or click{" "}
              <strong>Browse All Records</strong> to inspect available files.
            </Typography>
          </Paper>
        )}
      </Box>

      {/* Collapsible Search Syntax & Tips */}
      <Accordion
        elevation={0}
        variant="outlined"
        disableGutters
        sx={{
          borderRadius: "8px !important",
          borderColor: "divider",
          bgcolor: "background.paper",
          "&::before": { display: "none" },
        }}
      >
        <AccordionSummary
          expandIcon={<ExpandMoreRoundedIcon />}
          aria-controls="search-tips-content"
          id="search-tips-header"
          sx={{ px: 2.25, minHeight: 48 }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <TipsAndUpdatesOutlinedIcon sx={{ fontSize: 18, color: "primary.main" }} aria-hidden="true" />
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              Search Tips &amp; Supported Syntax
            </Typography>
          </Stack>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 2.25, pb: 2.25, pt: 0 }}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
              gap: 2,
            }}
          >
            {SUPPORTED_TIPS.map((tip) => (
              <Box key={tip.label}>
                <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  {tip.label}
                </Typography>
                <Chip
                  label={tip.example}
                  size="small"
                  variant="outlined"
                  onClick={() => onSubmitSearch(tip.example)}
                  sx={{
                    fontFamily: "monospace",
                    fontSize: "0.75rem",
                    minHeight: 28,
                    mb: 0.75,
                    cursor: "pointer",
                  }}
                />
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block", lineHeight: 1.5 }}>
                  {tip.desc}
                </Typography>
              </Box>
            ))}
          </Box>
        </AccordionDetails>
      </Accordion>
    </Box>
  );
}
