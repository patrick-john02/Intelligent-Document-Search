"use client";

import React, { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";

import { ArchiveDocument } from "../types";
import {
  canPreviewInline,
  formatFileFormatLabel,
  getFileTypeBadge,
} from "../documentsUtils";
import { downloadDocumentVersion } from "@/lib/documentsApi";

interface DocumentFileViewerProps {
  document: ArchiveDocument;
  zoomLevel: number;
  onDownload: () => void;
}

export default function DocumentFileViewer({
  document,
  zoomLevel,
  onDownload,
}: DocumentFileViewerProps) {
  const ext = (document.fileExtension || "").toLowerCase();
  const isPdf = ext === "pdf";
  const canPreview = canPreviewInline(ext);

  // Key result by versionId so switching documents automatically resets to loading without an extra effect.
  const [result, setResult] = useState<{ versionId: number; url?: string; error?: string } | null>(null);
  const versionId = document.currentVersionId;

  useEffect(() => {
    if (!canPreview || !versionId) return;

    let objectUrl: string | null = null;
    let cancelled = false;

    downloadDocumentVersion(versionId)
      .then((blob) => {
        if (cancelled) return;
        const typed = isPdf ? new Blob([blob], { type: "application/pdf" }) : blob;
        objectUrl = URL.createObjectURL(typed);
        setResult({ versionId, url: objectUrl });
      })
      .catch((err) => {
        if (!cancelled) setResult({ versionId, error: err?.message || "Could not load file" });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [versionId, canPreview, isPdf]);

  const isCurrent = result?.versionId === versionId;
  const url = isCurrent ? result?.url : undefined;
  const error = isCurrent ? result?.error : undefined;
  const loading = !isCurrent;

  if (!canPreview || error) {
    const badge = getFileTypeBadge(document.fileType, document.fileExtension);
    const formatLabel = formatFileFormatLabel(document.fileExtension, document.fileType);

    return (
      <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", p: { xs: 2, sm: 4 } }}>
        <Paper
          variant="outlined"
          sx={{
            p: { xs: 3, sm: 4 },
            maxWidth: 460,
            width: "100%",
            borderRadius: 2.5,
            textAlign: "center",
            bgcolor: "background.paper",
            borderColor: "divider",
          }}
        >
          <Box
            sx={{
              width: 56,
              height: 56,
              borderRadius: 2,
              mx: "auto",
              mb: 2,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              bgcolor: (theme) => alpha(theme.palette[badge.paletteKey].main, 0.12),
            }}
          >
            {badge.icon}
          </Box>

          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: "text.primary", mb: 0.5 }}>
            {error ? "Could not load file preview" : `Inline preview unavailable for .${ext || "this"} files`}
          </Typography>

          <Typography variant="body2" sx={{ color: "text.secondary", mb: 2 }}>
            {error ||
              (ext === "docx" || ext === "doc"
                ? "Word documents cannot be rendered natively in the browser. Download the file to view or edit it in Microsoft Word or a compatible application."
                : "Download the original file to open it in its native application.")}
          </Typography>

          <Stack
            direction="row"
            spacing={0.75}
            useFlexGap
            sx={{ justifyContent: "center", flexWrap: "wrap", mb: 2.5 }}
          >
            <Chip size="small" variant="outlined" label={formatLabel} />
            <Chip size="small" variant="outlined" label={document.fileSize} />
            <Chip size="small" variant="outlined" label={document.version} />
            <Chip
              size="small"
              variant="outlined"
              color={
                document.status === "Indexed"
                  ? "success"
                  : document.status === "Failed"
                    ? "error"
                    : "info"
              }
              label={document.status}
            />
          </Stack>

          <Button
            variant="contained"
            startIcon={<DownloadRoundedIcon />}
            onClick={onDownload}
            fullWidth
          >
            Download {document.fileName || document.title}
          </Button>
        </Paper>
      </Box>
    );
  }

  if (loading || !url) {
    return (
      <Box sx={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isPdf) {
    return (
      <Box
        component="iframe"
        src={url}
        title={document.title}
        sx={{ flex: 1, width: "100%", border: 0, bgcolor: "background.paper" }}
      />
    );
  }

  return (
    <Box sx={{ flex: 1, overflow: "auto", display: "flex", justifyContent: "center", alignItems: "flex-start", p: 3 }}>
      <Box
        component="img"
        src={url}
        alt={document.title}
        sx={{
          width: `${zoomLevel}%`,
          maxWidth: "none",
          height: "auto",
          boxShadow: 6,
          bgcolor: "background.paper",
        }}
      />
    </Box>
  );
}
