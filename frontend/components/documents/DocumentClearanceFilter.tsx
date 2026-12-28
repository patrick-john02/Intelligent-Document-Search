"use client";

import React from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Tooltip from "@mui/material/Tooltip";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import { alpha, Theme, useTheme } from "@mui/material/styles";

// Icons
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import PublicRoundedIcon from "@mui/icons-material/PublicRounded";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import GppMaybeRoundedIcon from "@mui/icons-material/GppMaybeRounded";
import LockPersonRoundedIcon from "@mui/icons-material/LockPersonRounded";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

import { DocumentClearanceFilterOption } from "./types";

export type SemanticColorKey = "text" | "success" | "info" | "warning" | "error";

export interface ClearanceItemConfig {
  value: DocumentClearanceFilterOption;
  label: string;
  shortLabel: string;
  paletteKey: SemanticColorKey;
  icon: React.ReactNode;
  description: string;
}

export function resolveClearanceColor(theme: Theme, paletteKey: SemanticColorKey): string {
  if (paletteKey === "text") return theme.palette.text.secondary;
  return theme.palette[paletteKey].main;
}

// Ordered strictly by backend CLEARANCE_ORDER: public < internal < confidential < secret < top_secret
export const CLEARANCE_CONFIGS: ClearanceItemConfig[] = [
  {
    value: "All",
    label: "All Clearances",
    shortLabel: "All",
    paletteKey: "text",
    icon: <SecurityRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Display all records regardless of security classification tier",
  },
  {
    value: "Public",
    label: "Public",
    shortLabel: "Public",
    paletteKey: "success",
    icon: <PublicRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Accessible public ordinances, resolutions, and published issuances",
  },
  {
    value: "Internal",
    label: "Internal",
    shortLabel: "Internal",
    paletteKey: "info",
    icon: <ShieldRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Internal agency memoranda, operational guidelines, and directives",
  },
  {
    value: "Confidential",
    label: "Confidential",
    shortLabel: "Confidential",
    paletteKey: "warning",
    icon: <GppMaybeRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Department-restricted financial, assessment, and legal records",
  },
  {
    value: "Secret",
    label: "Secret",
    shortLabel: "Secret",
    paletteKey: "error",
    icon: <LockPersonRoundedIcon sx={{ fontSize: 16 }} />,
    description: "High-sensitivity executive and investigative records",
  },
  {
    value: "Top Secret",
    label: "Top Secret",
    shortLabel: "Top Secret",
    paletteKey: "error",
    icon: <VerifiedUserRoundedIcon sx={{ fontSize: 16 }} />,
    description: "Highest clearance tier requiring explicit authorization",
  },
];

export interface DocumentClearanceFilterProps {
  selectedClearance: DocumentClearanceFilterOption;
  onClearanceChange: (clearance: DocumentClearanceFilterOption) => void;
  clearanceCounts?: Record<DocumentClearanceFilterOption, number>;
  disabled?: boolean;
}

export default function DocumentClearanceFilter({
  selectedClearance,
  onClearanceChange,
  clearanceCounts,
  disabled = false,
}: DocumentClearanceFilterProps) {
  const theme = useTheme();
  const isDarkMode = theme.palette.mode === "dark";

  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
        mt: 1.25,
        mb: 0.5,
        flexWrap: "wrap",
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
        <Typography
          variant="caption"
          sx={{
            fontWeight: 700,
            color: "text.secondary",
            fontSize: "0.74rem",
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            display: "flex",
            alignItems: "center",
            gap: 0.6,
            mr: 0.5,
          }}
        >
          <SecurityRoundedIcon sx={{ fontSize: 15, color: "text.secondary" }} />
          Clearance:
        </Typography>

        <Stack
          direction="row"
          spacing={0.75}
          sx={{
            alignItems: "center",
            flexWrap: { xs: "nowrap", sm: "wrap" },
            overflowX: { xs: "auto", sm: "visible" },
            pb: { xs: 0.5, sm: 0 },
            maxWidth: "100%",
            scrollbarWidth: "none",
            "&::-webkit-scrollbar": { display: "none" },
          }}
        >
          {CLEARANCE_CONFIGS.map((cfg) => {
            const isSelected = selectedClearance === cfg.value;
            const count = clearanceCounts ? clearanceCounts[cfg.value] : undefined;
            const toneColor = resolveClearanceColor(theme, cfg.paletteKey);

            return (
              <Tooltip
                key={cfg.value}
                title={
                  <Box sx={{ p: 0.5 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.78rem" }}>
                      {cfg.label} Classification
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.25 }}>
                      {cfg.description}
                    </Typography>
                    {count !== undefined && (
                      <Typography variant="caption" sx={{ fontWeight: 600, color: toneColor, display: "block", mt: 0.5 }}>
                        {count} matching {count === 1 ? "record" : "records"}
                      </Typography>
                    )}
                  </Box>
                }
                arrow
              >
                <span>
                  <ButtonBase
                    disabled={disabled}
                    aria-pressed={isSelected}
                    onClick={() => onClearanceChange(cfg.value)}
                    sx={{
                      borderRadius: 2,
                      px: 1.25,
                      py: 0.5,
                      height: 30,
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                      fontSize: "0.78rem",
                      fontWeight: isSelected ? 700 : 600,
                      transition: "all 0.15s ease",
                      border: "1px solid",
                      cursor: "pointer",
                      ...(isSelected
                        ? {
                            bgcolor: isDarkMode ? alpha(toneColor, 0.25) : alpha(toneColor, 0.12),
                            borderColor: toneColor,
                            color: isDarkMode ? "text.primary" : toneColor,
                          }
                        : {
                            bgcolor: "background.paper",
                            borderColor: "divider",
                            color: "text.secondary",
                            "&:hover": {
                              bgcolor: isDarkMode ? alpha(toneColor, 0.15) : alpha(toneColor, 0.06),
                              borderColor: alpha(toneColor, 0.4),
                              color: isDarkMode ? "text.primary" : toneColor,
                            },
                          }),
                    }}
                  >
                    <Box
                      component="span"
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        color: isSelected ? toneColor : "text.secondary",
                      }}
                    >
                      {cfg.icon}
                    </Box>

                    <span>{cfg.shortLabel}</span>

                    {count !== undefined && (
                      <Box
                        component="span"
                        sx={{
                          fontSize: "0.68rem",
                          fontWeight: 700,
                          px: 0.6,
                          py: 0.1,
                          borderRadius: 1,
                          bgcolor: isSelected
                            ? alpha(toneColor, 0.2)
                            : alpha(theme.palette.text.primary, 0.06),
                          color: isSelected ? (isDarkMode ? "text.primary" : toneColor) : "text.secondary",
                        }}
                      >
                        {count}
                      </Box>
                    )}
                  </ButtonBase>
                </span>
              </Tooltip>
            );
          })}
        </Stack>
      </Stack>

      {selectedClearance !== "All" && (
        <Tooltip title="Reset clearance filter to All">
          <Chip
            size="small"
            icon={<CloseRoundedIcon sx={{ fontSize: 14 }} />}
            label={`Clearance: ${selectedClearance}`}
            onDelete={() => onClearanceChange("All")}
            onClick={() => onClearanceChange("All")}
            sx={{
              height: 24,
              fontSize: "0.72rem",
              fontWeight: 600,
              bgcolor: alpha(theme.palette.primary.main, 0.1),
              color: "primary.main",
              border: "1px solid",
              borderColor: alpha(theme.palette.primary.main, 0.3),
            }}
          />
        </Tooltip>
      )}
    </Box>
  );
}
