"use client";

import React from "react";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";

interface DocumentsEmptyFolderStateProps {
  isDeletedMode?: boolean;
  isFilterActive?: boolean;
  onResetFilters?: () => void;
  onOpenUpload: () => void;
}

export default function DocumentsEmptyFolderState({
  isDeletedMode = false,
  isFilterActive = false,
  onResetFilters,
  onOpenUpload,
}: DocumentsEmptyFolderStateProps) {
  if (isFilterActive) {
    return (
      <Paper
        variant="outlined"
        sx={{
          p: { xs: 4, sm: 6 },
          textAlign: "center",
          borderRadius: 2,
          borderColor: "divider",
          bgcolor: "background.paper",
        }}
      >
        <FilterAltOffRoundedIcon sx={{ fontSize: 48, color: "text.disabled", mb: 1.5 }} />
        <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
          No matching records
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 420, mx: "auto", mb: 2.5 }}>
          No {isDeletedMode ? "Retention Vault " : ""}documents match your current search query or active filters.
        </Typography>

        {onResetFilters && (
          <Button
            variant="outlined"
            size="small"
            onClick={onResetFilters}
            startIcon={<FilterAltOffRoundedIcon />}
            sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600 }}
          >
            Clear All Filters
          </Button>
        )}
      </Paper>
    );
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 4, sm: 6 },
        textAlign: "center",
        borderRadius: 2,
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      {isDeletedMode ? (
        <DeleteSweepOutlinedIcon sx={{ fontSize: 48, color: "text.disabled", mb: 1.5 }} />
      ) : (
        <FolderOutlinedIcon sx={{ fontSize: 48, color: "text.disabled", mb: 1.5 }} />
      )}
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
        {isDeletedMode ? "Retention Vault is empty" : "No archived records yet"}
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 420, mx: "auto", mb: 2.5 }}>
        {isDeletedMode
          ? "There are currently no soft-deleted documents in the Retention Vault."
          : "Upload official documents, directives, or scanned records to begin OCR extraction and archival indexing."}
      </Typography>

      {!isDeletedMode && (
        <Stack direction="row" spacing={1.5} sx={{ justifyContent: "center" }}>
          <Button
            variant="contained"
            size="small"
            onClick={onOpenUpload}
            startIcon={<CloudUploadOutlinedIcon />}
            sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600 }}
          >
            Upload Document
          </Button>
        </Stack>
      )}
    </Paper>
  );
}
