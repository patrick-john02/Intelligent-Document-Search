"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import HelpOutlineRoundedIcon from "@mui/icons-material/HelpOutlineRounded";
import HourglassEmptyRoundedIcon from "@mui/icons-material/HourglassEmptyRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { DashboardUploadStatus, MyUploadItem } from "@/lib/dashboardApi";

interface MyUploadsCardProps {
  uploads: MyUploadItem[];
  isLoading: boolean;
  error: string | null;
  hasActiveUploads: boolean;
  previewingDocId: number | null;
  onRefresh: () => void;
  onPreviewDocument: (documentId: number) => void;
}

const STATUS_META: Record<
  DashboardUploadStatus,
  {
    label: string;
    color: "default" | "info" | "success" | "error" | "warning";
    icon: React.ReactElement;
  }
> = {
  queued: {
    label: "Queued",
    color: "default",
    icon: <HourglassEmptyRoundedIcon fontSize="small" />,
  },
  processing: {
    label: "Processing",
    color: "info",
    icon: <SyncRoundedIcon fontSize="small" />,
  },
  indexed: {
    label: "Indexed",
    color: "success",
    icon: <CheckCircleOutlineRoundedIcon fontSize="small" />,
  },
  failed: {
    label: "Failed",
    color: "error",
    icon: <ErrorOutlineRoundedIcon fontSize="small" />,
  },
  unknown: {
    label: "Unknown",
    color: "warning",
    icon: <HelpOutlineRoundedIcon fontSize="small" />,
  },
};

export default function MyUploadsCard({
  uploads,
  isLoading,
  error,
  hasActiveUploads,
  previewingDocId,
  onRefresh,
  onPreviewDocument,
}: MyUploadsCardProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            flexDirection: { xs: "column", sm: "row" },
            gap: 1,
            mb: 2,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                My Recent Uploads
              </Typography>
              {hasActiveUploads && (
                <Chip
                  size="small"
                  color="info"
                  variant="outlined"
                  icon={<CircularProgress size={12} color="inherit" />}
                  label="Auto-updating"
                  sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
                />
              )}
            </Box>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Track ingestion progress separately from file upload completion
            </Typography>
          </Box>

          <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexShrink: 0 }}>
            <Tooltip title="Refresh upload status">
              <IconButton
                onClick={onRefresh}
                size="small"
                aria-label="Refresh upload status"
                sx={{ minWidth: 36, minHeight: 36 }}
              >
                <RefreshRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Button
              component={Link}
              href="/documents"
              size="small"
              variant="outlined"
              sx={{ textTransform: "none", fontWeight: 600, borderRadius: 1.5 }}
            >
              Upload File
            </Button>
          </Stack>
        </Box>

        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2, borderRadius: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={onRefresh}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                Retry
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {isLoading ? (
          <Stack spacing={1.25}>
            {[1, 2, 3].map((item) => (
              <Paper key={item} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Skeleton variant="text" width="55%" height={22} />
                <Skeleton variant="text" width="30%" height={18} />
              </Paper>
            ))}
          </Stack>
        ) : uploads.length === 0 ? (
          <Box
            sx={{
              py: 4,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <CloudUploadOutlinedIcon
              sx={{ fontSize: 34, color: "text.disabled", mb: 1 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              You have not uploaded any documents yet
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 2 }}>
              Documents you submit to the archive will show their indexing status here.
            </Typography>
            <Button
              component={Link}
              href="/documents"
              size="small"
              variant="outlined"
              sx={{ textTransform: "none", borderRadius: 1.5 }}
            >
              Go to Document Archive
            </Button>
          </Box>
        ) : (
          <Stack spacing={1.25}>
            {uploads.map((upload) => {
              const statusMeta = STATUS_META[upload.status] ?? STATUS_META.unknown;
              const isPreviewing = previewingDocId === upload.document_id;

              return (
                <Paper
                  key={upload.version_id}
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "stretch", sm: "center" },
                    gap: 1.25,
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, color: "text.primary", overflowWrap: "anywhere" }}
                    >
                      {upload.file_name}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      Document #{upload.document_id} • Version #{upload.version_id}
                    </Typography>
                  </Box>

                  <Stack
                    direction="row"
                    spacing={1}
                    sx={{
                      alignItems: "center",
                      justifyContent: { xs: "space-between", sm: "flex-end" },
                      flexShrink: 0,
                    }}
                  >
                    <Chip
                      size="small"
                      icon={statusMeta.icon}
                      label={statusMeta.label}
                      color={statusMeta.color}
                      variant={upload.status === "indexed" ? "filled" : "outlined"}
                      sx={{ fontWeight: 700, fontSize: "0.72rem" }}
                    />
                    <Button
                      size="small"
                      variant="text"
                      disabled={isPreviewing}
                      startIcon={
                        isPreviewing ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <VisibilityOutlinedIcon fontSize="small" />
                        )
                      }
                      onClick={() => onPreviewDocument(upload.document_id)}
                      sx={{ textTransform: "none", fontSize: "0.78rem", minHeight: 34 }}
                    >
                      {isPreviewing ? "Opening..." : "Open"}
                    </Button>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
