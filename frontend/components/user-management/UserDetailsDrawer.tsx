"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import AccountTreeOutlinedIcon from "@mui/icons-material/AccountTreeOutlined";
import AlternateEmailRoundedIcon from "@mui/icons-material/AlternateEmailRounded";
import ApartmentOutlinedIcon from "@mui/icons-material/ApartmentOutlined";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import HowToRegOutlinedIcon from "@mui/icons-material/HowToRegOutlined";
import LockResetOutlinedIcon from "@mui/icons-material/LockResetOutlined";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import TagRoundedIcon from "@mui/icons-material/TagRounded";
import WorkOutlineRoundedIcon from "@mui/icons-material/WorkOutlineRounded";

import type { User } from "@/context/AuthContext";
import type { ManagedUser } from "@/lib/userManagementApi";
import { SelfUserChip, UserRoleChip, UserStatusChip } from "./UserBadges";
import {
  displayOrDash,
  formatCalendarDate,
  formatLastLogin,
  getFullName,
  getInitials,
  getUserActionPermissions,
  hasStatusFlagMismatch,
  isSelf,
} from "./userFormatters";

interface UserDetailsDrawerProps {
  user: ManagedUser | null;
  open: boolean;
  currentUser: User | null;
  onClose: () => void;
  onEdit: (user: ManagedUser) => void;
  onResetPassword: (user: ManagedUser) => void;
  onRevokeSessions: (user: ManagedUser) => void;
  onDisable: (user: ManagedUser) => void;
  onEnable: (user: ManagedUser) => void;
}

interface DetailRowProps {
  icon: React.ReactNode;
  label: string;
  value: string;
}

function DetailRow({ icon, label, value }: DetailRowProps) {
  return (
    <Stack
      direction="row"
      spacing={1.25}
      sx={{ alignItems: "flex-start", py: 0.75 }}
    >
      <Box sx={{ color: "text.secondary", mt: 0.2, flexShrink: 0 }} aria-hidden="true">
        {icon}
      </Box>
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography
          variant="caption"
          sx={{ display: "block", color: "text.secondary", fontSize: "0.72rem", lineHeight: 1.2 }}
        >
          {label}
        </Typography>
        <Typography
          variant="body2"
          sx={{
            fontWeight: 500,
            fontSize: "0.84rem",
            wordBreak: "break-word",
            mt: 0.15,
          }}
        >
          {value}
        </Typography>
      </Box>
    </Stack>
  );
}

interface ActionButtonWithTooltipProps {
  allowed: boolean;
  reason?: string;
  children: React.ReactElement;
}

function ActionButtonWithTooltip({
  allowed,
  reason,
  children,
}: ActionButtonWithTooltipProps) {
  if (allowed || !reason) {
    return children;
  }
  return (
    <Tooltip title={reason}>
      <Box component="span" sx={{ display: "inline-flex", width: "100%" }}>
        {children}
      </Box>
    </Tooltip>
  );
}

