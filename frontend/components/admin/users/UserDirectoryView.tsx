"use client";

import React from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";

import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { ApiManagedUser } from "@/lib/userManagementApi";
import { getFullName, getUserInitials } from "./useUserManagement";

interface UserDirectoryViewProps {
  users: ApiManagedUser[];
  selectedUsername: string | null;
  isLoading: boolean;
  hasError: boolean;
  isFilterActive: boolean;
  onSelectUser: (user: ApiManagedUser) => void;
  onResetFilters: () => void;
  onOpenCreate: () => void;
}

function getRoleDisplay(user: ApiManagedUser): {
  label: string;
  color: "warning" | "primary" | "default";
  icon: React.ReactElement;
} {
  if (user.is_superuser) {
    return {
      label: "Super Admin",
      color: "warning",
      icon: <AdminPanelSettingsOutlinedIcon sx={{ fontSize: 14 }} />,
    };
  }
  if (user.system_role.toLowerCase() === "admin") {
    return {
      label: user.system_role || "Admin",
      color: "primary",
      icon: <BadgeOutlinedIcon sx={{ fontSize: 14 }} />,
    };
  }
  return {
    label: user.system_role || "Staff",
    color: "default",
    icon: <PersonOutlineRoundedIcon sx={{ fontSize: 14 }} />,
  };
}

function StatusChip({ user }: { user: ApiManagedUser }) {
  const isActive = user.account_status === "active" && user.is_active;
  return (
    <Chip
      size="small"
      variant="outlined"
      color={isActive ? "success" : "warning"}
      icon={
        isActive ? (
          <CheckCircleOutlineRoundedIcon sx={{ fontSize: 14 }} />
        ) : (
          <BlockOutlinedIcon sx={{ fontSize: 14 }} />
        )
      }
      label={isActive ? "Active" : "Disabled"}
      sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
    />
  );
}

