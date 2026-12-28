"use client";

import React from "react";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

import type { DocumentBreadcrumbItem } from "./useDocumentsManager";

interface DocumentsBreadcrumbsProps {
  breadcrumbTrail: DocumentBreadcrumbItem[];
  onNavigateRoot: () => void;
  fileCount: number;
  totalCount: number;
}

export default function DocumentsBreadcrumbs({
  breadcrumbTrail,
  onNavigateRoot,
  fileCount,
  totalCount,
}: DocumentsBreadcrumbsProps) {
  const hasScope = breadcrumbTrail.length > 1;

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", minWidth: 0 }}>
      {hasScope && (
        <Button
          size="small"
          variant="outlined"
          onClick={onNavigateRoot}
          startIcon={<ArrowBackRoundedIcon sx={{ fontSize: 16 }} />}
          sx={{
            borderRadius: 1.5,
            fontSize: "0.78rem",
            fontWeight: 600,
            height: 32,
            px: 1.25,
          }}
        >
          All
        </Button>
      )}

      <Breadcrumbs
        separator={<NavigateNextRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />}
        aria-label="Archive navigation breadcrumb"
        sx={{
          "& .MuiBreadcrumbs-li": { display: "flex", alignItems: "center", minWidth: 0 },
        }}
      >
        {breadcrumbTrail.map((crumb, idx) => {
          const isLast = idx === breadcrumbTrail.length - 1;

          if (isLast) {
            return (
              <Typography
                key={crumb.id}
                variant="subtitle2"
                noWrap
                aria-current="page"
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 0.5,
                  fontWeight: 700,
                  fontSize: "0.92rem",
                  color: "text.primary",
                  maxWidth: { xs: 170, sm: 280 },
                }}
              >
                {idx === 0 && <HomeRoundedIcon sx={{ fontSize: 17, color: "inherit", flexShrink: 0 }} />}
                <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                  {crumb.label}
                </Box>
              </Typography>
            );
          }

          return (
            <Box
              key={crumb.id}
              component="button"
              type="button"
              onClick={onNavigateRoot}
              sx={{
                all: "unset",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                px: 0.5,
                py: 0.25,
                borderRadius: 1,
                fontWeight: 500,
                fontSize: "0.86rem",
                color: "text.secondary",
                "&:hover": { color: "primary.main", textDecoration: "underline" },
                "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 1 },
              }}
            >
              {idx === 0 && <HomeRoundedIcon sx={{ fontSize: 17, color: "inherit" }} />}
              {crumb.label}
            </Box>
          );
        })}
      </Breadcrumbs>

      <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, whiteSpace: "nowrap" }}>
        • {fileCount === totalCount ? `${fileCount}` : `${fileCount} of ${totalCount}`}{" "}
        {totalCount === 1 ? "record" : "records"}
      </Typography>
    </Box>
  );
}