export default function UserDetailsDrawer({
  user,
  open,
  currentUser,
  onClose,
  onEdit,
  onResetPassword,
  onRevokeSessions,
  onDisable,
  onEnable,
}: UserDetailsDrawerProps) {
  const fullName = user ? getFullName(user) : "";
  const initials = user ? getInitials(user) : "";
  const selfUser = user ? isSelf(user, currentUser) : false;
  const permissions = user ? getUserActionPermissions(currentUser, user) : null;
  const statusMismatch = user ? hasStatusFlagMismatch(user) : false;
  const isActive = user?.account_status === "active";

  return (
    <Drawer
      anchor="right"
      open={open && Boolean(user)}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: "100%", sm: 480, md: 520 },
            maxWidth: "100vw",
            boxShadow: 8,
          },
        },
      }}
    >
      {user && permissions && (
        <Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
          {/* Header */}
          <Box
            sx={{
              p: 2.5,
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: "background.paper",
              flexShrink: 0,
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
              <Avatar
                sx={(theme) => ({
                  width: 48,
                  height: 48,
                  fontSize: "1rem",
                  fontWeight: 700,
                  bgcolor: alpha(theme.palette.primary.main, 0.12),
                  color: "primary.main",
                  flexShrink: 0,
                })}
              >
                {initials}
              </Avatar>

              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography
                  variant="subtitle1"
                  component="h2"
                  sx={{ fontWeight: 700, lineHeight: 1.25, wordBreak: "break-word" }}
                >
                  {fullName}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{ display: "block", color: "text.secondary", fontSize: "0.78rem", mt: 0.25 }}
                >
                  @{user.username}
                </Typography>
                <Stack
                  direction="row"
                  spacing={0.75}
                  sx={{ mt: 1, flexWrap: "wrap", rowGap: 0.75, alignItems: "center" }}
                >
                  <UserRoleChip user={user} />
                  <UserStatusChip status={user.account_status} />
                  {selfUser && <SelfUserChip />}
                </Stack>
              </Box>

              <Tooltip title="Close">
                <IconButton
                  size="small"
                  aria-label="Close"
                  onClick={onClose}
                  sx={{ color: "text.secondary", flexShrink: 0 }}
                >
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>
          </Box>

          {/* Scrollable Body */}
          <Box sx={{ flex: 1, overflowY: "auto", p: 2.5 }}>
            <Stack spacing={2.5}>
              {statusMismatch && (
                <Alert severity="info" sx={{ borderRadius: 2 }}>
                  Account status and login flag disagree. Status shown is authoritative.
                </Alert>
              )}

              {/* Account Section */}
              <Box component="section" aria-label="Account details">
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.5 }}
                >
                  Account
                </Typography>
                <DetailRow
                  icon={<EmailOutlinedIcon fontSize="small" />}
                  label="Email"
                  value={displayOrDash(user.email)}
                />
                <DetailRow
                  icon={<AlternateEmailRoundedIcon fontSize="small" />}
                  label="Username"
                  value={displayOrDash(user.username)}
                />
                <DetailRow
                  icon={<EventOutlinedIcon fontSize="small" />}
                  label="Created on"
                  value={formatCalendarDate(user.created_at)}
                />
                <DetailRow
                  icon={<LoginRoundedIcon fontSize="small" />}
                  label="Last login"
                  value={formatLastLogin(user.last_login)}
                />
              </Box>

              <Divider />

              {/* Organization Section */}
              <Box component="section" aria-label="Organization details">
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.5 }}
                >
                  Organization
                </Typography>
                <DetailRow
                  icon={<TagRoundedIcon fontSize="small" />}
                  label="Employee number"
                  value={displayOrDash(user.employee_number)}
                />
                <DetailRow
                  icon={<WorkOutlineRoundedIcon fontSize="small" />}
                  label="Position"
                  value={displayOrDash(user.position)}
                />
                <DetailRow
                  icon={<ApartmentOutlinedIcon fontSize="small" />}
                  label="Office"
                  value={displayOrDash(user.office)}
                />
                <DetailRow
                  icon={<AccountTreeOutlinedIcon fontSize="small" />}
                  label="Division"
                  value={displayOrDash(user.division)}
                />
              </Box>

              <Divider />

              {/* Personal Section */}
              <Box component="section" aria-label="Personal details">
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 0.5 }}
                >
                  Personal
                </Typography>
                <DetailRow
                  icon={<CakeOutlinedIcon fontSize="small" />}
                  label="Birth date"
                  value={formatCalendarDate(user.birth_date)}
                />
              </Box>

              <Divider />

              {/* Security Section */}
              <Box component="section" aria-label="Security actions">
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 1 }}
                >
                  Security
                </Typography>
                <Stack spacing={1.25}>
                  <ActionButtonWithTooltip
                    allowed={permissions.resetPassword.allowed}
                    reason={permissions.resetPassword.reason}
                  >
                    <Button
                      fullWidth
                      variant="outlined"
                      color="inherit"
                      disabled={!permissions.resetPassword.allowed}
                      startIcon={<LockResetOutlinedIcon fontSize="small" />}
                      onClick={() => onResetPassword(user)}
                      sx={{
                        justifyContent: "flex-start",
                        borderColor: "divider",
                        color: "text.primary",
                      }}
                    >
                      Reset password
                    </Button>
                  </ActionButtonWithTooltip>

                  <ActionButtonWithTooltip
                    allowed={permissions.revokeSessions.allowed}
                    reason={permissions.revokeSessions.reason}
                  >
                    <Button
                      fullWidth
                      variant="outlined"
                      color="inherit"
                      disabled={!permissions.revokeSessions.allowed}
                      startIcon={<LogoutRoundedIcon fontSize="small" />}
                      onClick={() => onRevokeSessions(user)}
                      sx={{
                        justifyContent: "flex-start",
                        borderColor: "divider",
                        color: "text.primary",
                      }}
                    >
                      Sign out of all sessions
                    </Button>
                  </ActionButtonWithTooltip>
                </Stack>
              </Box>

              {/* Danger Zone */}
              <Box component="section" aria-label="Account status danger zone">
                <Typography
                  variant="overline"
                  sx={{ fontWeight: 700, color: "error.main", display: "block", mb: 1 }}
                >
                  Danger Zone
                </Typography>
                <Paper
                  variant="outlined"
                  sx={{
                    p: 2,
                    borderRadius: 2,
                    borderColor: "error.main",
                  }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.5 }}>
                    {isActive ? "Disable account" : "Enable account"}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{ display: "block", color: "text.secondary", mb: 1.5 }}
                  >
                    {isActive
                      ? "Disabling prevents sign-in and ends active sessions while preserving archived records."
                      : "Re-enabling restores sign-in access for this personnel account."}
                  </Typography>

                  {isActive ? (
                    <ActionButtonWithTooltip
                      allowed={permissions.disable.allowed}
                      reason={permissions.disable.reason}
                    >
                      <Button
                        fullWidth
                        variant="outlined"
                        color="error"
                        disabled={!permissions.disable.allowed}
                        startIcon={<BlockOutlinedIcon fontSize="small" />}
                        onClick={() => onDisable(user)}
                      >
                        Disable account
                      </Button>
                    </ActionButtonWithTooltip>
                  ) : (
                    <ActionButtonWithTooltip
                      allowed={permissions.enable.allowed}
                      reason={permissions.enable.reason}
                    >
                      <Button
                        fullWidth
                        variant="outlined"
                        color="success"
                        disabled={!permissions.enable.allowed}
                        startIcon={<HowToRegOutlinedIcon fontSize="small" />}
                        onClick={() => onEnable(user)}
                      >
                        Enable account
                      </Button>
                    </ActionButtonWithTooltip>
                  )}
                </Paper>
              </Box>
            </Stack>
          </Box>

          {/* Sticky Footer */}
          <Box
            sx={{
              p: 2,
              px: 2.5,
              borderTop: "1px solid",
              borderColor: "divider",
              bgcolor: "background.paper",
              flexShrink: 0,
            }}
          >
            <ActionButtonWithTooltip
              allowed={permissions.edit.allowed}
              reason={permissions.edit.reason}
            >
              <Button
                fullWidth
                variant="contained"
                color="primary"
                disabled={!permissions.edit.allowed}
                startIcon={<EditOutlinedIcon fontSize="small" />}
                onClick={() => onEdit(user)}
              >
                Edit details
              </Button>
            </ActionButtonWithTooltip>
          </Box>
        </Box>
      )}
    </Drawer>
  );
}
