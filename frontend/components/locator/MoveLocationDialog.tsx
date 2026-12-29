"use client";

import React, { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DriveFileMoveOutlinedIcon from "@mui/icons-material/DriveFileMoveOutlined";

import CabinetSelectDropdown from "@/components/documents/CabinetSelectDropdown";
import type { ArchiveDocument } from "@/components/documents/types";
import type { RelocateResult } from "./usePhysicalLocator";

interface MoveLocationDialogProps {
  document: ArchiveDocument | null;
  open: boolean;
  existingCabinets: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSave: (
    doc: ArchiveDocument,
    nextLocation: { cabinet: string; shelf: string; folder: string }
  ) => Promise<RelocateResult>;
}

export default function MoveLocationDialog(props: MoveLocationDialogProps) {
  if (!props.open || !props.document) return null;
  return <MoveLocationDialogInner key={String(props.document.id)} {...props} document={props.document} />;
}

function MoveLocationDialogInner({
  document,
  open,
  existingCabinets,
  isSubmitting,
  onClose,
  onSave,
}: Omit<MoveLocationDialogProps, "document"> & { document: ArchiveDocument }) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));

  const [cabinet, setCabinet] = useState(document.cabinet || existingCabinets[0] || "Cabinet A");
  const [shelf, setShelf] = useState(document.shelf || "Shelf 1");
  const [folder, setFolder] = useState(document.folder || "");
  const [error, setError] = useState<string | null>(null);

  const previewCoordinate = [cabinet, shelf, folder]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" • ");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cabinet.trim()) {
      setError("Please select or enter a storage cabinet.");
      return;
    }
    setError(null);
    const result = await onSave(document, { cabinet, shelf, folder });
    if (result.ok) {
      onClose();
    } else {
      setError(result.error || "Could not update physical shelf location.");
    }
  };

  return (
    <Dialog
      open={open}
      onClose={isSubmitting ? undefined : onClose}
      fullScreen={fullScreen}
      maxWidth="sm"
      fullWidth
      aria-labelledby="move-location-dialog-title"
      slotProps={{
        paper: {
          sx: { borderRadius: fullScreen ? 0 : 2 },
        },
      }}
    >
      <DialogTitle
        id="move-location-dialog-title"
        sx={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: 1.5,
          pb: 1.25,
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
          <DriveFileMoveOutlinedIcon color="primary" sx={{ fontSize: 20, flexShrink: 0 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
              Update Physical Shelf Location
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
              {document.title}
            </Typography>
          </Box>
        </Stack>

        <IconButton
          size="small"
          aria-label="Close update shelf location dialog"
          disabled={isSubmitting}
          onClick={onClose}
        >
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={(e) => void handleSubmit(e)}>
        <DialogContent sx={{ pt: 2.5 }}>
          <Stack spacing={2}>
            {error && (
              <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                {error}
              </Alert>
            )}

            <Box
              sx={{
                p: 1.5,
                borderRadius: 1.5,
                bgcolor: "background.default",
                border: "1px solid",
                borderColor: "divider",
              }}
            >
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Current Recorded Coordinate
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>
                {document.shelfLocation || "Unassigned"}
              </Typography>
            </Box>

            <CabinetSelectDropdown
              cabinet={cabinet}
              onCabinetChange={setCabinet}
              shelf={shelf}
              onShelfChange={setShelf}
              folder={folder}
              onFolderChange={setFolder}
              existingCabinets={existingCabinets}
            />

            <Box
              sx={{
                p: 1.5,
                borderRadius: 1.5,
                bgcolor: "action.hover",
                border: "1px dashed",
                borderColor: "divider",
              }}
            >
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                New Coordinate Preview
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 700, color: "primary.main" }}>
                {previewCoordinate || "—"}
              </Typography>
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions
          sx={{
            px: 3,
            py: 1.75,
            borderTop: "1px solid",
            borderColor: "divider",
          }}
        >
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={isSubmitting}
            onClick={onClose}
            sx={{ borderColor: "divider", color: "text.secondary" }}
          >
            Cancel
          </Button>
          <Button
            size="small"
            type="submit"
            variant="contained"
            disabled={isSubmitting || !cabinet.trim()}
            startIcon={
              isSubmitting ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <DriveFileMoveOutlinedIcon sx={{ fontSize: 16 }} />
              )
            }
          >
            {isSubmitting ? "Saving..." : "Save Location"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
