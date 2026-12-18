"use client";

import React from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TablePagination from "@mui/material/TablePagination";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import type { User } from "@/context/AuthContext";
import type { ManagedUser } from "@/lib/userManagementApi";
import { SelfUserChip, UserRoleChip, UserStatusChip } from "./UserBadges";
import UserRowActionsMenu from "./UserRowActionsMenu";
import {
  formatLastLogin,
  formatOfficeDivision,
  getFullName,
  getInitials,
  isSelf,
} from "./userFormatters";

interface UserDirectoryCardListProps {
  users: ManagedUser[];
  totalFilteredCount: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (nextPage: number) => void;
  isLoading: boolean;
  selectedUserId: number | null;
  currentUser: User | null;
  onSelectUser: (user: ManagedUser, triggerEl?: HTMLElement | null) => void;
  onEditUser: (user: ManagedUser) => void;
  onResetPassword: (user: ManagedUser) => void;
  onRevokeSessions: (user: ManagedUser) => void;
  onDisableUser: (user: ManagedUser) => void;
  onEnableUser: (user: ManagedUser) => void;
}

const SKELETON_CARDS = [0, 1, 2];

export default function UserDirectoryCardList({
  users,
  totalFilteredCount,
  page,
  rowsPerPage,
  onPageChange,
  isLoading,
  selectedUserId,
  currentUser,
  onSelectUser,
  onEditUser,
  onResetPassword,
  onRevokeSessions,
  onDisableUser,
  onEnableUser,
}: UserDirectoryCardListProps) {
  return (
    <Stack spacing={1.5}>
      {isLoading
        ? SKELETON_CARDS.map((item) => (
            <Card key={item} variant="outlined" sx={{ borderRadius: 2 }}>
              <CardContent sx={{ p: 1.75, "&:last-child": { pb: 1.75 } }}>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mb: 1.25 }}>
                  <Skeleton variant="circular" width={36} height={36} />
                  <Box sx={{ flex: 1 }}>
                    <Skeleton width="65%" height={20} />
                    <Skeleton width="40%" height={15} />
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ mb: 1.25 }}>
                  <Skeleton variant="rounded" width={92} height={22} />
                  <Skeleton variant="rounded" width={72} height={22} />
                </Stack>
                <Skeleton width="80%" height={16} />
                <Skeleton width="50%" height={14} />
              </CardContent>
            </Card>
          ))
        : users.map((u) => {
            const fullName = getFullName(u);
            const initials = getInitials(u);
            const officeDivision = formatOfficeDivision(u.office, u.division);
            const selfRow = isSelf(u, currentUser);
            const isSelected = u.id === selectedUserId;

            return (
              <Card
                key={u.id}
                variant="outlined"
                tabIndex={0}
                role="button"
                aria-label={`View details for ${fullName}`}
                onClick={(e) => onSelectUser(u, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectUser(u, e.currentTarget);
                  }
                }}
                sx={(theme) => ({
                  borderRadius: 2,
                  cursor: "pointer",
                  borderColor: isSelected ? "primary.main" : "divider",
                  bgcolor: isSelected
                    ? alpha(theme.palette.primary.main, 0.04)
                    : "background.paper",
                  transition: "border-color 0.15s ease, background-color 0.15s ease",
                  "&:hover": {
                    borderColor: "text.secondary",
                  },
                  "&:focus-visible": {
                    outline: "2px solid",
                    outlineColor: "primary.main",
                    outlineOffset: 1,
                  },
                })}
              >
                <CardContent sx={{ p: 1.75, "&:last-child": { pb: 1.75 } }}>
                  {/* Header: Avatar, Name, @username, ⋮ Menu */}
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 1,
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={1.25}
                      sx={{ alignItems: "center", minWidth: 0, flex: 1 }}
                    >
                      <Avatar
                        sx={(theme) => ({
                          width: 36,
                          height: 36,
                          fontSize: "0.78rem",
                          fontWeight: 700,
                          bgcolor: alpha(theme.palette.primary.main, 0.12),
                          color: "primary.main",
                          flexShrink: 0,
                        })}
                      >
                        {initials}
                      </Avatar>
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{ fontWeight: 700, fontSize: "0.86rem", lineHeight: 1.25 }}
                          >
                            {fullName}
                          </Typography>
                          {selfRow && <SelfUserChip />}
                        </Stack>
                        <Typography
                          variant="caption"
                          noWrap
                          sx={{ display: "block", color: "text.secondary", fontSize: "0.74rem" }}
                        >
                          @{u.username}
                        </Typography>
                      </Box>
                    </Stack>

                    <Box onClick={(e) => e.stopPropagation()} sx={{ flexShrink: 0, mt: -0.5, mr: -0.5 }}>
                      <UserRowActionsMenu
                        user={u}
                        currentUser={currentUser}
                        onView={(target) => onSelectUser(target)}
                        onEdit={onEditUser}
                        onResetPassword={onResetPassword}
                        onRevokeSessions={onRevokeSessions}
                        onDisable={onDisableUser}
                        onEnable={onEnableUser}
                      />
                    </Box>
                  </Box>

                  {/* Role & Status Chips */}
                  <Stack
                    direction="row"
                    spacing={0.75}
                    sx={{ mt: 1.25, flexWrap: "wrap", rowGap: 0.75 }}
                  >
                    <UserRoleChip user={u} />
                    <UserStatusChip status={u.account_status} />
                  </Stack>

                  {/* Office · Division & Last login */}
                  <Box sx={{ mt: 1.25 }}>
                    <Typography
                      variant="caption"
                      noWrap
                      sx={{ display: "block", color: "text.primary", fontSize: "0.76rem" }}
                    >
                      {officeDivision}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ display: "block", color: "text.secondary", fontSize: "0.72rem", mt: 0.25 }}
                    >
                      Last login: {formatLastLogin(u.last_login)}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            );
          })}

      {!isLoading && totalFilteredCount > 0 && (
        <Paper variant="outlined" sx={{ borderRadius: 2 }}>
          <TablePagination
            component="div"
            count={totalFilteredCount}
            page={page}
            onPageChange={(_, nextPage) => onPageChange(nextPage)}
            rowsPerPage={rowsPerPage}
            labelRowsPerPage=""
            rowsPerPageOptions={[]}
          />
        </Paper>
      )}
    </Stack>
  );
}
