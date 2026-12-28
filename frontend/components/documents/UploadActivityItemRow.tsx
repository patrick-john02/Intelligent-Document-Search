"use client";

import React from "react";
import Link from "next/link";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import ListItem from "@mui/material/ListItem";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import HourglassEmptyRoundedIcon from "@mui/icons-material/HourglassEmptyRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";

import { QueuedFile } from "./useArchivingTask";

export interface UploadActivityItemRowProps {
  item: QueuedFile;
  onNavigateReview?: () => void;
  onRetry?: (fileId: string) => void;
}

type StatusChipConfig = {
  label: string;
  color: "default" | "info" | "success" | "warning" | "error";
  icon: React.ReactElement;
};

function getUploadStatusConfig(item: QueuedFile): StatusChipConfig {
  switch (item.status) {
    case "pending":
      return {
        label: "Queued",
        color: "default",
        icon: <HourglassEmptyRoundedIcon fontSize="small" />,
      };
    case "processing":
      return {
        label: "Uploading",
        color: "info",
        icon: <CircularProgress size={12} color="inherit" aria-hidden="true" />,
      };
    case "completed":
      return {
        label: "Uploaded",
        color: "success",
        icon: <CheckCircleOutlineRoundedIcon fontSize="small" />,
      };
    case "failed":
      return {
        label: "Upload failed",
        color: "error",
        icon: <ErrorOutlineRoundedIcon fontSize="small" />,
      };
  }
}

function getAiStatusConfig(item: QueuedFile): StatusChipConfig | null {
  if (item.status !== "completed" || !item.alon) return null;

  switch (item.alon.state) {
    case "waiting":
      return {
        label: "AI indexing",
        color: "info",
        icon: <CircularProgress size={12} color="inherit" aria-hidden="true" />,
      };
    case "ready":
      return {
        label: item.alon.needsReview ? "Needs review" : "AI ready",
        color: item.alon.needsReview ? "warning" : "success",
        icon: <SmartToyOutlinedIcon fontSize="small" />,
      };
    case "failed":
      return {
        label: "AI review failed",
        color: "error",
        icon: <WarningAmberRoundedIcon fontSize="small" />,
      };
    case "timeout":
      return {
        label: "Processing on server",
        color: "default",
        icon: <ScheduleRoundedIcon fontSize="small" />,
      };
  }
}

export default function UploadActivityItemRow({
  item,
  onNavigateReview,
  onRetry,
}: UploadActivityItemRowProps) {
  const uploadStatus = getUploadStatusConfig(item);
  const aiStatus = getAiStatusConfig(item);

  const proposalId =
    item.alon?.state === "ready" || item.alon?.state === "failed"
      ? item.alon.proposalId
      : undefined;

  const errorDetail =
    item.status === "failed"
      ? item.error ?? "Upload failed"
      : item.alon?.state === "failed"
        ? item.alon.error ?? "AI review failed. You can re-run it in Archive Review."
        : null;

  return (
    <ListItem
      disablePadding
      sx={{
        px: 1.75,
        py: 1.25,
        display: "block",
        borderBottom: "1px solid",
        borderColor: "divider",
        "&:last-of-type": {
          borderBottom: "none",
        },
        bgcolor:
          item.status === "failed"
            ? (theme) => alpha(theme.palette.error.main, 0.04)
            : "transparent",
      }}
    >
      <Stack spacing={0.75}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0, flex: 1 }}>
            <Box
              aria-hidden="true"
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 28,
                height: 28,
                borderRadius: 1,
                flexShrink: 0,
                bgcolor: "action.hover",
                color: item.status === "failed" ? "error.main" : "text.secondary",
              }}
            >
              <CloudUploadOutlinedIcon sx={{ fontSize: 16 }} />
            </Box>

            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Tooltip title={item.name} placement="top-start">
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ fontWeight: 600, color: "text.primary", lineHeight: 1.3 }}
                >
                  {item.name}
                </Typography>
              </Tooltip>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                {item.sizeFormatted}
                {item.versionId ? ` · v#${item.versionId}` : ""}
              </Typography>
            </Box>
          </Stack>

          {item.status === "failed" && onRetry && (
            <Button
              size="small"
              variant="outlined"
              color="error"
              onClick={() => onRetry(item.id)}
              startIcon={<ReplayRoundedIcon sx={{ fontSize: 14 }} />}
              sx={{ py: 0.25, px: 1, fontSize: "0.7rem", flexShrink: 0 }}
            >
              Retry
            </Button>
          )}

          {proposalId !== undefined && (
            <Tooltip title="Open in Archive Review">
              <IconButton
                component={Link}
                href={`/archive-review?proposal=${proposalId}`}
                onClick={onNavigateReview}
                size="small"
                aria-label={`Open Archive Review for ${item.name}`}
                sx={{ color: "text.secondary", flexShrink: 0 }}
              >
                <OpenInNewRoundedIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>

        <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
          <Chip
            size="small"
            variant="outlined"
            color={uploadStatus.color}
            icon={uploadStatus.icon}
            label={uploadStatus.label}
            sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
          />

          {aiStatus && (
            <Chip
              size="small"
              variant="outlined"
              color={aiStatus.color}
              icon={aiStatus.icon}
              label={aiStatus.label}
              sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
            />
          )}

          {item.alon?.state === "ready" && item.alon.documentType && (
            <Typography variant="caption" noWrap sx={{ color: "text.secondary", maxWidth: "100%" }}>
              {item.alon.documentType}
              {item.alon.issueCount > 0 ? ` · ${item.alon.issueCount} issue(s)` : ""}
            </Typography>
          )}
        </Stack>

        {errorDetail && (
          <Typography
            variant="caption"
            role="alert"
            sx={{
              color: "error.main",
              display: "block",
              lineHeight: 1.35,
              wordBreak: "break-word",
            }}
          >
            {errorDetail}
          </Typography>
        )}
      </Stack>
    </ListItem>
  );
}
