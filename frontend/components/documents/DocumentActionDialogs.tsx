"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import FolderRoundedIcon from "@mui/icons-material/FolderRounded";
import HomeRoundedIcon from "@mui/icons-material/HomeRounded";

import { ArchiveDocument, ArchiveFolder } from "./types";
import { formatOrderNo } from "./documentsUtils";

export interface DeleteDocumentDialogProps {
  document: ArchiveDocument | null;
  isDeleting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (doc: ArchiveDocument) => void;
}

export function DeleteDocumentDialog({
  document: doc,
  isDeleting,
  error,
  onClose,
  onConfirm,
}: DeleteDocumentDialogProps) {
  const displayOrderNo = formatOrderNo(doc?.orderNo);

  return (
    <Dialog
      open={Boolean(doc)}
      onClose={isDeleting ? undefined : onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby="delete-document-dialog-title"
      slotProps={{ paper: { sx: { borderRadius: 2 } } }}
    >
      <DialogTitle id="delete-document-dialog-title" sx={{ pb: 0.75, fontWeight: 700, fontSize: "1.05rem" }}>
        Move Record to Retention Vault?
      </DialogTitle>

      <DialogContent sx={{ pt: 1 }}>
        <Stack spacing={1.5}>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            This record will be removed from the active archive and moved to the Retention Vault. You can restore it later.
          </Typography>

          {doc && (
            <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 1.5, bgcolor: "action.hover" }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: "text.primary", lineHeight: 1.3 }}>
                {doc.title}
              </Typography>
              <Box sx={{ mt: 0.5 }}>
                {displayOrderNo && (
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    Order No.: {displayOrderNo}
                  </Typography>
                )}
                {doc.shelfLocation && (
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    Location: {doc.shelfLocation}
                  </Typography>
                )}
              </Box>
            </Paper>
          )}

          {error && (
            <Alert severity="error" sx={{ fontSize: "0.78rem" }}>
              {error}
            </Alert>
          )}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button
          size="small"
          onClick={onClose}
          disabled={isDeleting}
          sx={{ color: "text.secondary" }}
        >
          Cancel
        </Button>
        <Button
          size="small"
          color="error"
          variant="contained"
          disabled={isDeleting || !doc}
          onClick={() => doc && onConfirm(doc)}
          startIcon={isDeleting ? <CircularProgress size={14} color="inherit" /> : undefined}
        >
          {isDeleting ? "Moving…" : "Move to Vault"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export interface MoveDocumentDialogProps {
  document: ArchiveDocument | null;
  folders: ArchiveFolder[];
  onClose: () => void;
  onMove: (docId: ArchiveDocument["id"], targetFolderId: string | null) => void;
}

export function MoveDocumentDialog({
  document: doc,
  folders,
  onClose,
  onMove,
}: MoveDocumentDialogProps) {
  const activeFolders = folders.filter((f) => !f.isDeleted);
  const currentFolderId = doc?.folderId ?? null;

  return (
    <Dialog
      open={Boolean(doc)}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby="move-document-dialog-title"
      slotProps={{ paper: { sx: { borderRadius: 2 } } }}
    >
      <DialogTitle id="move-document-dialog-title" sx={{ pb: 0.75, fontWeight: 700, fontSize: "1.05rem" }}>
        Move to Folder
      </DialogTitle>

      <DialogContent sx={{ pt: 1 }}>
        <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 1.5 }}>
          Select a destination for <strong>{doc?.title}</strong>
        </Typography>

        <Paper variant="outlined" sx={{ borderRadius: 1.5, maxHeight: 260, overflowY: "auto" }}>
          <List dense disablePadding>
            <ListItemButton
              selected={currentFolderId === null}
              disabled={currentFolderId === null}
              onClick={() => {
                if (!doc) return;
                onMove(doc.id, null);
                onClose();
              }}
            >
              <ListItemIcon sx={{ minWidth: 32 }}>
                <HomeRoundedIcon sx={{ fontSize: 18 }} />
              </ListItemIcon>
              <ListItemText primary="Home (Archive Root)" />
            </ListItemButton>

            {activeFolders.map((folder) => {
              const isCurrent = currentFolderId === folder.id;
              return (
                <ListItemButton
                  key={folder.id}
                  selected={isCurrent}
                  disabled={isCurrent}
                  onClick={() => {
                    if (!doc) return;
                    onMove(doc.id, folder.id);
                    onClose();
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 32, color: folder.color || "warning.main" }}>
                    <FolderRoundedIcon sx={{ fontSize: 18 }} />
                  </ListItemIcon>
                  <ListItemText
                    primary={folder.name}
                    secondary={isCurrent ? "Current location" : undefined}
                  />
                </ListItemButton>
              );
            })}
          </List>
        </Paper>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button size="small" onClick={onClose} sx={{ color: "text.secondary" }}>
          Cancel
        </Button>
      </DialogActions>
    </Dialog>
  );
}
