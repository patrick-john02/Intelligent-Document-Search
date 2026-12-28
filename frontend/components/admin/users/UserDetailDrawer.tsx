"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import LockResetOutlinedIcon from "@mui/icons-material/LockResetOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";

import type { ApiManagedUser } from "@/lib/userManagementApi";
import { getFullName, getUserInitials } from "./useUserManagement";

interface UserDetailDrawerProps {
  user: ApiManagedUser | null;
  onClose: () => void;
}

function formatDateOnly(iso?: string | null): string {
  if (!iso) return "—";
  const datePart = iso.split("T")[0];
  return datePart || iso;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 2 }}>
      <Typography variant="caption" sx={{ color: "text.secondary", flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="caption" sx={{ fontWeight: 600, textAlign: "right", wordBreak: "break-word" }}>
        {value || "—"}
      </Typography>
    </Box>
  );
}

export default function UserDetailDrawer({ user, onClose }: UserDetailDrawerProps) {
  const isActive = Boolean(user && user.account_status === "active" && user.is_active);

  return (
    <Drawer
      anchor="right"
      open={Boolean(user)}
      onClose={onClose}
      aria-label="User profile details"
      slotProps={{
        paper: {
          sx: {
            width: { xs: "100%", sm: 420 },
            bgcolor: "background.paper",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          },
        },
      }}
    >
      {user && (
        <>
          {/* Header */}
          <Box
            sx={{
              px: 2.5,
              py: 2,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1.5,
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: "background.default",
            }}
          >
            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", minWidth: 0 }}>
              <Avatar
                sx={{
                  width: 40,
                  height: 40,
                  fontWeight: 700,
                  bgcolor: user.is_superuser ? "warning.main" : "primary.main",
                  color: user.is_superuser ? "warning.contrastText" : "primary.contrastText",
                }}
              >
                {getUserInitials(user)}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1" noWrap sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                  {getFullName(user)}
                </Typography>
                <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                  @{user.username}
                </Typography>
              </Box>
            </Stack>

            <Tooltip title="Close profile drawer">
              <IconButton
                size="small"
                aria-label="Close user profile details"
                onClick={onClose}
                sx={{ color: "text.secondary" }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>

          {/* Body */}
          <Box sx={{ flex: 1, overflowY: "auto", p: 2.5, display: "flex", flexDirection: "column", gap: 2 }}>
            {/* Status & Role Badges */}
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
              <Chip
                size="small"
                color={isActive ? "success" : "warning"}
                icon={
                  isActive ? (
                    <CheckCircleOutlineRoundedIcon sx={{ fontSize: 15 }} />
                  ) : (
                    <BlockOutlinedIcon sx={{ fontSize: 15 }} />
                  )
                }
                label={isActive ? "Active Account" : "Disabled Account"}
                sx={{ fontWeight: 700 }}
              />
              <Chip
                size="small"
                variant="outlined"
                color={user.is_superuser ? "warning" : "primary"}
                label={user.is_superuser ? "Super Admin" : user.system_role || "Staff"}
                sx={{ fontWeight: 700 }}
              />
            </Stack>

            {/* Personal & Contact Info */}
            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
              >
                Account & Personal Information
              </Typography>
              <Stack spacing={0.85}>
                <InfoRow label="Username" value={user.username} />
                <InfoRow label="Email" value={user.email} />
                <InfoRow label="Full Name" value={getFullName(user)} />
                <InfoRow label="Birth Date" value={formatDateOnly(user.birth_date)} />
              </Stack>
            </Paper>

            {/* Organization Info */}
            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
              <Typography
                variant="caption"
                sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
              >
                Organizational Assignment
              </Typography>
              <Stack spacing={0.85}>
                <InfoRow label="Employee Number" value={String(user.employee_number)} />
                <InfoRow label="Position" value={user.position} />
                <InfoRow label="Office" value={user.office} />
                <InfoRow label="Division" value={user.division} />
                <InfoRow label="System Role" value={user.system_role || "Unassigned"} />
                <InfoRow label="Superuser" value={user.is_superuser ? "Yes" : "No"} />
              </Stack>
            </Paper>

            {/* Temporary Display: Planned Lifecycle Controls & Telemetry (Pending Backend API) */}
            <Paper
              variant="outlined"
              sx={{
                p: 1.75,
                borderRadius: 1.5,
                borderStyle: "dashed",
                bgcolor: "background.default",
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}
                >
                  Account Lifecycle & Activity
                </Typography>
                <Chip
                  size="small"
                  variant="outlined"
                  icon={<ScheduleOutlinedIcon sx={{ fontSize: 13 }} />}
                  label="Pending Backend API"
                  sx={{ height: 20, fontSize: "0.66rem", fontWeight: 700 }}
                />
              </Stack>

              <Alert severity="info" sx={{ mb: 1.5, py: 0.25, fontSize: "0.74rem" }}>
                Temporary display: profile updates, status changes, password resets, and login activity will activate once their backend endpoints are added.
              </Alert>

              <Stack spacing={0.85} sx={{ mb: 1.5 }}>
                <InfoRow label="Account Created" value={user.created_at ? formatDateOnly(user.created_at) : "Not returned by API yet"} />
                <InfoRow label="Last Login" value={user.last_login ? formatDateOnly(user.last_login) : "Not returned by API yet"} />
              </Stack>

              <Divider sx={{ my: 1.25 }} />

              <Stack spacing={1}>
                <Tooltip title="Awaiting PATCH /api/user_management/{user_id}">
                  <span>
                    <Button
                      fullWidth
                      size="small"
                      variant="outlined"
                      disabled
                      startIcon={<EditOutlinedIcon sx={{ fontSize: 16 }} />}
                    >
                      Edit Profile & Role
                    </Button>
                  </span>
                </Tooltip>

                <Tooltip title="Awaiting PATCH /api/user_management/{user_id}/status">
                  <span>
                    <Button
                      fullWidth
                      size="small"
                      variant="outlined"
                      color="warning"
                      disabled
                      startIcon={<BlockOutlinedIcon sx={{ fontSize: 16 }} />}
                    >
                      {isActive ? "Disable Account" : "Activate Account"}
                    </Button>
                  </span>
                </Tooltip>

                <Tooltip title="Awaiting POST /api/user_management/{user_id}/reset-password">
                  <span>
                    <Button
                      fullWidth
                      size="small"
                      variant="outlined"
                      disabled
                      startIcon={<LockResetOutlinedIcon sx={{ fontSize: 16 }} />}
                    >
                      Reset Password
                    </Button>
                  </span>
                </Tooltip>
              </Stack>
            </Paper>
          </Box>
        </>
      )}
    </Drawer>
  );
}
