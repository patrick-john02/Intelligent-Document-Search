"use client";

import React from "react";
import Link from "next/link";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import Avatar from "@mui/material/Avatar";
import Badge from "@mui/material/Badge";
import CircularProgress from "@mui/material/CircularProgress";
import { alpha } from "@mui/material/styles";

// Icons
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import RemoveRoundedIcon from "@mui/icons-material/RemoveRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import TerminalRoundedIcon from "@mui/icons-material/TerminalRounded";
import VerifiedRoundedIcon from "@mui/icons-material/VerifiedRounded";

import { QueuedFile } from "./useArchivingTask";

interface ArchivingAgentModalProps {
  open: boolean;
  progress: number;
  stepIndex: number;
  currentStep: string;
  steps: string[];
  queuedFiles: QueuedFile[];
  isFinished: boolean;
  isReviewing: boolean;
  onMinimize: () => void;
  onDismiss: () => void;
}

export default function ArchivingAgentModal({
  open,
  progress,
  stepIndex,
  currentStep,
  steps,
  queuedFiles,
  isFinished,
  isReviewing,
  onMinimize,
  onDismiss,
}: ArchivingAgentModalProps) {
  const activeFileName =
    queuedFiles.length === 1 ? queuedFiles[0].name : `${queuedFiles.length} files`;

  type LogLine = { agent: "UPLOAD" | "ALON" | "ERROR"; text: string };
  const visibleLogs: LogLine[] = queuedFiles.flatMap((q): LogLine[] => {
    const lines: LogLine[] = [];
    if (q.status === "processing") lines.push({ agent: "UPLOAD", text: `Uploading ${q.name}…` });
    if (q.status === "failed") lines.push({ agent: "ERROR", text: `${q.name}: ${q.error ?? "upload failed"}` });
    if (q.status === "completed") {
      lines.push({ agent: "UPLOAD", text: `${q.name} uploaded${q.versionId ? ` (version #${q.versionId})` : ""}.` });
      const a = q.alon;
      if (a?.state === "waiting") lines.push({ agent: "ALON", text: `Waiting for OCR and indexing, then reviewing ${q.name}…` });
      if (a?.state === "ready") {
        lines.push({
          agent: "ALON",
          text: `${q.name} → "${a.title}" (${a.documentType}) — ${a.issueCount} issue(s)${a.needsReview ? ", needs your review" : ""}.`,
        });
      }
      if (a?.state === "failed") {
        lines.push({
          agent: "ERROR",
          text: `Alon could not review ${q.name}${a.error ? `: ${a.error}` : ""}. You can re-run it in Archive Review.`,
        });
      }
      if (a?.state === "timeout") {
        lines.push({
          agent: "ALON",
          text: `${q.name} is taking longer than usual. Its proposal will appear in Archive Review.`,
        });
      }
    }
    return lines;
  });

  const readyIds = queuedFiles.flatMap((q) =>
    q.alon?.state === "ready" || q.alon?.state === "failed" ? [q.alon.proposalId] : []
  );
  const reviewHref = readyIds.length === 1 ? `/archive-review?proposal=${readyIds[0]}` : "/archive-review";
  const uploadedCount = queuedFiles.filter((q) => q.status === "completed").length;

  return (
    <Dialog
      open={open}
      onClose={onMinimize}
      maxWidth="sm"
      fullWidth
      aria-labelledby="archiving-agent-modal-title"
      slotProps={{
        paper: {
          sx: {
            borderRadius: 2.5,
            overflow: "hidden",
          },
        },
      }}
    >
      <DialogTitle
        id="archiving-agent-modal-title"
        sx={{
          pb: 1.25,
          pt: 2,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: "background.default",
        }}
      >
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0 }}>
          <Badge
            overlap="circular"
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            variant="dot"
            sx={{
              "& .MuiBadge-badge": {
                bgcolor: isFinished ? "success.main" : "info.main",
                boxShadow: (theme) => `0 0 0 2px ${theme.palette.background.paper}`,
                width: 9,
                height: 9,
                borderRadius: "50%",
              },
            }}
          >
            <Avatar
              src="/alon.png"
              alt="Alon"
              sx={{
                width: 40,
                height: 40,
                bgcolor: "background.paper",
                border: "2px solid",
                borderColor: isFinished ? "success.main" : "info.main",
                "& img": { objectFit: "contain", p: 0.2 },
              }}
            />
          </Badge>

          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2, fontSize: "0.98rem" }}>
                {!isFinished ? "Uploading your records…" : isReviewing ? "Uploaded — Alon is reviewing" : "Ready for review"}
              </Typography>
              <Chip
                label={!isFinished ? "Uploading" : isReviewing ? "Alon working" : "Done"}
                size="small"
                color={isFinished ? "success" : "info"}
                sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Stack>
            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.74rem" }}>
              {!isFinished
                ? "Files are uploaded sequentially."
                : isReviewing
                ? "OCR, indexing, and review continue on the server. You can minimize this."
                : "Proposals are available in Archive Review."}
            </Typography>
          </Box>
        </Stack>

        <Tooltip title="Minimize to background">
          <IconButton
            size="small"
            aria-label="Minimize archiving status modal"
            onClick={onMinimize}
            sx={{
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1.5,
              color: "text.secondary",
            }}
          >
            <RemoveRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </DialogTitle>

      <DialogContent sx={{ py: 2 }}>
        <Stack spacing={2}>
          {/* Real Upload Progress */}
          <Box>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.75 }}>
              <Typography variant="caption" role="status" aria-live="polite" sx={{ fontWeight: 700, color: "text.primary" }}>
                {currentStep}
              </Typography>
              <Chip
                label={`${progress}%`}
                size="small"
                color={isFinished ? "success" : "info"}
                variant="outlined"
                sx={{ height: 20, fontSize: "0.72rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Box>
            <LinearProgress
              variant={!isFinished ? "determinate" : isReviewing ? "indeterminate" : "determinate"}
              value={!isFinished ? progress : isReviewing ? undefined : 100}
              color={isFinished ? "success" : "info"}
              aria-label="Document upload and processing progress"
              sx={{ height: 6, borderRadius: 3 }}
            />
          </Box>

          {/* Batch Summary */}
          <Paper
            variant="outlined"
            sx={{
              p: 1.75,
              borderRadius: 1.5,
              bgcolor: (theme) => alpha(theme.palette.info.main, 0.04),
              borderColor: "divider",
            }}
          >
            <Stack direction="row" spacing={1.75} sx={{ alignItems: "center" }}>
              <Box
                aria-hidden="true"
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: 1.5,
                  bgcolor: "background.paper",
                  border: "1px solid",
                  borderColor: "divider",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {isFinished ? (
                  <CheckCircleRoundedIcon sx={{ fontSize: 24, color: "success.main" }} />
                ) : (
                  <DescriptionOutlinedIcon sx={{ fontSize: 24, color: "info.main" }} />
                )}
              </Box>

              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700, fontSize: "0.86rem" }}>
                  {activeFileName}
                </Typography>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: "center", mt: 0.5, flexWrap: "wrap" }}>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={isFinished ? "success" : "info"}
                    label={isFinished ? `${uploadedCount} of ${queuedFiles.length} uploaded` : "Uploading…"}
                    icon={isFinished ? <VerifiedRoundedIcon sx={{ fontSize: 13 }} /> : undefined}
                    sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700 }}
                  />
                  {readyIds.length > 0 && (
                    <Chip
                      size="small"
                      variant="outlined"
                      label={`${readyIds.length} proposal(s) ready`}
                      sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700 }}
                    />
                  )}
                </Stack>
              </Box>
            </Stack>
          </Paper>

          {/* Real Activity Log */}
          <Paper
            variant="outlined"
            sx={{
              p: 1.5,
              borderRadius: 1.5,
              bgcolor: "background.default",
              fontFamily: "monospace",
              maxHeight: 150,
              overflowY: "auto",
            }}
          >
            <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 1, pb: 0.5, borderBottom: "1px solid", borderColor: "divider" }}>
              <TerminalRoundedIcon sx={{ fontSize: 15, color: "text.secondary" }} />
              <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: "0.05em", color: "text.secondary", fontSize: "0.68rem" }}>
                ACTIVITY LOG
              </Typography>
            </Stack>

            <Stack spacing={0.6}>
              {visibleLogs.map((log, idx) => (
                <Box key={idx} sx={{ display: "flex", gap: 1, fontSize: "0.73rem", lineHeight: 1.45 }}>
                  <Typography
                    component="span"
                    sx={{
                      fontWeight: 700,
                      fontSize: "inherit",
                      color:
                        log.agent === "ALON"
                          ? "info.main"
                          : log.agent === "ERROR"
                          ? "error.main"
                          : "success.main",
                      flexShrink: 0,
                    }}
                  >
                    [{log.agent}]
                  </Typography>
                  <Typography component="span" sx={{ fontSize: "inherit", color: "text.primary" }}>
                    {log.text}
                  </Typography>
                </Box>
              ))}
              {(!isFinished || isReviewing) && (
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, pt: 0.25 }}>
                  <CircularProgress size={11} color="info" />
                  <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.7rem", fontStyle: "italic" }}>
                    {!isFinished ? "Uploading…" : "Checking for Alon's proposals…"}
                  </Typography>
                </Box>
              )}
            </Stack>
          </Paper>

          {/* Stepper Checklist */}
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 1.5 }}>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "text.secondary",
                display: "block",
                mb: 1,
                fontSize: "0.7rem",
              }}
            >
              Stages
            </Typography>

            <Stack spacing={0.85}>
              {steps.map((st, i) => {
                const isStepDone = stepIndex > i;
                const isStepActive = stepIndex === i;

                return (
                  <Stack
                    key={st}
                    direction="row"
                    spacing={1.25}
                    sx={{ alignItems: "center", opacity: isStepDone || isStepActive ? 1 : 0.45 }}
                  >
                    {isStepDone ? (
                      <CheckCircleRoundedIcon sx={{ fontSize: 16, color: "success.main" }} />
                    ) : isStepActive ? (
                      <CircularProgress size={14} thickness={5} color="info" />
                    ) : (
                      <Box
                        sx={{
                          width: 14,
                          height: 14,
                          borderRadius: "50%",
                          border: "2px solid",
                          borderColor: "divider",
                        }}
                      />
                    )}
                    <Typography
                      variant="body2"
                      sx={{
                        fontSize: "0.8rem",
                        fontWeight: isStepActive ? 700 : 500,
                        color: isStepActive ? "text.primary" : "text.secondary",
                      }}
                    >
                      {st}
                    </Typography>
                  </Stack>
                );
              })}
            </Stack>
          </Paper>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, pt: 1.25, justifyContent: "space-between", borderTop: "1px solid", borderColor: "divider" }}>
        {!isFinished ? (
          <>
            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.74rem" }}>
              You can minimize and continue browsing.
            </Typography>

            <Button
              variant="outlined"
              size="small"
              onClick={onMinimize}
              endIcon={<ArrowForwardRoundedIcon sx={{ fontSize: 15 }} />}
            >
              Minimize
            </Button>
          </>
        ) : (
          <Stack direction="row" spacing={1} sx={{ width: "100%" }}>
            <Button
              variant="outlined"
              component={Link}
              href={reviewHref}
              onClick={onDismiss}
              disabled={readyIds.length === 0}
              sx={{ flex: 1 }}
            >
              {readyIds.length === 0 ? "Waiting for Alon…" : "Review now"}
            </Button>
            <Button variant="contained" color="primary" onClick={onDismiss} sx={{ flex: 1 }}>
              Close
            </Button>
          </Stack>
        )}
      </DialogActions>
    </Dialog>
  );
}
