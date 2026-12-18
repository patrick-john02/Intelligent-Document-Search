"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";

import type { ManagedUser } from "@/lib/userManagementApi";
import { getFullName } from "./userFormatters";

export type UserConfirmAction = "disable" | "enable" | "reset" | "revoke";

interface UserConfirmActionDialogProps {
  open: boolean;
  action: UserConfirmAction | null;
  user: ManagedUser | null;
  isSelf: boolean;
  pending: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export default function UserConfirmActionDialog({
  open,
  action,
  user,
  isSelf,
  pending,
  error,
  onConfirm,
  onClose,
}: UserConfirmActionDialogProps) {
  if (!action || !user) {
    return null;
  }

  const fullName = getFullName(user);
  const firstName = user.first_name?.trim() || user.username;

  let title = "";
  let confirmLabel = "";
  let confirmColor: "error" | "primary" | "warning" = "primary";
  let body: React.ReactNode = null;

  switch (action) {
    case "disable":
      title = `Disable ${fullName}?`;
      body = `${firstName} will be signed out and can't log in until re-enabled. Their documents and history are kept.`;
      confirmColor = "error";
      confirmLabel = "Disable account";
      break;
    case "enable":
      title = `Enable ${fullName}?`;
      body = `${firstName} will be able to sign in again.`;
      confirmColor = "primary";
      confirmLabel = "Enable account";
      break;
    case "reset":
      title = `Reset password for ${fullName}?`;
      body = (
        <>
          A temporary password will be generated and shown <strong>once</strong>. Their current
          password stops working.
        </>
      );
      confirmColor = "warning";
      confirmLabel = "Reset password";
      break;
    case "revoke":
      title = `Sign ${fullName} out everywhere?`;
      body = "Ends all active sessions on every device.";
      confirmColor = "warning";
      confirmLabel = "Sign out all sessions";
      break;
  }

  return (
    <Dialog
      open={open}
      onClose={pending ? undefined : onClose}
      disableEscapeKeyDown={pending}
      maxWidth="xs"
      fullWidth
      aria-labelledby="user-confirm-action-title"
    >
      <DialogTitle id="user-confirm-action-title" sx={{ fontWeight: 700, fontSize: "1.02rem" }}>
        {title}
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ color: "text.secondary", lineHeight: 1.6 }}>
          {body}
        </Typography>

        {action === "revoke" && isSelf && (
          <Alert severity="warning" sx={{ mt: 1.5, borderRadius: 2 }}>
            You will be signed out.
          </Alert>
        )}

        {error && (
          <Alert severity="error" sx={{ mt: 1.5, borderRadius: 2 }}>
            {error}
          </Alert>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button autoFocus color="inherit" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color={confirmColor}
          onClick={onConfirm}
          disabled={pending}
          startIcon={pending ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
