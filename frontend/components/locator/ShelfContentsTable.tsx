"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import DriveFileMoveOutlinedIcon from "@mui/icons-material/DriveFileMoveOutlined";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { ArchiveDocument } from "@/components/documents/types";
import { formatOrderNo, getClearanceChipColor } from "@/components/documents/documentsUtils";
import type { LocatorShelfTier } from "./types";

interface ShelfContentsTableProps {
  cabinetLabel: string;
  shelf: LocatorShelfTier;
  highlightedDocId: string | number | null;
  downloadingDocId: string | number | null;
  onPreview: (doc: ArchiveDocument) => void;
  onDownload: (doc: ArchiveDocument) => void;
  onRelocate: (doc: ArchiveDocument) => void;
}

function LocatorClearanceChip({ doc }: { doc: ArchiveDocument }) {
  const icon =
    doc.rawClearance === "public" ? (
      <PublicOutlinedIcon sx={{ fontSize: 13 }} />
    ) : doc.rawClearance === "internal" ? (
      <ShieldOutlinedIcon sx={{ fontSize: 13 }} />
    ) : (
      <LockOutlinedIcon sx={{ fontSize: 13 }} />
    );

  return (
    <Chip
      size="small"
      variant="outlined"
      color={getClearanceChipColor(doc.clearance)}
      icon={icon}
      label={doc.clearance}
      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
    />
  );
}

