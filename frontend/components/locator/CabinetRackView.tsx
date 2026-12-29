"use client";

import React from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import type { LocatorCabinet } from "./types";

interface CabinetRackViewProps {
  cabinet: LocatorCabinet;
  selectedShelfKey: string;
  onSelectShelf: (shelfKey: string) => void;
}

export default function CabinetRackView({
  cabinet,
  selectedShelfKey,
  onSelectShelf,
}: CabinetRackViewProps) {
  const totalInCabinet = Math.max(cabinet.documentCount, 1);

  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label={`${cabinet.label} shelf tiers`}
      sx={{
        p: 2,
        borderRadius: 2,
        bgcolor: "background.paper",
        borderColor: "divider",
        width: "100%",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 1,
          mb: 1.5,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 800, wordBreak: "break-word" }}>
            {cabinet.label} · Shelf Elevation
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
            {cabinet.isUnassigned
              ? "Records missing a cabinet assignment in their physical shelf coordinate."
              : "Select a shelf tier to inspect filed binders and digital copies."}
          </Typography>
        </Box>
        <Chip
          icon={<LayersOutlinedIcon sx={{ fontSize: 13 }} />}
          label={`${cabinet.shelves.length} Shelf ${cabinet.shelves.length === 1 ? "Tier" : "Tiers"}`}
          size="small"
          variant="outlined"
          sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
        />
      </Box>

      {/* Visual Cabinet Rack: Shelf tiers stacked top-to-bottom */}
      <Stack spacing={1.25}>
        {cabinet.shelves.map((tier) => {
          const isSelected = selectedShelfKey === tier.key;
          const sharePercent = Math.round((tier.documentCount / totalInCabinet) * 100);
          const binderPreview =
            tier.binders.length === 0
              ? "No binder ref recorded"
              : tier.binders.length <= 3
                ? tier.binders.join(", ")
                : `${tier.binders.slice(0, 3).join(", ")} +${tier.binders.length - 3} more`;

          return (
            <Paper
              key={tier.key}
              component="button"
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectShelf(tier.key)}
              variant="outlined"
              sx={{
                p: 1.5,
                textAlign: "left",
                borderRadius: 1.5,
                bgcolor: isSelected ? "action.selected" : "background.default",
                borderColor: isSelected ? "primary.main" : "divider",
                borderLeft: isSelected ? "4px solid" : "1px solid",
                borderLeftColor: isSelected ? "primary.main" : "divider",
                cursor: "pointer",
                transition: "border-color 0.15s ease, background-color 0.15s ease",
                width: "100%",
                display: "block",
                color: "inherit",
                "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
                "&:focus-visible": {
                  outline: "2px solid",
                  outlineColor: "primary.main",
                  outlineOffset: 2,
                },
              }}
            >
              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 1,
                  mb: 0.6,
                }}
              >
                <Typography
                  variant="subtitle2"
                  sx={{
                    fontWeight: 700,
                    fontSize: "0.84rem",
                    color: isSelected ? "primary.main" : "text.primary",
                    wordBreak: "break-word",
                  }}
                >
                  {tier.label}
                  {tier.tierNumber !== null ? ` · Tier ${tier.tierNumber}` : ""}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, color: "text.secondary", flexShrink: 0 }}
                >
                  {tier.documentCount} {tier.documentCount === 1 ? "file" : "files"} ({sharePercent}%)
                </Typography>
              </Box>

              <LinearProgress
                variant="determinate"
                value={sharePercent}
                aria-label={`${tier.label} holds ${sharePercent}% of files in ${cabinet.label}`}
                sx={{
                  height: 6,
                  borderRadius: 1,
                  mb: 0.75,
                  bgcolor: (theme) => alpha(theme.palette.text.primary, 0.08),
                  "& .MuiLinearProgress-bar": {
                    bgcolor: tier.isUnspecified ? "warning.main" : "primary.main",
                  },
                }}
              />

              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 1,
                }}
              >
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ color: "text.secondary", fontSize: "0.72rem", minWidth: 0 }}
                >
                  {binderPreview}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: 600,
                    color: isSelected ? "primary.main" : "text.secondary",
                    fontSize: "0.7rem",
                    flexShrink: 0,
                  }}
                >
                  {isSelected ? "Selected" : "Inspect"}
                </Typography>
              </Box>
            </Paper>
          );
        })}
      </Stack>
    </Paper>
  );
}
