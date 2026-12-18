"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import type {} from "@mui/x-date-pickers/themeAugmentation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CssBaseline from "@mui/material/CssBaseline";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";

import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import PersonSearchOutlinedIcon from "@mui/icons-material/PersonSearchOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import DashboardNavbar from "@/components/DashboardNavbar";
import SideMenu from "@/components/SideMenu";
import AppTheme from "@/shared-theme/AppTheme";
import { datePickersCustomizations } from "@/theme/customizations";
import type {
  CreateUserPayload,
  ManagedUser,
  UpdateUserPayload,
} from "@/lib/userManagementApi";

import TemporaryPasswordDialog from "@/components/user-management/TemporaryPasswordDialog";
import UserConfirmActionDialog, {
  type UserConfirmAction,
} from "@/components/user-management/UserConfirmActionDialog";
import UserDetailsDrawer from "@/components/user-management/UserDetailsDrawer";
import UserDirectoryCardList from "@/components/user-management/UserDirectoryCardList";
import UserDirectoryTable from "@/components/user-management/UserDirectoryTable";
import UserDirectoryToolbar from "@/components/user-management/UserDirectoryToolbar";
import UserFormDialog from "@/components/user-management/UserFormDialog";
import UserMetricsBar from "@/components/user-management/UserMetricsBar";
import {
  formatApiError,
  useUserManagement,
} from "@/components/user-management/useUserManagement";
import {
  getFullName,
  getUserActionPermissions,
  isSelf,
} from "@/components/user-management/userFormatters";

const xThemeComponents = {
  ...datePickersCustomizations,
};

type FormDialogState =
  | { open: false }
  | { open: true; mode: "create" }
  | { open: true; mode: "edit"; user: ManagedUser };

interface ConfirmDialogState {
  action: UserConfirmAction;
  user: ManagedUser;
}

interface TempPasswordState {
  userName: string;
  password: string;
}

interface ToastState {
  message: string;
  severity: "success" | "info" | "warning" | "error";
}

