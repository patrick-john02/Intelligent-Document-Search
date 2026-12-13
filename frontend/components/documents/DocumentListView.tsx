"use client";

import React, { useState } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Divider from "@mui/material/Divider";
import Avatar from "@mui/material/Avatar";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import CircularProgress from "@mui/material/CircularProgress";
import { alpha } from "@mui/material/styles";

import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";

import { ArchiveDocument } from "./types";
import { DOCUMENT_DRAG_MIME, formatOrderNo, getFileTypeBadge, getInitials } from "./documentsUtils";

interface DocumentListViewProps {
  documents: ArchiveDocument[];
  selectedDocId?: string | number;
  mutatingDocIds?: Set<string | number>;
  canDrag?: boolean;
  onSelect: (doc: ArchiveDocument) => void;
  onDoubleClick: (doc: ArchiveDocument) => void;
  onAskAi: (doc: ArchiveDocument) => void;
  onContextMenu: (event: React.MouseEvent<HTMLElement>, doc: ArchiveDocument) => void;
}

export default function DocumentListView({
  documents,
  selectedDocId,
  mutatingDocIds,
  canDrag = true,
  onSelect,
  onDoubleClick,
  onAskAi,
  onContextMenu,
}: DocumentListViewProps) {
  const [draggingId, setDraggingId] = useState<string | number | null>(null);
  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: 2,
        borderColor: "divider",
        bgcolor: "background.paper",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          px: 2,
          py: 1.25,
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: (theme) => alpha(theme.palette.text.primary, 0.02),
          fontWeight: 700,
          fontSize: "0.78rem",
          color: "text.secondary",
          textTransform: "uppercase",
          letterSpacing: "0.03em",
        }}
      >
        <Box sx={{ flex: { xs: 3, md: 4 }, minWidth: 0 }}>Name</Box>
        <Box sx={{ flex: { xs: 0, md: 2 }, display: { xs: "none", md: "block" } }}>Category / Location</Box>
        <Box sx={{ flex: { xs: 0, lg: 2 }, display: { xs: "none", lg: "block" } }}>Uploaded By</Box>
        <Box sx={{ flex: { xs: 1.5, sm: 1.5 }, textAlign: "right" }}>Added</Box>
        <Box sx={{ flex: { xs: 1, sm: 1 }, textAlign: "right" }}>Size</Box>
        <Box sx={{ width: 76, textAlign: "right" }} />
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

          const draggable = canDrag && !isMutating;

          return (
            <Box
              key={doc.id}
              draggable={draggable}
              onDragStart={(e) => {
                if (!draggable) return;
                e.dataTransfer.setData(DOCUMENT_DRAG_MIME, String(doc.id));
                e.dataTransfer.setData("text/plain", doc.title);
                e.dataTransfer.effectAllowed = "move";
                setDraggingId(doc.id);
              }}
              onDragEnd={() => setDraggingId(null)}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(doc);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onDoubleClick(doc);
              }}
              aria-busy={isMutating || undefined}
              sx={{
                display: "flex",
                alignItems: "center",
                px: 2,
                py: 1.25,
                cursor: draggable ? "grab" : "pointer",
                opacity: isMutating || draggingId === doc.id ? 0.55 : 1,
                bgcolor: isSelected ? "action.selected" : "transparent",
                transition: "background-color 0.1s ease, opacity 0.15s ease",
                "&:hover": {
                  bgcolor: isSelected ? "action.selected" : "action.hover",
                },
              }}
            >
              <Box sx={{ flex: { xs: 3, md: 4 }, minWidth: 0, display: "flex", alignItems: "center", gap: 1.5 }}>
                <Box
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
                  <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontSize: "0.72rem", display: "block" }}>
                    {subtitleParts.join(" · ")}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ flex: { xs: 0, md: 2 }, display: { xs: "none", md: "block" }, minWidth: 0, pr: 1 }}>
                <Typography variant="caption" noWrap sx={{ fontWeight: 600, color: "text.primary", display: "block" }}>
                  {doc.category}
                </Typography>
                {doc.shelfLocation && (
                  <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontSize: "0.7rem", display: "block" }}>
                    {doc.shelfLocation}
                  </Typography>
                )}
              </Box>

              <Box sx={{ flex: { xs: 0, lg: 2 }, display: { xs: "none", lg: "flex" }, alignItems: "center", gap: 1, minWidth: 0 }}>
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
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" noWrap sx={{ fontWeight: 600, color: "text.primary", display: "block" }}>
                    {doc.uploadedBy?.name || "Records Officer"}
                  </Typography>
                </Box>
              </Box>

              <Box sx={{ flex: { xs: 1.5, sm: 1.5 }, textAlign: "right" }}>
                <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.75rem" }}>
                  {doc.ingestedDate}
                </Typography>
              </Box>

              <Box sx={{ flex: { xs: 1, sm: 1 }, textAlign: "right" }}>
                <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, fontSize: "0.75rem" }}>
                  {doc.fileSize}
                </Typography>
              </Box>

              <Box sx={{ width: 76, display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 0.5 }}>
                <Tooltip title="Ask Mayumi AI">
                  <IconButton
                    size="small"
                    aria-label={`Ask Mayumi about ${doc.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAskAi(doc);
                    }}
                    sx={{ p: 0.5, color: "text.secondary" }}
                  >
                    <AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>

                {isMutating ? (
                  <CircularProgress size={16} sx={{ mx: 0.5 }} />
                ) : (
                  <IconButton
                    size="small"
                    aria-label={`Actions for ${doc.title}`}
                    onClick={(e) => onContextMenu(e, doc)}
                    sx={{ p: 0.5, color: "text.secondary" }}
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
