"use client";

import React from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import { alpha, keyframes } from "@mui/material/styles";

const gentlePulse = keyframes`
  0%, 100% {
    opacity: 0.55;
    transform: scale(0.96);
  }
  50% {
    opacity: 1;
    transform: scale(1.04);
  }
`;

interface ChatThinkingIndicatorProps {
  label?: string;
}

export default function ChatThinkingIndicator({ label }: ChatThinkingIndicatorProps) {
  const isToolStatus = Boolean(label?.trim());

  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 1,
        px: { xs: 0.5, sm: 1 },
        py: 0.75,
        minWidth: 0,
      }}
    >
      <Box
        sx={(theme) => ({
          width: 24,
          height: 24,
          borderRadius: 1,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: alpha(theme.palette.primary.main, 0.08),
          color: "primary.main",
          animation: `${gentlePulse} 1.8s infinite ease-in-out`,
          "@media (prefers-reduced-motion: reduce)": {
            animation: "none",
          },
        })}
      >
        <AutoAwesomeRoundedIcon sx={{ fontSize: 15 }} />
      </Box>

      {isToolStatus ? (
        <Box
          sx={(theme) => ({
            display: "inline-flex",
            alignItems: "center",
            gap: 0.85,
            px: 1.25,
            py: 0.4,
            borderRadius: 999,
            bgcolor: alpha(theme.palette.primary.main, 0.05),
            border: "1px solid",
            borderColor: "divider",
            maxWidth: "100%",
            minWidth: 0,
          })}
        >
          <CircularProgress size={12} thickness={5} sx={{ flexShrink: 0, color: "primary.main" }} />
          <Typography
            variant="body2"
            sx={{
              color: "text.secondary",
              fontSize: "0.82rem",
              fontWeight: 500,
              overflowWrap: "anywhere",
            }}
          >
            {label}
          </Typography>
        </Box>
      ) : (
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            fontSize: "0.84rem",
            fontWeight: 500,
          }}
        >
          Thinking…
        </Typography>
      )}
    </Box>
  );
}
