"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";

import type { UserMetrics } from "./useUserManagement";

interface UserMetricsStripProps {
  metrics: UserMetrics;
  isLoading: boolean;
}

export default function UserMetricsStrip({ metrics, isLoading }: UserMetricsStripProps) {
  const cards: {
    label: string;
    value: number;
    caption: string;
    paletteKey: "primary" | "success" | "warning" | "info";
    icon: React.ReactElement;
  }[] = [
    {
      label: "Total Accounts",
      value: metrics.total,
      caption: "Active directory records",
      paletteKey: "primary",
      icon: <PeopleAltOutlinedIcon sx={{ fontSize: 19 }} />,
    },
    {
      label: "Active Users",
      value: metrics.active,
      caption: "Enabled for sign-in",
      paletteKey: "success",
      icon: <CheckCircleOutlineRoundedIcon sx={{ fontSize: 19 }} />,
    },
    {
      label: "Disabled",
      value: metrics.disabled,
      caption: "Suspended or inactive",
      paletteKey: "warning",
      icon: <BlockOutlinedIcon sx={{ fontSize: 19 }} />,
    },
    {
      label: "Admin & Super Admin",
      value: metrics.privileged,
      caption: "Administrative accounts",
      paletteKey: "info",
      icon: <AdminPanelSettingsOutlinedIcon sx={{ fontSize: 19 }} />,
    },
  ];

  return (
    <Box
      component="section"
      aria-label="User directory summary metrics"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "repeat(4, 1fr)" },
        gap: 1.5,
      }}
    >
      {cards.map((card) => (
        <Paper
          key={card.label}
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 2,
            bgcolor: "background.paper",
            borderColor: "divider",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="caption"
              sx={{
                color: "text.secondary",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                display: "block",
              }}
            >
              {card.label}
            </Typography>

            {isLoading ? (
              <Skeleton variant="text" width={54} height={36} sx={{ my: 0.25 }} />
            ) : (
              <Typography variant="h5" sx={{ fontWeight: 800, lineHeight: 1.3, my: 0.25 }}>
                {card.value}
              </Typography>
            )}

            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.72rem" }}>
              {card.caption}
            </Typography>
          </Box>

          <Stack
            aria-hidden="true"
            sx={{
              width: 36,
              height: 36,
              borderRadius: 1.5,
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              bgcolor: (theme) => alpha(theme.palette[card.paletteKey].main, 0.1),
              color: `${card.paletteKey}.main`,
            }}
          >
            {card.icon}
          </Stack>
        </Paper>
      ))}
    </Box>
  );
}
