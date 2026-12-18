"use client";

import React from "react";
import Box from "@mui/material/Box";

interface HighlighterProps {
  text: string;
  query?: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default function Highlighter({ text, query }: HighlighterProps) {
  if (!text) return null;
  if (!query || !query.trim()) {
    return <>{text}</>;
  }

  // Extract unique terms (strip phrase quotes, minimum 2 raw chars, longest first)
  const rawWords = Array.from(
    new Set(
      query
        .replace(/"/g, " ")
        .trim()
        .split(/\s+/)
        .filter((w) => w.length > 1)
    )
  ).sort((a, b) => b.length - a.length);

  if (rawWords.length === 0) {
    return <>{text}</>;
  }

  // Apply word boundaries on word-character edges to avoid false mid-word highlights
  const patterns = rawWords.map((word) => {
    const escaped = escapeRegExp(word);
    const startBoundary = /^\w/.test(word) ? "\\b" : "";
    const endBoundary = /\w$/.test(word) ? "\\b" : "";
    return `${startBoundary}${escaped}${endBoundary}`;
  });

  const regex = new RegExp(`(${patterns.join("|")})`, "gi");
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) => {
        if (index % 2 === 1) {
          return (
            <Box
              component="mark"
              key={index}
              sx={{
                bgcolor: (theme) =>
                  theme.palette.mode === "dark"
                    ? "rgba(255, 214, 0, 0.28)"
                    : "rgba(255, 235, 59, 0.42)",
                color: "inherit",
                px: 0.35,
                py: 0.1,
                borderRadius: "3px",
                fontWeight: 600,
              }}
            >
              {part}
            </Box>
          );
        }

        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </>
  );
}
