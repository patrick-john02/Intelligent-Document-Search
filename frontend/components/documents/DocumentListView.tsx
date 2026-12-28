"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Divider from "@mui/material/Divider";
import Avatar from "@mui/material/Avatar";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import CircularProgress from "@mui/material/CircularProgress";
import { alpha } from "@mui/material/styles";

import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import { ArchiveDocument } from "./types";
import {
  formatOrderNo,
  getClearanceChipColor,
  getFileTypeBadge,
  getInitials,
} from "./documentsUtils";

interface DocumentListViewProps {
  documents: ArchiveDocument[];
  selectedDocId?: string | number;
  mutatingDocIds?: Set<string | number>;
  onSelect: (doc: ArchiveDocument) => void;
  onOpenPreview: (doc: ArchiveDocument) => void;
  onAskAi: (doc: ArchiveDocument) => void;
  onContextMenu: (event: React.MouseEvent<HTMLElement>, doc: ArchiveDocument) => void;
}

export default function DocumentListView({
  documents,
  selectedDocId,
  mutatingDocIds,
  onSelect,
  onOpenPreview,
  onAskAi,
  onContextMenu,
}: DocumentListViewProps) {
  return (
    <Paper
      variant="outlined"
      role="grid"
      aria-label="Document records list"
      sx={{
        borderRadius: 2,
        borderColor: "divider",
        bgcolor: "background.paper",
        overflow: "hidden",
      }}
    >
      <Box
        role="row"
        sx={{
          display: "flex",
          alignItems: "center",
          px: { xs: 1.5, sm: 2 },
          py: 1.15,
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: (theme) => alpha(theme.palette.text.primary, 0.02),
          fontWeight: 700,
          fontSize: "0.76rem",
          color: "text.secondary",
          textTransform: "uppercase",
          letterSpacing: "0.03em",
        }}
      >
        <Box role="columnheader" sx={{ flex: { xs: 1, md: 4 }, minWidth: 0 }}>
          Name
        </Box>
        <Box role="columnheader" sx={{ flex: { xs: 0, md: 2 }, display: { xs: "none", md: "block" } }}>
          Category / Location
        </Box>
        <Box role="columnheader" sx={{ flex: { xs: 0, lg: 1.8 }, display: { xs: "none", lg: "block" } }}>
          Uploaded By
        </Box>
        <Box role="columnheader" sx={{ width: 96, display: { xs: "none", sm: "block" }, textAlign: "right" }}>
          Added
        </Box>
        <Box role="columnheader" sx={{ width: 76, display: { xs: "none", sm: "block" }, textAlign: "right" }}>
          Size
        </Box>
        <Box role="columnheader" sx={{ width: { xs: 76, sm: 108 }, textAlign: "right" }}>
          <Box component="span" sx={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
            Actions
          </Box>
        </Box>
      </Box>

      <Stack divider={<Divider />}>
        {documents.map((doc) => {
          const isSelected = selectedDocId === doc.id;
          const isMutating = Boolean(mutatingDocIds?.has(doc.id));
          const typeBadge = getFileTypeBadge(doc.fileType, doc.fileExtension);
          const displayOrderNo = formatOrderNo(doc.orderNo);

          const subtitleParts = [
            displayOrderNo,
            typeBadge.label,
            doc.status === "Processing" ? "Processing" : doc.status === "Failed" ? "Failed" : "",
            doc.isDeleted ? "In Vault" : "",
          ].filter(Boolean);

          const mobileExtraParts = [doc.ingestedDate, doc.fileSize].filter(Boolean);

          return (
            <Box
              key={doc.id}
              role="row"
              tabIndex={0}
              aria-selected={isSelected}
              aria-busy={isMutating || undefined}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(doc);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenPreview(doc);
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === " ") {
                  e.preventDefault();
                  onSelect(doc);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  onOpenPreview(doc);
                }
              }}
              sx={{
                display: "flex",
                alignItems: "center",
                px: { xs: 1.5, sm: 2 },
                py: 1.15,
                cursor: "pointer",
                opacity: isMutating ? 0.55 : 1,
                bgcolor: isSelected ? "action.selected" : "transparent",
                transition: "background-color 0.1s ease, opacity 0.15s ease",
                "&:hover": {
                  bgcolor: isSelected ? "action.selected" : "action.hover",
                },
                "&:focus-visible": {
                  outline: "2px solid",
                  outlineColor: "primary.main",
                  outlineOffset: -2,
                },
              }}
            >
              <Box
                role="gridcell"
                sx={{ flex: { xs: 1, md: 4 }, minWidth: 0, display: "flex", alignItems: "center", gap: 1.25, pr: 1 }}
              >
                <Box
                  aria-hidden="true"
                  sx={{
                    p: 0.6,
                    borderRadius: 1,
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
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                    <Tooltip title={doc.title}>
                      <Typography
                        variant="body2"
                        noWrap
                        sx={{
                          fontWeight: 600,
                          fontSize: "0.86rem",
                          color: "text.primary",
                        }}
                      >
                        {doc.title}
                      </Typography>
                    </Tooltip>
                    <Chip
                      label={doc.clearance}
                      size="small"
                      color={getClearanceChipColor(doc.clearance)}
                      variant="outlined"
                      sx={{
                        height: 18,
                        fontSize: "0.64rem",
                        fontWeight: 700,
                        borderRadius: 1,
                        display: { xs: "none", sm: "inline-flex" },
                        flexShrink: 0,
                      }}
                    />
                  </Stack>
                  <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontSize: "0.72rem", display: "block" }}>
                    {subtitleParts.join(" · ")}
                    <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
                      {mobileExtraParts.length > 0 ? ` · ${mobileExtraParts.join(" · ")}` : ""}
                    </Box>
                  </Typography>
                </Box>
              </Box>

              <Box role="gridcell" sx={{ flex: { xs: 0, md: 2 }, display: { xs: "none", md: "block" }, minWidth: 0, pr: 1 }}>
                <Typography variant="caption" noWrap sx={{ fontWeight: 600, color: "text.primary", display: "block" }}>
                  {doc.category}
                </Typography>
                {doc.shelfLocation && (
                  <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontSize: "0.7rem", display: "block" }}>
                    {doc.shelfLocation}
                  </Typography>
                )}
              </Box>

              <Box role="gridcell" sx={{ flex: { xs: 0, lg: 1.8 }, display: { xs: "none", lg: "flex" }, alignItems: "center", gap: 1, minWidth: 0 }}>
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
                <Typography variant="caption" noWrap sx={{ fontWeight: 600, color: "text.primary" }}>
                  {doc.uploadedBy?.name || "Records Officer"}
                </Typography>
              </Box>

              <Box role="gridcell" sx={{ width: 96, display: { xs: "none", sm: "block" }, textAlign: "right" }}>
                <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.75rem" }}>
                  {doc.ingestedDate}
                </Typography>
              </Box>

              <Box role="gridcell" sx={{ width: 76, display: { xs: "none", sm: "block" }, textAlign: "right" }}>
                <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, fontSize: "0.75rem" }}>
                  {doc.fileSize}
                </Typography>
              </Box>

              <Box
                role="gridcell"
                sx={{
                  width: { xs: 76, sm: 108 },
                  display: "flex",
                  justifyContent: "flex-end",
                  alignItems: "center",
                  gap: 0.25,
                  flexShrink: 0,
                }}
              >
                <Tooltip title="Preview document">
                  <IconButton
                    size="small"
                    aria-label={`Preview ${doc.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenPreview(doc);
                    }}
                    sx={{ color: "text.secondary", minWidth: 32, minHeight: 32 }}
                  >
                    <VisibilityOutlinedIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Tooltip>

                <Tooltip title="Ask Mayumi AI">
                  <IconButton
                    size="small"
                    aria-label={`Ask Mayumi about ${doc.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAskAi(doc);
                    }}
                    sx={{
                      color: "text.secondary",
                      minWidth: 32,
                      minHeight: 32,
                      display: { xs: "none", sm: "inline-flex" },
                    }}
                  >
                    <AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>

                {isMutating ? (
                  <CircularProgress size={16} sx={{ mx: 0.75 }} />
                ) : (
                  <IconButton
                    size="small"
                    aria-label={`Actions for ${doc.title}`}
                    onClick={(e) => onContextMenu(e, doc)}
                    sx={{ color: "text.secondary", minWidth: 32, minHeight: 32 }}
                  >
                    <MoreVertRoundedIcon sx={{ fontSize: 18 }} />
                  </IconButton>
                )}
              </Box>
            </Box>
          );
        })}
      </Stack>
    </Paper>
  );
}
