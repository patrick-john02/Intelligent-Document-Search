"use client";

import React, { useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CssBaseline from "@mui/material/CssBaseline";
import LinearProgress from "@mui/material/LinearProgress";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import type { CreateUserPayload } from "@/lib/userManagementApi";

import { useUserManagement } from "@/components/admin/users/useUserManagement";
import UserMetricsStrip from "@/components/admin/users/UserMetricsStrip";
import UserManagementToolbar from "@/components/admin/users/UserManagementToolbar";
import UserDirectoryView from "@/components/admin/users/UserDirectoryView";
import UserDetailDrawer from "@/components/admin/users/UserDetailDrawer";
import CreateUserDialog from "@/components/admin/users/CreateUserDialog";

interface PageNotice {
  message: string;
  severity: "success" | "error" | "info";
}

export default function AdminUsersPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const {
    isAuthLoading,
    isAuthorized,
    users,
    filteredUsers,
    metrics,
    availableRoles,
    availableOffices,
    isLoading,
    isFetching,
    error,
    searchQuery,
    setSearchQuery,
    selectedRole,
    setSelectedRole,
    selectedStatus,
    setSelectedStatus,
    selectedOffice,
    setSelectedOffice,
    isFilterActive,
    activeFilterCount,
    resetFilters,
    refreshUsers,
    createUser,
    isCreatingUser,
    formatError,
  } = useUserManagement();

  const [selectedUsername, setSelectedUsername] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [notice, setNotice] = useState<PageNotice | null>(null);

  const selectedUser = useMemo(
    () => (selectedUsername ? users.find((u) => u.username === selectedUsername) ?? null : null),
    [users, selectedUsername]
  );

  const handleCreateUser = async (payload: CreateUserPayload) => {
    const created = await createUser(payload);
    setNotice({
      message: `Created account "@${created.username}" successfully.`,
      severity: "success",
    });
  };

  return (
    <AppTheme {...props}>
      <CssBaseline enableColorScheme />
      <Box sx={{ display: "flex", minHeight: "100dvh", width: "100%", overflowX: "hidden" }}>
        <SideMenu currentRole={effectiveRole} />

        <Box
          component="main"
          sx={(theme) => ({
            flexGrow: 1,
            minWidth: 0,
            minHeight: "100dvh",
            backgroundColor: theme.vars
              ? `rgba(${theme.vars.palette.background.defaultChannel} / 1)`
              : alpha(theme.palette.background.default, 1),
            display: "flex",
            flexDirection: "column",
            px: { xs: 2, sm: 3 },
            pb: 4,
            pt: { xs: 8, md: 1.5 },
          })}
        >
          <Box sx={{ flexShrink: 0, mb: 1 }}>
            <DashboardNavbar currentRole={effectiveRole} />
          </Box>

          {!isAuthLoading && !isAuthorized ? (
            <Box sx={{ width: "100%", py: 2, maxWidth: 720 }}>
              <Alert severity="warning" sx={{ borderRadius: 2 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  Super Admin privileges required
                </Typography>
                <Typography variant="body2">
                  The User Management backend currently restricts directory access and account creation to Super Admin accounts. Sign in with a Super Admin account or contact your system administrator.
                </Typography>
              </Alert>
            </Box>
          ) : (
            <Stack spacing={2.5} sx={{ width: "100%", maxWidth: 1440, mx: "auto" }}>
              {/* Page Header */}
              <Box
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  justifyContent: "space-between",
                  alignItems: { xs: "stretch", sm: "center" },
                  gap: 1.5,
                  pt: 0.5,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography component="h1" variant="h5" sx={{ fontWeight: 800, lineHeight: 1.25 }}>
                    User Management
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    Manage personnel accounts, organizational assignments, and system roles
                  </Typography>
                </Box>

                <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: { xs: "flex-start", sm: "flex-end" } }}>
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    disabled={isFetching}
                    onClick={() => void refreshUsers()}
                    startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                    sx={{ borderColor: "divider", color: "text.secondary" }}
                  >
                    Refresh
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    color="primary"
                    onClick={() => setIsCreateOpen(true)}
                    startIcon={<PersonAddAlt1OutlinedIcon sx={{ fontSize: 17 }} />}
                  >
                    Create User
                  </Button>
                </Stack>
              </Box>

              {/* Summary KPIs */}
              <UserMetricsStrip metrics={metrics} isLoading={isLoading} />

              {/* Search & Filters Toolbar */}
              <UserManagementToolbar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                selectedRole={selectedRole}
                onRoleChange={setSelectedRole}
                availableRoles={availableRoles}
                selectedStatus={selectedStatus}
                onStatusChange={setSelectedStatus}
                selectedOffice={selectedOffice}
                onOfficeChange={setSelectedOffice}
                availableOffices={availableOffices}
                isFilterActive={isFilterActive}
                activeFilterCount={activeFilterCount}
                onResetFilters={resetFilters}
              />

              {isFetching && !isLoading && <LinearProgress sx={{ borderRadius: 1 }} />}

              {error && (
                <Alert
                  severity="error"
                  sx={{ borderRadius: 2 }}
                  action={
                    <Button color="inherit" size="small" onClick={() => void refreshUsers()}>
                      Retry
                    </Button>
                  }
                >
                  Could not load personnel accounts: {error}
                </Alert>
              )}

              {/* Responsive Directory Table / Cards */}
              <UserDirectoryView
                users={filteredUsers}
                selectedUsername={selectedUsername}
                isLoading={isLoading}
                hasError={Boolean(error)}
                isFilterActive={isFilterActive}
                onSelectUser={(u) => setSelectedUsername(u.username)}
                onResetFilters={resetFilters}
                onOpenCreate={() => setIsCreateOpen(true)}
              />
            </Stack>
          )}
        </Box>

        {/* User Profile & Planned Lifecycle Drawer */}
        <UserDetailDrawer user={selectedUser} onClose={() => setSelectedUsername(null)} />

        {/* Create User Dialog */}
        <CreateUserDialog
          open={isCreateOpen}
          availableRoles={availableRoles}
          isSubmitting={isCreatingUser}
          onClose={() => setIsCreateOpen(false)}
          onSubmit={handleCreateUser}
          formatError={formatError}
        />

        {/* Feedback Snackbar */}
        <Snackbar
          key={notice?.message}
          open={Boolean(notice)}
          autoHideDuration={4000}
          onClose={(_, reason) => {
            if (reason !== "clickaway") setNotice(null);
          }}
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        >
          <Alert
            onClose={() => setNotice(null)}
            severity={notice?.severity ?? "success"}
            variant="filled"
            sx={{ width: "100%", borderRadius: 1.5, fontSize: "0.82rem" }}
          >
            {notice?.message}
          </Alert>
        </Snackbar>
      </Box>
    </AppTheme>
  );
}
