"use client";

import React, { useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";

interface TemporaryPasswordDialogProps {
  open: boolean;
  userName: string;
  temporaryPassword: string | null;
  onClose: () => void;
}

export default function TemporaryPasswordDialog({
  open,
  userName,
  temporaryPassword,
  onClose,
}: TemporaryPasswordDialogProps) {
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");

  const handleCopy = async () => {
    if (!temporaryPassword) return;
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        setCopyStatus("failed");
        return;
      }
      await navigator.clipboard.writeText(temporaryPassword);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };

  const handleClose = () => {
    setCopyStatus("idle");
    onClose();
  };

  return (
    <Dialog
      open={open && Boolean(temporaryPassword)}
      onClose={handleClose}
      maxWidth="xs"
      fullWidth
      aria-labelledby="temp-password-dialog-title"
    >
      <DialogTitle id="temp-password-dialog-title" sx={{ fontWeight: 700, fontSize: "1.02rem" }}>
        Temporary password generated
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Share this temporary password with <strong>{userName}</strong>.
          </Typography>

          <TextField
            fullWidth
            label="Temporary password"
            value={temporaryPassword ?? ""}
            sx={{
              "& .MuiInputBase-input": {
                fontFamily: "monospace",
                fontWeight: 700,
                letterSpacing: "0.04em",
              },
            }}
            slotProps={{
              htmlInput: {
                readOnly: true,
                "aria-label": "Temporary password",
              },
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <Tooltip title="Copy password">
                      <IconButton
                        size="small"
                        aria-label="Copy temporary password"
                        onClick={handleCopy}
                      >
                        <ContentCopyRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </InputAdornment>
                ),
              },
            }}
          />

          {copyStatus === "copied" && (
            <Typography
              variant="caption"
              role="status"
              sx={{ color: "success.main", fontWeight: 600 }}
            >
              Copied
            </Typography>
          )}

          {copyStatus === "failed" && (
            <Typography
              variant="caption"
              role="alert"
              sx={{ color: "warning.main", fontWeight: 600 }}
            >
              Copy failed. Select and copy manually.
            </Typography>
          )}

          <Alert severity="warning" sx={{ borderRadius: 2 }}>
            This password won&apos;t be shown again. Share it through a secure channel.
          </Alert>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="contained" onClick={handleClose}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}
