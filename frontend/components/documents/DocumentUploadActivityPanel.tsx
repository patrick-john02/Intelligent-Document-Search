"use client";

import React, { useId, useState } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";

import { QueuedFile } from "./useArchivingTask";
import UploadActivityItemRow from "./UploadActivityItemRow";

export interface DocumentUploadActivityPanelProps {
  queuedFiles: QueuedFile[];
  currentStep: string;
  isFinished: boolean;
  isReviewing: boolean;
  onOpenDetails?: () => void;
  onRetryFile?: (fileId: string) => void;
  onDismiss: () => void;
}

export default function DocumentUploadActivityPanel({
  queuedFiles,
  currentStep,
  isFinished,
  isReviewing,
  onOpenDetails,
  onRetryFile,
  onDismiss,
}: DocumentUploadActivityPanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const contentId = useId();

  const totalCount = queuedFiles.length;
  const uploadedCount = queuedFiles.filter((q) => q.status === "completed").length;
  const failedCount = queuedFiles.filter((q) => q.status === "failed").length;
  const processedUploadCount = uploadedCount + failedCount;
  const readyProposalIds = queuedFiles.flatMap((q) =>
    q.alon?.state === "ready" || q.alon?.state === "failed" ? [q.alon.proposalId] : []
  );

  // Real upload ratio (no fabricated AI percentages): determinate during file transfer,
  // indeterminate while background OCR/indexing/AI review runs on the server.
  const uploadPercent =
    totalCount > 0 ? Math.round((processedUploadCount / totalCount) * 100) : 0;

  const hasFailures = failedCount > 0;
  const allFailed = totalCount > 0 && failedCount === totalCount;

  const headerTitle = !isFinished
    ? `Uploading ${Math.min(processedUploadCount + 1, totalCount)} of ${totalCount}`
    : allFailed
      ? "Upload failed"
      : isReviewing
        ? "Uploaded — AI processing"
        : hasFailures
          ? "Completed with errors"
          : "Upload activity complete";

  const statusTone: "info" | "success" | "warning" | "error" = !isFinished
    ? "info"
    : allFailed
      ? "error"
      : hasFailures
        ? "warning"
        : isReviewing
          ? "info"
          : "success";

  const reviewHref =
    readyProposalIds.length === 1
      ? `/archive-review?proposal=${readyProposalIds[0]}`
      : "/archive-review";

  const canDismiss = isFinished;

  return (
    <Paper
      component="section"
      aria-label="Document upload activity"
      elevation={6}
      variant="elevation"
      sx={{
        position: "fixed",
        bottom: { xs: 12, sm: 20 },
        right: { xs: 12, sm: 24 },
        left: { xs: 12, sm: "auto" },
        width: { xs: "auto", sm: 400 },
        maxWidth: { xs: "none", sm: "calc(100vw - 32px)" },
        zIndex: (theme) => theme.zIndex.snackbar,
        borderRadius: 2,
        overflow: "hidden",
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        "@media (prefers-reduced-motion: reduce)": {
          transition: "none",
        },
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 1.75,
          py: 1.25,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          bgcolor: "background.default",
          borderBottom: isExpanded ? "1px solid" : "none",
          borderColor: "divider",
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0, flex: 1 }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 30,
              height: 30,
              borderRadius: 1.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: `${statusTone}.main`,
              color: `${statusTone}.main`,
            }}
          >
            {!isFinished ? (
              <CloudUploadOutlinedIcon sx={{ fontSize: 17 }} />
            ) : allFailed ? (
              <ErrorOutlineRoundedIcon sx={{ fontSize: 17 }} />
            ) : isReviewing ? (
              <SmartToyOutlinedIcon sx={{ fontSize: 17 }} />
            ) : (
              <CheckCircleOutlineRoundedIcon sx={{ fontSize: 17 }} />
            )}
          </Box>

          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography
              variant="subtitle2"
              noWrap
              sx={{ fontWeight: 700, color: "text.primary", lineHeight: 1.25 }}
            >
              {headerTitle}
            </Typography>
            <Typography
              variant="caption"
              noWrap
              role="status"
              aria-live="polite"
              sx={{ color: "text.secondary", display: "block" }}
            >
              {currentStep}
            </Typography>
          </Box>
        </Stack>

        <Stack direction="row" spacing={0.25} sx={{ alignItems: "center", flexShrink: 0 }}>
          {onOpenDetails && (
            <Tooltip title="Open pipeline modal">
              <IconButton
                size="small"
                onClick={onOpenDetails}
                aria-label="Open pipeline details modal"
                sx={{ color: "text.secondary" }}
              >
                <OpenInFullRoundedIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          )}

          <Tooltip title={isExpanded ? "Collapse activity list" : "Expand activity list"}>
            <IconButton
              size="small"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              aria-controls={contentId}
              aria-label={isExpanded ? "Collapse upload activity" : "Expand upload activity"}
              sx={{ color: "text.secondary" }}
            >
              {isExpanded ? (
                <ExpandMoreRoundedIcon sx={{ fontSize: 18 }} />
              ) : (
                <ExpandLessRoundedIcon sx={{ fontSize: 18 }} />
              )}
            </IconButton>
          </Tooltip>

          {canDismiss && (
            <Tooltip title="Dismiss upload activity">
              <IconButton
                size="small"
                onClick={onDismiss}
                aria-label="Dismiss upload activity"
                sx={{ color: "text.secondary" }}
              >
                <CloseRoundedIcon sx={{ fontSize: 17 }} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      </Box>

      {/* Progress Indicator: real upload ratio during transfer; indeterminate during server AI processing */}
      {(!isFinished || isReviewing) && (
        <LinearProgress
          variant={!isFinished ? "determinate" : "indeterminate"}
          value={!isFinished ? uploadPercent : undefined}
          color={statusTone}
          aria-label={!isFinished ? "Batch file upload progress" : "Background AI processing in progress"}
          sx={{ height: 3 }}
        />
      )}

      {/* Collapsible Body */}
      <Collapse in={isExpanded} timeout="auto">
        <Box id={contentId}>
          {/* Summary Strip */}
          <Stack
            direction="row"
            spacing={0.75}
            useFlexGap
            sx={{
              px: 1.75,
              py: 1,
              flexWrap: "wrap",
              alignItems: "center",
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <Chip
              size="small"
              variant="outlined"
              color={uploadedCount > 0 ? "success" : "default"}
              label={`${uploadedCount}/${totalCount} uploaded`}
              sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
            />
            {failedCount > 0 && (
              <Chip
                size="small"
                variant="outlined"
                color="error"
                label={`${failedCount} failed`}
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
              />
            )}
            {readyProposalIds.length > 0 && (
              <Chip
                size="small"
                variant="outlined"
                color="info"
                label={`${readyProposalIds.length} ready for review`}
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 600 }}
              />
            )}
          </Stack>

          {/* Partial failure notice */}
          {isFinished && hasFailures && uploadedCount > 0 && (
            <Alert
              severity="warning"
              sx={{
                borderRadius: 0,
                py: 0.5,
                px: 1.75,
                fontSize: "0.75rem",
                borderBottom: "1px solid",
                borderColor: "divider",
              }}
            >
              {uploadedCount} file(s) were preserved; {failedCount} failed to upload.
            </Alert>
          )}

          {/* Individual File Rows */}
          {totalCount === 0 ? (
            <Box sx={{ px: 2, py: 3, textAlign: "center" }}>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                No active uploads.
              </Typography>
            </Box>
          ) : (
            <List
              disablePadding
              aria-label="Uploaded files status list"
              sx={{
                maxHeight: { xs: "40vh", sm: 280 },
                overflowY: "auto",
              }}
            >
              {queuedFiles.map((item) => (
                <UploadActivityItemRow
                  key={item.id}
                  item={item}
                  onNavigateReview={onDismiss}
                  onRetry={onRetryFile}
                />
              ))}
            </List>
          )}

          {/* Footer Actions */}
          {isFinished && (uploadedCount > 0 || readyProposalIds.length > 0) && (
            <>
              <Divider />
              <Stack
                direction="row"
                spacing={1}
                sx={{
                  px: 1.75,
                  py: 1.1,
                  justifyContent: "space-between",
                  alignItems: "center",
                  bgcolor: "background.default",
                }}
              >
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {isReviewing
                    ? "OCR & AI review continue on server."
                    : "Proposals available in Archive Review."}
                </Typography>

                <Button
                  component={Link}
                  href={reviewHref}
                  onClick={onDismiss}
                  variant="contained"
                  size="small"
                  disabled={readyProposalIds.length === 0}
                  sx={{ flexShrink: 0 }}
                >
                  {readyProposalIds.length === 0 ? "Processing…" : "Review"}
                </Button>
              </Stack>
            </>
          )}
        </Box>
      </Collapse>
    </Paper>
  );
}
