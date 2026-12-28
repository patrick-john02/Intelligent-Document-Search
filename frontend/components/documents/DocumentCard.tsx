"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Avatar from "@mui/material/Avatar";
import Tooltip from "@mui/material/Tooltip";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import { alpha } from "@mui/material/styles";

import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import { ArchiveDocument } from "./types";
import {
  formatOrderNo,
  getClearanceChipColor,
  getFileTypeBadge,
  getInitials,
} from "./documentsUtils";

interface DocumentCardProps {
  document: ArchiveDocument;
  isSelected: boolean;
  isMutating?: boolean;
  onSelect: () => void;
  onOpenPreview: () => void;
  onContextMenu: (event: React.MouseEvent<HTMLElement>, doc: ArchiveDocument) => void;
}

export default function DocumentCard({
  document: doc,
  isSelected,
  isMutating = false,
  onSelect,
  onOpenPreview,
  onContextMenu,
}: DocumentCardProps) {
  const typeBadge = getFileTypeBadge(doc.fileType, doc.fileExtension);
  const displayOrderNo = formatOrderNo(doc.orderNo);

  return (
    <Paper
      variant="outlined"
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      aria-label={`${doc.title}${displayOrderNo ? `, Order ${displayOrderNo}` : ""}, ${doc.clearance} clearance`}
      aria-busy={isMutating || undefined}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpenPreview();
      }}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === " ") {
          e.preventDefault();
          onSelect();
        } else if (e.key === "Enter") {
          e.preventDefault();
          onOpenPreview();
        }
      }}
      sx={{
        p: 2,
        borderRadius: 2,
        cursor: "pointer",
        bgcolor: isSelected ? "action.selected" : "background.paper",
        borderColor: isSelected ? "primary.main" : "divider",
        borderWidth: isSelected ? 2 : 1,
        opacity: isMutating ? 0.55 : 1,
        transition: "border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        gap: 1.5,
        minHeight: 172,
        "@media (prefers-reduced-motion: reduce)": {
          transition: "none",
        },
        "&:hover": {
          borderColor: "primary.main",
          boxShadow: (theme) =>
            theme.palette.mode === "dark"
              ? "0 4px 18px rgba(0,0,0,0.3)"
              : "0 4px 14px rgba(0,0,0,0.06)",
        },
        "&:focus-visible": {
          outline: "2px solid",
          outlineColor: "primary.main",
          outlineOffset: 2,
        },
      }}
    >
      <Box>
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25, mb: 1.25 }}>
          <Box
            aria-hidden="true"
            sx={{
              p: 0.85,
              borderRadius: 1.25,
              bgcolor: (theme) => alpha(theme.palette[typeBadge.paletteKey].main, 0.1),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {typeBadge.icon}
          </Box>

          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Tooltip title={doc.title}>
              <Typography
                variant="subtitle2"
                sx={{
                  fontWeight: 700,
                  fontSize: "0.88rem",
                  lineHeight: 1.3,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                  color: "text.primary",
                  mb: 0.25,
                }}
              >
                {doc.title}
              </Typography>
            </Tooltip>
            <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontWeight: 600, display: "block" }}>
              {displayOrderNo ? `${displayOrderNo} · ${typeBadge.label}` : typeBadge.label}
            </Typography>
          </Box>

          <Stack direction="row" spacing={0.25} sx={{ alignItems: "center", flexShrink: 0 }}>
            <Tooltip title="Preview document">
              <IconButton
                size="small"
                aria-label={`Preview ${doc.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenPreview();
                }}
                sx={{ color: "text.secondary", minWidth: 30, minHeight: 30 }}
              >
                <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Tooltip>

            {isMutating ? (
              <CircularProgress size={16} sx={{ mx: 0.75 }} />
            ) : (
              <IconButton
                size="small"
                aria-label={`Actions for ${doc.title}`}
                onClick={(e) => onContextMenu(e, doc)}
                sx={{ color: "text.secondary", minWidth: 30, minHeight: 30 }}
              >
                <MoreVertRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            )}
          </Stack>
        </Box>

        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap", mb: doc.shelfLocation ? 1 : 0 }}>
          {doc.category && (
            <Chip
              label={doc.category}
              size="small"
              variant="outlined"
              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 600, borderRadius: 1 }}
            />
          )}
          <Chip
            label={doc.clearance}
            size="small"
            color={getClearanceChipColor(doc.clearance)}
            variant="outlined"
            sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
          />
          {doc.status === "Processing" && (
            <Chip
              label="Processing"
              size="small"
              color="info"
              variant="outlined"
              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
            />
          )}
          {doc.status === "Failed" && (
            <Chip
              label="Failed"
              size="small"
              color="error"
              variant="outlined"
              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
            />
          )}
          {doc.isDeleted && (
            <Chip
              label="In Vault"
              size="small"
              color="warning"
              variant="outlined"
              sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
            />
          )}
        </Stack>

        {doc.shelfLocation && (
          <Typography
            variant="caption"
            noWrap
            sx={{
              color: "text.secondary",
              fontSize: "0.72rem",
              display: "flex",
              alignItems: "center",
              gap: 0.5,
            }}
          >
            <PlaceOutlinedIcon sx={{ fontSize: 14, flexShrink: 0 }} />
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {doc.shelfLocation}
            </Box>
          </Typography>
        )}
      </Box>

      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          pt: 1,
          borderTop: "1px solid",
          borderColor: "divider",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
          <Avatar
            sx={{
              width: 22,
              height: 22,
              fontSize: "0.62rem",
              fontWeight: 700,
              bgcolor: "primary.main",
              color: "primary.contrastText",
            }}
          >
            {getInitials(doc.uploadedBy?.name)}
          </Avatar>
          <Typography
            variant="caption"
            noWrap
            sx={{
              color: "text.secondary",
              fontWeight: 600,
              fontSize: "0.74rem",
            }}
          >
            {doc.uploadedBy?.name || "Records Officer"}
          </Typography>
        </Box>

        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontSize: "0.72rem",
            fontWeight: 600,
            flexShrink: 0,
          }}
        >
          {doc.ingestedDate ? `${doc.ingestedDate} · ${doc.fileSize}` : doc.fileSize}
        </Typography>
      </Box>
    </Paper>
  );
}
