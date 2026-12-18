"use client";

import React from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import type { User } from "@/context/AuthContext";
import type { ManagedUser } from "@/lib/userManagementApi";
import { SelfUserChip, UserRoleChip, UserStatusChip } from "./UserBadges";
import UserRowActionsMenu from "./UserRowActionsMenu";
import {
  displayOrDash,
  formatLastLogin,
  formatOfficeDivision,
  getFullName,
  getInitials,
  isSelf,
} from "./userFormatters";

interface UserDirectoryTableProps {
  users: ManagedUser[];
  totalFilteredCount: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (nextPage: number) => void;
  onRowsPerPageChange: (nextRowsPerPage: number) => void;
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

const SKELETON_ROWS = [0, 1, 2, 3, 4];

export default function UserDirectoryTable({
  users,
  totalFilteredCount,
  page,
  rowsPerPage,
  onPageChange,
  onRowsPerPageChange,
  isLoading,
  selectedUserId,
  currentUser,
  onSelectUser,
  onEditUser,
  onResetPassword,
  onRevokeSessions,
  onDisableUser,
  onEnableUser,
}: UserDirectoryTableProps) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
      <TableContainer>
        <Table size="small" stickyHeader aria-label="User directory table">
          <TableHead>
            <TableRow sx={{ "& th": { fontWeight: 700, fontSize: "0.78rem", py: 1.2 } }}>
              <TableCell sx={{ minWidth: 230 }}>User</TableCell>
              <TableCell sx={{ minWidth: 115, whiteSpace: "nowrap" }}>Employee No.</TableCell>
              <TableCell sx={{ minWidth: 220 }}>Position / Office</TableCell>
              <TableCell sx={{ minWidth: 135 }}>Role</TableCell>
              <TableCell sx={{ minWidth: 110 }}>Status</TableCell>
              <TableCell sx={{ minWidth: 120, whiteSpace: "nowrap" }}>Last login</TableCell>
              <TableCell align="right" sx={{ width: 64 }}>
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading
              ? SKELETON_ROWS.map((row) => (
                  <TableRow key={row}>
                    <TableCell>
                      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                        <Skeleton variant="circular" width={32} height={32} />
                        <Box sx={{ flex: 1 }}>
                          <Skeleton width="70%" height={18} />
                          <Skeleton width="45%" height={14} />
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Skeleton width={76} />
                    </TableCell>
                    <TableCell>
                      <Skeleton width="75%" height={18} />
                      <Skeleton width="60%" height={14} />
                    </TableCell>
                    <TableCell>
                      <Skeleton variant="rounded" width={92} height={22} />
                    </TableCell>
                    <TableCell>
                      <Skeleton variant="rounded" width={76} height={22} />
                    </TableCell>
                    <TableCell>
                      <Skeleton width={82} />
                    </TableCell>
                    <TableCell align="right">
                      <Skeleton variant="circular" width={26} height={26} sx={{ ml: "auto" }} />
                    </TableCell>
                  </TableRow>
                ))
              : users.map((u) => {
                  const fullName = getFullName(u);
                  const initials = getInitials(u);
                  const officeDivision = formatOfficeDivision(u.office, u.division);
                  const positionDisplay = displayOrDash(u.position);
                  const selfRow = isSelf(u, currentUser);
                  const isSelected = u.id === selectedUserId;

                  return (
                    <TableRow
                      key={u.id}
                      hover
                      selected={isSelected}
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
                      sx={{
                        cursor: "pointer",
                        transition: "background-color 0.15s ease",
                        "& td": { py: 1.1, fontSize: "0.8rem" },
                        "&:focus-visible": {
                          outline: "2px solid",
                          outlineColor: "primary.main",
                          outlineOffset: -2,
                        },
                      }}
                    >
                      {/* User */}
                      <TableCell sx={{ maxWidth: 260 }}>
                        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
                          <Avatar
                            sx={(theme) => ({
                              width: 32,
                              height: 32,
                              fontSize: "0.75rem",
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
                              <Tooltip title={fullName}>
                                <Typography
                                  variant="body2"
                                  noWrap
                                  sx={{ fontWeight: 600, fontSize: "0.82rem", lineHeight: 1.25 }}
                                >
                                  {fullName}
                                </Typography>
                              </Tooltip>
                              {selfRow && <SelfUserChip />}
                            </Stack>
                            <Tooltip title={`@${u.username}`}>
                              <Typography
                                variant="caption"
                                noWrap
                                sx={{
                                  display: "block",
                                  color: "text.secondary",
                                  fontSize: "0.72rem",
                                }}
                              >
                                @{u.username}
                              </Typography>
                            </Tooltip>
                          </Box>
                        </Stack>
                      </TableCell>

                      {/* Employee No. */}
                      <TableCell
                        sx={{
                          whiteSpace: "nowrap",
                          fontVariantNumeric: "tabular-nums",
                          color: "text.secondary",
                          fontWeight: 500,
                        }}
                      >
                        {displayOrDash(u.employee_number)}
                      </TableCell>

                      {/* Position / Office */}
                      <TableCell sx={{ maxWidth: 280 }}>
                        <Tooltip title={positionDisplay}>
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{ fontWeight: 500, fontSize: "0.8rem", lineHeight: 1.25 }}
                          >
                            {positionDisplay}
                          </Typography>
                        </Tooltip>
                        <Tooltip title={officeDivision}>
                          <Typography
                            variant="caption"
                            noWrap
                            sx={{
                              display: "block",
                              color: "text.secondary",
                              fontSize: "0.72rem",
                            }}
                          >
                            {officeDivision}
                          </Typography>
                        </Tooltip>
                      </TableCell>

                      {/* Role */}
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        <UserRoleChip user={u} />
                      </TableCell>

                      {/* Status */}
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        <UserStatusChip status={u.account_status} />
                      </TableCell>

                      {/* Last login */}
                      <TableCell
                        sx={{
                          whiteSpace: "nowrap",
                          color: "text.secondary",
                          fontSize: "0.76rem",
                        }}
                      >
                        {formatLastLogin(u.last_login)}
                      </TableCell>

                      {/* Actions */}
                      <TableCell align="right" onClick={(e) => e.stopPropagation()}>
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
                      </TableCell>
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      </TableContainer>

      {!isLoading && totalFilteredCount > 0 && (
        <TablePagination
          component="div"
          count={totalFilteredCount}
          page={page}
          onPageChange={(_, nextPage) => onPageChange(nextPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => onRowsPerPageChange(Number(e.target.value))}
          rowsPerPageOptions={[25, 50, 100]}
        />
      )}
    </Paper>
  );
}
