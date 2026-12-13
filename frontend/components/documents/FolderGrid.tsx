"use client";

import React, { useState } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { alpha } from "@mui/material/styles";

import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import CreateNewFolderOutlinedIcon from "@mui/icons-material/CreateNewFolderOutlined";

import { ArchiveFolder } from "./types";
import { DOCUMENT_DRAG_MIME } from "./documentsUtils";

interface FolderGridProps {
  folders: ArchiveFolder[];
  onOpenFolder: (folderId: string) => void;
  onFolderContextMenu: (event: React.MouseEvent<HTMLElement>, folder: ArchiveFolder) => void;
  getFolderItemCount: (folderId: string) => number;
  onNewSubfolder: () => void;
  isDeletedMode?: boolean;
  onDropDocument?: (docId: string, folderId: string) => void;
}

export default function FolderGrid({
  folders,
  onOpenFolder,
  onFolderContextMenu,
  getFolderItemCount,
  onNewSubfolder,
  isDeletedMode = false,
  onDropDocument,
}: FolderGridProps) {
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  if (folders.length === 0) return null;

  const canDrop = Boolean(onDropDocument && !isDeletedMode);

  return (
    <Box sx={{ mb: 3.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            color: isDeletedMode ? "warning.dark" : "text.secondary",
            fontSize: "0.82rem",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            display: "flex",
            alignItems: "center",
            gap: 0.75,
          }}
        >
          <FolderRoundedIcon sx={{ fontSize: 16, color: isDeletedMode ? "warning.main" : "text.secondary" }} />
          Folders ({folders.length})
        </Typography>

        {!isDeletedMode && (
          <Button
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              onNewSubfolder();
            }}
            startIcon={<CreateNewFolderOutlinedIcon sx={{ fontSize: 15 }} />}
            sx={{ fontSize: "0.75rem", fontWeight: 600, color: "primary.main" }}
          >
            New Subfolder
          </Button>
        )}
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(1, 1fr)",
            sm: "repeat(auto-fill, minmax(210px, 1fr))",
          },
          gap: 1.5,
        }}
      >
        {folders.map((folder) => {
          const itemCount = getFolderItemCount(folder.id);
          const isDropTarget = dragOverFolderId === folder.id;

          return (
            <Paper
              key={folder.id}
              variant="outlined"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFolder(folder.id);
              }}
              onDragOver={(e) => {
                if (!canDrop || !e.dataTransfer.types.includes(DOCUMENT_DRAG_MIME)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverFolderId !== folder.id) setDragOverFolderId(folder.id);
              }}
              onDragLeave={(e) => {
                // Ignore leave events firing when the pointer moves onto a child icon or label.
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverFolderId((prev) => (prev === folder.id ? null : prev));
                }
              }}
              onDrop={(e) => {
                if (!canDrop || !e.dataTransfer.types.includes(DOCUMENT_DRAG_MIME)) return;
                e.preventDefault();
                e.stopPropagation();
                setDragOverFolderId(null);
                const docId = e.dataTransfer.getData(DOCUMENT_DRAG_MIME);
                if (docId) onDropDocument?.(docId, folder.id);
              }}
              sx={{
                p: 1.5,
                minHeight: 64,
                boxSizing: "border-box",
                borderRadius: 2,
                cursor: "pointer",
                bgcolor: isDropTarget
                  ? (theme) => alpha(theme.palette.primary.main, 0.08)
                  : "background.paper",
                borderStyle: isDropTarget ? "dashed" : "solid",
                borderWidth: isDropTarget ? 2 : 1,
                borderColor: isDropTarget ? "primary.main" : "divider",
                transition: "border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease",
                display: "flex",
                alignItems: "center",
                gap: 1.25,
                "&:hover": {
                  borderColor: folder.color || "primary.main",
                  bgcolor: (theme) => alpha(folder.color || theme.palette.primary.main, 0.04),
                  boxShadow: (theme) =>
                    theme.palette.mode === "dark"
                      ? "0 4px 14px rgba(0,0,0,0.3)"
                      : "0 4px 12px rgba(0,0,0,0.05)",
                },
              }}
            >
              <Box
                sx={{
                  width: 38,
                  height: 38,
                  borderRadius: 1.5,
                  bgcolor: folder.iconBg || alpha(folder.color || "#F59E0B", 0.12),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <FolderRoundedIcon sx={{ fontSize: 22, color: folder.color || "warning.main" }} />
              </Box>

              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Tooltip title={folder.name}>
                  <Typography
                    variant="body2"
                    noWrap
                    sx={{
                      fontWeight: 700,
                      fontSize: "0.85rem",
                      lineHeight: 1.25,
                      color: "text.primary",
                    }}
                  >
                    {folder.name}
                  </Typography>
                </Tooltip>
                <Typography
                  variant="caption"
                  sx={{
                    color: isDropTarget ? "primary.main" : "text.secondary",
                    fontSize: "0.72rem",
                    fontWeight: isDropTarget ? 700 : 400,
                  }}
                >
                  {isDropTarget
                    ? "Drop to move here"
                    : `${itemCount} ${itemCount === 1 ? "item" : "items"}`}
                </Typography>
              </Box>

              <IconButton
                size="small"
                aria-label={`Actions for folder ${folder.name}`}
                onClick={(e) => onFolderContextMenu(e, folder)}
                sx={{ p: 0.25, color: "text.secondary", flexShrink: 0 }}
              >
                <MoreVertRoundedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Paper>
          );
        })}
      </Box>
    </Box>
  );
}
