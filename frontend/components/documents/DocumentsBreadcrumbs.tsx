"use client";

import React, { useState } from "react";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import { alpha } from "@mui/material/styles";
import NavigateNextRoundedIcon from "@mui/icons-material/NavigateNextRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";

import { DOCUMENT_DRAG_MIME } from "./documentsUtils";

interface DocumentsBreadcrumbsProps {
  breadcrumbTrail: { id: string | null; name: string }[];
  currentFolderId: string | null;
  onNavigate: (folderId: string | null) => void;
  onBack: () => void;
  folderCount: number;
  fileCount: number;
  isDeletedMode?: boolean;
  onMoveDocumentToFolder?: (docId: string, targetFolderId: string | null) => void;
}

export default function DocumentsBreadcrumbs({
  breadcrumbTrail,
  currentFolderId,
  onNavigate,
  onBack,
  folderCount,
  fileCount,
  isDeletedMode = false,
  onMoveDocumentToFolder,
}: DocumentsBreadcrumbsProps) {
  const [dragOverCrumbKey, setDragOverCrumbKey] = useState<string | null>(null);

  const canDrop = Boolean(onMoveDocumentToFolder && !isDeletedMode);

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
      {currentFolderId && (
        <Button
          size="small"
          variant="outlined"
          onClick={onBack}
          startIcon={<ArrowBackRoundedIcon sx={{ fontSize: 16 }} />}
          sx={{
            borderRadius: 1.5,
            fontSize: "0.78rem",
            fontWeight: 600,
            height: 32,
            px: 1.25,
          }}
        >
          Back
        </Button>
      )}

      <Breadcrumbs
        separator={<NavigateNextRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />}
        aria-label="archive-breadcrumb"
        sx={{
          "& .MuiBreadcrumbs-li": { display: "flex", alignItems: "center" },
        }}
      >
        {breadcrumbTrail.map((crumb, idx) => {
          const isLast = idx === breadcrumbTrail.length - 1;
          const crumbKey = crumb.id ?? "root";
          const isDropActive = dragOverCrumbKey === crumbKey;

          return (
            <Box
              key={crumbKey}
              component="button"
              type="button"
              onClick={() => onNavigate(crumb.id)}
              onDragOver={(e) => {
                if (!canDrop || !e.dataTransfer.types.includes(DOCUMENT_DRAG_MIME)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverCrumbKey !== crumbKey) setDragOverCrumbKey(crumbKey);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverCrumbKey((prev) => (prev === crumbKey ? null : prev));
                }
              }}
              onDrop={(e) => {
                if (!canDrop || !e.dataTransfer.types.includes(DOCUMENT_DRAG_MIME)) return;
                e.preventDefault();
                e.stopPropagation();
                setDragOverCrumbKey(null);
                const docId = e.dataTransfer.getData(DOCUMENT_DRAG_MIME);
                if (docId) onMoveDocumentToFolder?.(docId, crumb.id);
              }}
              sx={{
                all: "unset",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 0.5,
                px: isDropActive ? 0.75 : 0.25,
                py: 0.25,
                borderRadius: 1,
                fontWeight: isLast ? 700 : 500,
                fontSize: isLast ? "0.95rem" : "0.88rem",
                color: isDropActive ? "primary.main" : isLast ? "text.primary" : "text.secondary",
                bgcolor: isDropActive
                  ? (theme) => alpha(theme.palette.primary.main, 0.12)
                  : "transparent",
                outline: isDropActive ? "1.5px dashed" : "none",
                outlineColor: "primary.main",
                "&:hover": { color: "primary.main", textDecoration: "underline" },
                "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
              }}
            >
              {idx === 0 && <HomeRoundedIcon sx={{ fontSize: 18, color: "inherit" }} />}
              {crumb.name}
            </Box>
          );
        })}
      </Breadcrumbs>

      <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
        • {folderCount} {folderCount === 1 ? "folder" : "folders"},{" "}
        {fileCount} {fileCount === 1 ? "file" : "files"}
      </Typography>
    </Box>
  );
}