function UserManagementWorkspace() {
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up("md"));

  const {
    currentUser,
    effectiveRole,
    isAuthLoading,
    isAuthorized,
    users,
    filteredUsers,
    pagedUsers,
    counts,
    kpis,
    officeOptions,
    isLoading,
    isRefreshing,
    error,
    refresh,
    tab,
    setTab,
    query,
    setQuery,
    role,
    setRole,
    office,
    setOffice,
    page,
    setPage,
    rowsPerPage,
    setRowsPerPage,
    hasActiveFilters,
    clearFilters,
    createUser,
    isCreating,
    updateUser,
    isUpdating,
    setUserStatus,
    isUpdatingStatus,
    resetUserPassword,
    isResettingPassword,
    revokeUserSessions,
    isRevokingSessions,
  } = useUserManagement();

  // Surfaces & feedback state
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const lastFocusedTriggerRef = useRef<HTMLElement | null>(null);

  const [formState, setFormState] = useState<FormDialogState>({ open: false });
  const [formInstanceId, setFormInstanceId] = useState(0);

  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const [tempPasswordState, setTempPasswordState] = useState<TempPasswordState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Derive selected user from live query data so drawer stays in sync after mutations
  const selectedUser = useMemo(
    () => (selectedUserId !== null ? users.find((u) => u.id === selectedUserId) ?? null : null),
    [users, selectedUserId]
  );

  const handleSelectUser = useCallback(
    (target: ManagedUser, triggerEl?: HTMLElement | null) => {
      if (triggerEl) {
        lastFocusedTriggerRef.current = triggerEl;
      } else if (document.activeElement instanceof HTMLElement) {
        lastFocusedTriggerRef.current = document.activeElement;
      }
      setSelectedUserId(target.id);
    },
    []
  );

  const handleCloseDrawer = useCallback(() => {
    setSelectedUserId(null);
    const triggerEl = lastFocusedTriggerRef.current;
    if (triggerEl && triggerEl.isConnected) {
      requestAnimationFrame(() => {
        triggerEl.focus();
      });
    }
  }, []);

  const handleOpenCreate = useCallback(() => {
    setFormInstanceId((id) => id + 1);
    setFormState({ open: true, mode: "create" });
  }, []);

  const handleOpenEdit = useCallback(
    (target: ManagedUser) => {
      const permissions = getUserActionPermissions(currentUser, target);
      if (!permissions.edit.allowed) return;
      setFormInstanceId((id) => id + 1);
      setFormState({ open: true, mode: "edit", user: target });
    },
    [currentUser]
  );

  const handleOpenConfirm = useCallback(
    (action: UserConfirmAction, target: ManagedUser) => {
      const permissions = getUserActionPermissions(currentUser, target);
      const allowed =
        action === "disable"
          ? permissions.disable.allowed
          : action === "enable"
          ? permissions.enable.allowed
          : action === "reset"
          ? permissions.resetPassword.allowed
          : permissions.revokeSessions.allowed;
      if (!allowed) return;
      setConfirmError(null);
      setConfirmState({ action, user: target });
    },
    [currentUser]
  );

  const handleSubmitCreate = useCallback(
    async (payload: CreateUserPayload) => {
      const created = await createUser(payload);
      setFormState({ open: false });
      setToast({
        message: `User ${getFullName(created)} created.`,
        severity: "success",
      });
    },
    [createUser]
  );

  const handleSubmitEdit = useCallback(
    async (id: number, payload: UpdateUserPayload) => {
      const updated = await updateUser({ id, payload });
      setFormState({ open: false });
      setToast({
        message: `Updated ${getFullName(updated)}.`,
        severity: "success",
      });
    },
    [updateUser]
  );

  const handleConfirmAction = useCallback(async () => {
    if (!confirmState) return;
    const { action, user: target } = confirmState;
    setConfirmError(null);

    try {
      if (action === "disable") {
        await setUserStatus({ id: target.id, status: "disabled" });
        setConfirmState(null);
        setToast({ message: "Account disabled.", severity: "success" });
      } else if (action === "enable") {
        await setUserStatus({ id: target.id, status: "active" });
        setConfirmState(null);
        setToast({ message: "Account enabled.", severity: "success" });
      } else if (action === "reset") {
        const res = await resetUserPassword(target.id);
        setConfirmState(null);
        setTempPasswordState({
          userName: getFullName(target),
          password: res.temporary_password,
        });
        setToast({ message: "Temporary password generated.", severity: "info" });
      } else if (action === "revoke") {
        const res = await revokeUserSessions(target.id);
        setConfirmState(null);
        const sessionLabel = res.revoked === 1 ? "1 session" : `${res.revoked} sessions`;
        setToast({
          message: `Signed out of ${sessionLabel}.`,
          severity: "success",
        });
      }
    } catch (err) {
      setConfirmError(formatApiError(err, "Action failed. Please try again."));
    }
  }, [confirmState, resetUserPassword, revokeUserSessions, setUserStatus]);

  const isConfirmPending = isUpdatingStatus || isResettingPassword || isRevokingSessions;
  const isFormSubmitting = isCreating || isUpdating;

  return (
    <Box sx={{ display: "flex", height: "100vh", width: "100%", overflow: "hidden" }}>
      <SideMenu currentRole={effectiveRole} />

      <Box
        component="main"
        sx={(t) => ({
          flexGrow: 1,
          height: "100vh",
          minWidth: 0,
          backgroundColor: t.vars
            ? `rgba(${t.vars.palette.background.defaultChannel} / 1)`
            : alpha(t.palette.background.default, 1),
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          px: { xs: 2, sm: 3 },
          pb: 2,
          pt: { xs: 8, md: 1.5 },
        })}
      >
        {/* Top Navbar */}
        <Box sx={{ flexShrink: 0, mb: 0.5 }}>
          <DashboardNavbar currentRole={effectiveRole} />
        </Box>

        {/* Role Guard */}
        {!isAuthLoading && !isAuthorized ? (
          <Box sx={{ width: "100%", py: 2 }}>
            <Alert severity="warning" sx={{ borderRadius: 2 }}>
              Admin privileges are required to manage user accounts.
            </Alert>
          </Box>
        ) : (
          <>
            {/* Page Header */}
            <Box
              sx={{
                py: 1.25,
                display: "flex",
                justifyContent: "space-between",
                alignItems: { xs: "flex-start", sm: "center" },
                flexDirection: { xs: "column", sm: "row" },
                gap: 1.25,
                flexShrink: 0,
              }}
            >
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  component="h1"
                  variant="h6"
                  sx={{ fontWeight: 700, fontSize: "1.2rem", lineHeight: 1.2 }}
                >
                  User Management
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.8rem" }}>
                  Manage personnel accounts, roles and access to the archive.
                </Typography>
              </Box>

              <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>
                <Tooltip title="Refresh">
                  <span>
                    <IconButton
                      size="small"
                      aria-label="Refresh user list"
                      onClick={refresh}
                      disabled={isLoading || isRefreshing}
                      sx={{
                        border: "1px solid",
                        borderColor: "divider",
                        borderRadius: 1.5,
                        p: 0.75,
                      }}
                    >
                      <RefreshRoundedIcon
                        sx={{
                          fontSize: 18,
                          animation: isRefreshing ? "spin 1s linear infinite" : "none",
                          "@keyframes spin": {
                            "0%": { transform: "rotate(0deg)" },
                            "100%": { transform: "rotate(360deg)" },
                          },
                          "@media (prefers-reduced-motion: reduce)": {
                            animation: "none",
                          },
                        }}
                      />
                    </IconButton>
                  </span>
                </Tooltip>

                <Button
                  variant="contained"
                  color="primary"
                  size="small"
                  startIcon={<PersonAddAlt1OutlinedIcon fontSize="small" />}
                  onClick={handleOpenCreate}
                >
                  Add User
                </Button>
              </Stack>
            </Box>

            {/* KPI Summary Cards */}
            <UserMetricsBar kpis={kpis} isLoading={isLoading} />

            {/* Status Tabs, Search, and Filters */}
            <UserDirectoryToolbar
              tab={tab}
              onTabChange={setTab}
              counts={counts}
              query={query}
              onQueryChange={setQuery}
              role={role}
              onRoleChange={setRole}
              office={office}
              onOfficeChange={setOffice}
              officeOptions={officeOptions}
              onClearFilters={clearFilters}
              hasActiveFilters={hasActiveFilters}
            />

            {/* Main Directory Area */}
            <Box sx={{ flexGrow: 1, overflow: "auto", minHeight: 0 }}>
              {error ? (
                <Alert
                  severity="error"
                  sx={{ borderRadius: 2 }}
                  action={
                    <Button
                      color="inherit"
                      size="small"
                      startIcon={<RefreshRoundedIcon fontSize="small" />}
                      onClick={refresh}
                    >
                      Retry
                    </Button>
                  }
                >
                  {error}
                </Alert>
              ) : !isLoading && users.length === 0 ? (
                <Paper
                  variant="outlined"
                  sx={{
                    p: { xs: 4, sm: 6 },
                    textAlign: "center",
                    borderRadius: 2,
                    bgcolor: (t) => alpha(t.palette.background.paper, 0.6),
                  }}
                >
                  <Box
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: "50%",
                      bgcolor: (t) => alpha(t.palette.primary.main, 0.1),
                      color: "primary.main",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      mx: "auto",
                      mb: 1.5,
                    }}
                  >
                    <PeopleAltOutlinedIcon sx={{ fontSize: 26 }} aria-hidden="true" />
                  </Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    No user accounts yet
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: "text.secondary",
                      maxWidth: 420,
                      display: "block",
                      mx: "auto",
                      mt: 0.5,
                      mb: 2,
                    }}
                  >
                    Create the first personnel account to grant access to the document archive.
                  </Typography>
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<PersonAddAlt1OutlinedIcon fontSize="small" />}
                    onClick={handleOpenCreate}
                  >
                    Add User
                  </Button>
                </Paper>
              ) : !isLoading && filteredUsers.length === 0 ? (
                <Paper
                  variant="outlined"
                  sx={{
                    p: { xs: 4, sm: 6 },
                    textAlign: "center",
                    borderRadius: 2,
                    bgcolor: (t) => alpha(t.palette.background.paper, 0.6),
                  }}
                >
                  <Box
                    sx={{
                      width: 48,
                      height: 48,
                      borderRadius: "50%",
                      bgcolor: (t) => alpha(t.palette.action.selected, 0.5),
                      color: "text.secondary",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      mx: "auto",
                      mb: 1.5,
                    }}
                  >
                    <PersonSearchOutlinedIcon sx={{ fontSize: 26 }} aria-hidden="true" />
                  </Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    {query.trim()
                      ? `No users match "${query.trim()}"`
                      : "No users match your filters"}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: "text.secondary",
                      maxWidth: 420,
                      display: "block",
                      mx: "auto",
                      mt: 0.5,
                      mb: 2,
                    }}
                  >
                    Try adjusting your search query, status tab, role, or office filters.
                  </Typography>
                  <Button variant="outlined" size="small" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </Paper>
              ) : isDesktop ? (
                <UserDirectoryTable
                  users={pagedUsers}
                  totalFilteredCount={filteredUsers.length}
                  page={page}
                  rowsPerPage={rowsPerPage}
                  onPageChange={setPage}
                  onRowsPerPageChange={setRowsPerPage}
                  isLoading={isLoading}
                  selectedUserId={selectedUser?.id ?? null}
                  currentUser={currentUser}
                  onSelectUser={handleSelectUser}
                  onEditUser={handleOpenEdit}
                  onResetPassword={(u) => handleOpenConfirm("reset", u)}
                  onRevokeSessions={(u) => handleOpenConfirm("revoke", u)}
                  onDisableUser={(u) => handleOpenConfirm("disable", u)}
                  onEnableUser={(u) => handleOpenConfirm("enable", u)}
                />
              ) : (
                <UserDirectoryCardList
                  users={pagedUsers}
                  totalFilteredCount={filteredUsers.length}
                  page={page}
                  rowsPerPage={rowsPerPage}
                  onPageChange={setPage}
                  isLoading={isLoading}
                  selectedUserId={selectedUser?.id ?? null}
                  currentUser={currentUser}
                  onSelectUser={handleSelectUser}
                  onEditUser={handleOpenEdit}
                  onResetPassword={(u) => handleOpenConfirm("reset", u)}
                  onRevokeSessions={(u) => handleOpenConfirm("revoke", u)}
                  onDisableUser={(u) => handleOpenConfirm("disable", u)}
                  onEnableUser={(u) => handleOpenConfirm("enable", u)}
                />
              )}
            </Box>

            {/* User Details Side Drawer */}
            <UserDetailsDrawer
              user={selectedUser}
              open={Boolean(selectedUser)}
              currentUser={currentUser}
              onClose={handleCloseDrawer}
              onEdit={handleOpenEdit}
              onResetPassword={(u) => handleOpenConfirm("reset", u)}
              onRevokeSessions={(u) => handleOpenConfirm("revoke", u)}
              onDisable={(u) => handleOpenConfirm("disable", u)}
              onEnable={(u) => handleOpenConfirm("enable", u)}
            />

            {/* Create / Edit User Form Dialog */}
            {formState.open && (
              <UserFormDialog
                key={`${formState.mode}-${formInstanceId}`}
                open={formState.open}
                mode={formState.mode}
                user={formState.mode === "edit" ? formState.user : null}
                currentUser={currentUser}
                submitting={isFormSubmitting}
                onClose={() => setFormState({ open: false })}
                onSubmitCreate={handleSubmitCreate}
                onSubmitEdit={handleSubmitEdit}
              />
            )}

            {/* Confirm Account Lifecycle Action Dialog */}
            <UserConfirmActionDialog
              open={Boolean(confirmState)}
              action={confirmState?.action ?? null}
              user={confirmState?.user ?? null}
              isSelf={confirmState ? isSelf(confirmState.user, currentUser) : false}
              pending={isConfirmPending}
              error={confirmError}
              onConfirm={handleConfirmAction}
              onClose={() => {
                if (!isConfirmPending) {
                  setConfirmState(null);
                  setConfirmError(null);
                }
              }}
            />

            {/* One-Time Temporary Password Dialog */}
            <TemporaryPasswordDialog
              open={Boolean(tempPasswordState)}
              userName={tempPasswordState?.userName ?? ""}
              temporaryPassword={tempPasswordState?.password ?? null}
              onClose={() => setTempPasswordState(null)}
            />

            {/* Feedback Snackbar */}
            <Snackbar
              open={toast !== null}
              autoHideDuration={4000}
              onClose={() => setToast(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
            >
              {toast ? (
                <Alert
                  severity={toast.severity}
                  variant="filled"
                  onClose={() => setToast(null)}
                >
                  {toast.message}
                </Alert>
              ) : undefined}
            </Snackbar>
          </>
        )}
      </Box>
    </Box>
  );
}

export default function AdminUsersPage(props: { disableCustomTheme?: boolean }) {
  return (
    <AppTheme {...props} themeComponents={xThemeComponents}>
      <CssBaseline enableColorScheme />
      <UserManagementWorkspace />
    </AppTheme>
  );
}