export default function UserDirectoryView({
  users,
  selectedUsername,
  isLoading,
  hasError,
  isFilterActive,
  onSelectUser,
  onResetFilters,
  onOpenCreate,
}: UserDirectoryViewProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  if (isLoading && users.length === 0) {
    return isMobile ? (
      <Stack spacing={1.5}>
        {Array.from({ length: 4 }).map((_, idx) => (
          <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Stack spacing={1}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                <Skeleton variant="circular" width={36} height={36} />
                <Box sx={{ flex: 1 }}>
                  <Skeleton variant="text" width="60%" height={20} />
                  <Skeleton variant="text" width="40%" height={16} />
                </Box>
              </Stack>
              <Skeleton variant="rounded" width={140} height={22} />
            </Stack>
          </Paper>
        ))}
      </Stack>
    ) : (
      <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
        <Stack spacing={1.25}>
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} variant="rounded" height={44} />
          ))}
        </Stack>
      </Paper>
    );
  }

  // Never stack an empty state beneath an active error alert
  if (hasError && users.length === 0) {
    return null;
  }

  if (users.length === 0) {
    return (
      <Paper
        variant="outlined"
        sx={{
          p: { xs: 4, sm: 6 },
          textAlign: "center",
          borderRadius: 2,
          borderColor: "divider",
          bgcolor: "background.paper",
        }}
      >
        {isFilterActive ? (
          <>
            <FilterAltOffRoundedIcon sx={{ fontSize: 44, color: "text.disabled", mb: 1.25 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
              No matching accounts
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 400, mx: "auto", mb: 2 }}>
              No personnel accounts match your current search or filter criteria.
            </Typography>
            <Button
              variant="outlined"
              size="small"
              onClick={onResetFilters}
              startIcon={<FilterAltOffRoundedIcon />}
            >
              Clear Filters
            </Button>
          </>
        ) : (
          <>
            <PersonAddAlt1OutlinedIcon sx={{ fontSize: 44, color: "text.disabled", mb: 1.25 }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
              No user accounts found
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 400, mx: "auto", mb: 2 }}>
              Create a personnel account to grant access to the document archive and retrieval workspace.
            </Typography>
            <Button
              variant="contained"
              size="small"
              onClick={onOpenCreate}
              startIcon={<PersonAddAlt1OutlinedIcon />}
            >
              Create User
            </Button>
          </>
        )}
      </Paper>
    );
  }

  if (isMobile) {
    return (
      <Stack spacing={1.5} role="list" aria-label="Personnel accounts">
        {users.map((u) => {
          const fullName = getFullName(u);
          const role = getRoleDisplay(u);
          const isSelected = selectedUsername === u.username;

          return (
            <Paper
              key={u.username}
              role="listitem"
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: isSelected ? "action.selected" : "background.paper",
                borderColor: isSelected ? "primary.main" : "divider",
              }}
            >
              <Stack spacing={1.25}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                  <Avatar
                    sx={{
                      width: 36,
                      height: 36,
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      bgcolor: u.is_superuser ? "warning.main" : "primary.main",
                      color: u.is_superuser ? "warning.contrastText" : "primary.contrastText",
                    }}
                  >
                    {getUserInitials(u)}
                  </Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="subtitle2" noWrap sx={{ fontWeight: 700 }}>
                      {fullName}
                    </Typography>
                    <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                      @{u.username} · {u.email}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={role.color}
                    icon={role.icon}
                    label={role.label}
                    sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                  />
                  <StatusChip user={u} />
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`ID: ${u.employee_number}`}
                    sx={{ height: 22, fontSize: "0.7rem", borderRadius: 1 }}
                  />
                </Stack>

                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {[u.position, u.office, u.division].filter(Boolean).join(" · ") || "No office assigned"}
                </Typography>

                <Box sx={{ display: "flex", justifyContent: "flex-end", pt: 0.5 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => onSelectUser(u)}
                    startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                  >
                    Inspect Profile
                  </Button>
                </Box>
              </Stack>
            </Paper>
          );
        })}
      </Stack>
    );
  }

  return (
    <TableContainer
      component={Paper}
      variant="outlined"
      sx={{
        borderRadius: 2,
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      <Table size="small" aria-label="Personnel accounts directory">
        <TableHead>
          <TableRow sx={{ bgcolor: "action.hover" }}>
            <TableCell scope="col">User</TableCell>
            <TableCell scope="col">Employee No.</TableCell>
            <TableCell scope="col">Role</TableCell>
            <TableCell scope="col">Office / Division</TableCell>
            <TableCell scope="col">Status</TableCell>
            <TableCell scope="col" align="right">
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {users.map((u) => {
            const fullName = getFullName(u);
            const role = getRoleDisplay(u);
            const isSelected = selectedUsername === u.username;

            return (
              <TableRow
                key={u.username}
                hover
                selected={isSelected}
                tabIndex={0}
                onClick={() => onSelectUser(u)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectUser(u);
                  }
                }}
                sx={{
                  cursor: "pointer",
                  "&:focus-visible": {
                    outline: "2px solid",
                    outlineColor: "primary.main",
                    outlineOffset: -2,
                  },
                }}
              >
                <TableCell>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
                    <Avatar
                      sx={{
                        width: 32,
                        height: 32,
                        fontSize: "0.74rem",
                        fontWeight: 700,
                        bgcolor: u.is_superuser ? "warning.main" : "primary.main",
                        color: u.is_superuser ? "warning.contrastText" : "primary.contrastText",
                      }}
                    >
                      {getUserInitials(u)}
                    </Avatar>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                        {fullName}
                      </Typography>
                      <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                        @{u.username} · {u.email}
                      </Typography>
                    </Box>
                  </Stack>
                </TableCell>

                <TableCell>
                  <Typography variant="body2" sx={{ fontFamily: "monospace", fontSize: "0.8rem", fontWeight: 600 }}>
                    {String(u.employee_number)}
                  </Typography>
                </TableCell>

                <TableCell>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={role.color}
                    icon={role.icon}
                    label={role.label}
                    sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                  />
                </TableCell>

                <TableCell>
                  <Typography variant="body2" noWrap sx={{ fontSize: "0.8rem", fontWeight: 600 }}>
                    {u.office || "—"}
                  </Typography>
                  <Typography variant="caption" noWrap sx={{ color: "text.secondary", display: "block" }}>
                    {[u.division, u.position].filter(Boolean).join(" · ") || "—"}
                  </Typography>
                </TableCell>

                <TableCell>
                  <StatusChip user={u} />
                </TableCell>

                <TableCell align="right">
                  <Button
                    size="small"
                    variant="text"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectUser(u);
                    }}
                    startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                    sx={{ fontSize: "0.76rem" }}
                  >
                    Inspect
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