export default function ShelfContentsTable({
  cabinetLabel,
  shelf,
  highlightedDocId,
  downloadingDocId,
  onPreview,
  onDownload,
  onRelocate,
}: ShelfContentsTableProps) {
  return (
    <Paper
      variant="outlined"
      component="section"
      aria-label={`${cabinetLabel} ${shelf.label} contents`}
      sx={{
        p: { xs: 1.75, sm: 2 },
        borderRadius: 2,
        bgcolor: "background.paper",
        borderColor: "divider",
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 800, wordBreak: "break-word" }}>
            {cabinetLabel} · {shelf.label} Contents
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
            Clearance-authorized records currently filed at this physical shelf coordinate.
          </Typography>
        </Box>

        <Chip
          label={`${shelf.documents.length} ${shelf.documents.length === 1 ? "Record" : "Records"}`}
          size="small"
          color="primary"
          variant="outlined"
          sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700, borderRadius: 1 }}
        />
      </Box>

      <Divider />

      {shelf.documents.length === 0 ? (
        <Box
          sx={{
            p: 4,
            textAlign: "center",
            border: "1px dashed",
            borderColor: "divider",
            borderRadius: 1.5,
          }}
        >
          <FolderOutlinedIcon sx={{ fontSize: 36, color: "text.disabled", mb: 0.75 }} />
          <Typography variant="body2" sx={{ color: "text.secondary", fontWeight: 600 }}>
            No accessible records assigned to this shelf tier.
          </Typography>
        </Box>
      ) : (
        <Stack spacing={1.25} role="list" aria-label="Documents on selected shelf">
          {shelf.documents.map((doc) => {
            const isHighlighted =
              highlightedDocId !== null && String(highlightedDocId) === String(doc.id);
            const isDownloading =
              downloadingDocId !== null && String(downloadingDocId) === String(doc.id);
            const hasDownloadableVersion = Boolean(doc.currentVersionId);
            const fileBadge = (doc.fileExtension || doc.fileType || "file").toUpperCase();

            return (
              <Paper
                key={doc.id}
                role="listitem"
                variant="outlined"
                sx={{
                  p: { xs: 1.5, sm: 1.75 },
                  borderRadius: 1.5,
                  bgcolor: isHighlighted
                    ? (theme) => alpha(theme.palette.primary.main, 0.05)
                    : "background.default",
                  borderColor: isHighlighted ? "primary.main" : "divider",
                  borderLeft: isHighlighted ? "4px solid" : "1px solid",
                  borderLeftColor: isHighlighted ? "primary.main" : "divider",
                }}
              >
                <Stack spacing={1}>
                  {/* Title & Badges */}
                  <Box
                    sx={{
                      display: "flex",
                      flexDirection: { xs: "column", sm: "row" },
                      justifyContent: "space-between",
                      alignItems: { xs: "flex-start", sm: "flex-start" },
                      gap: 1,
                    }}
                  >
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography
                        variant="subtitle2"
                        sx={{
                          fontWeight: 700,
                          fontSize: "0.88rem",
                          color: "text.primary",
                          wordBreak: "break-word",
                        }}
                      >
                        {doc.title}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{ color: "text.secondary", display: "block", mt: 0.25 }}
                      >
                        {formatOrderNo(doc.orderNo)}
                        {doc.seriesYear ? ` (${doc.seriesYear})` : ""} · {doc.category}
                      </Typography>
                    </Box>

                    <Stack
                      direction="row"
                      spacing={0.75}
                      useFlexGap
                      sx={{ flexWrap: "wrap", alignItems: "center", flexShrink: 0 }}
                    >
                      {isHighlighted && (
                        <Chip
                          size="small"
                          color="primary"
                          icon={<PlaceOutlinedIcon sx={{ fontSize: 13 }} />}
                          label="Located Match"
                          sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
                        />
                      )}
                      <LocatorClearanceChip doc={doc} />
                      <Chip
                        size="small"
                        variant="outlined"
                        icon={<InsertDriveFileOutlinedIcon sx={{ fontSize: 13 }} />}
                        label={`${fileBadge} · ${doc.version}`}
                        sx={{ height: 22, fontSize: "0.68rem", fontWeight: 600, borderRadius: 1 }}
                      />
                    </Stack>
                  </Box>

                  {/* Physical Coordinate & Uploader */}
                  <Stack
                    direction="row"
                    spacing={1.5}
                    useFlexGap
                    sx={{ flexWrap: "wrap", alignItems: "center", color: "text.secondary" }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
                      Binder / Ref: {doc.folder || "Unspecified"}
                    </Typography>
                    <Typography variant="caption" sx={{ fontFamily: "monospace", fontSize: "0.72rem" }}>
                      Coordinate: {doc.shelfLocation || "Unassigned"}
                    </Typography>
                    <Typography variant="caption">
                      Uploaded by {doc.uploadedBy.name}
                      {doc.uploadedBy.office ? ` · ${doc.uploadedBy.office}` : ""}
                    </Typography>
                  </Stack>

                  <Divider />

                  {/* Actions */}
                  <Stack
                    direction="row"
                    spacing={1}
                    useFlexGap
                    sx={{ justifyContent: "flex-end", flexWrap: "wrap" }}
                  >
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={() => onRelocate(doc)}
                      startIcon={<DriveFileMoveOutlinedIcon sx={{ fontSize: 15 }} />}
                      sx={{ borderColor: "divider", color: "text.secondary" }}
                    >
                      Relocate
                    </Button>

                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      disabled={!hasDownloadableVersion || isDownloading}
                      onClick={() => onDownload(doc)}
                      startIcon={
                        isDownloading ? (
                          <CircularProgress size={13} color="inherit" />
                        ) : (
                          <DownloadRoundedIcon sx={{ fontSize: 15 }} />
                        )
                      }
                      sx={{ borderColor: "divider", color: "text.secondary" }}
                    >
                      {isDownloading ? "Downloading..." : "Download"}
                    </Button>

                    <Button
                      size="small"
                      variant="contained"
                      color="primary"
                      onClick={() => onPreview(doc)}
                      startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                    >
                      Preview Digital Copy
                    </Button>
                  </Stack>
                </Stack>
              </Paper>
            );
          })}
        </Stack>
      )}

      {/* Honest Pending Backend API notice for physical check-out custody & barcode scanning */}
      <Alert
        severity="info"
        icon={<ScheduleOutlinedIcon sx={{ fontSize: 18 }} />}
        sx={{
          borderRadius: 1.5,
          borderStyle: "dashed",
          borderWidth: 1,
          borderColor: "divider",
          py: 0.5,
          "& .MuiAlert-message": { fontSize: "0.76rem" },
        }}
      >
        <strong>Physical Check-Out Custody &amp; Barcode Registry (Pending Backend API):</strong>{" "}
        Real-time hardcopy check-out tracking and physical barcode tags will appear here once{" "}
        <code>/api/locator/documents/&#123;id&#125;/checkout</code> is available. Shelf location
        coordinates and digital file previews above are live.
      </Alert>
    </Paper>
  );
}
