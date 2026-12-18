"use client";

import React, { useState } from "react";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";

import BlockOutlinedIcon from "@mui/icons-material/BlockOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import HowToRegOutlinedIcon from "@mui/icons-material/HowToRegOutlined";
import LockResetOutlinedIcon from "@mui/icons-material/LockResetOutlined";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";

import type { User } from "@/context/AuthContext";
import type { ManagedUser } from "@/lib/userManagementApi";
import { getFullName, getUserActionPermissions } from "./userFormatters";

interface UserRowActionsMenuProps {
  user: ManagedUser;
  currentUser: User | null;
  onView: (user: ManagedUser) => void;
  onEdit: (user: ManagedUser) => void;
  onResetPassword: (user: ManagedUser) => void;
  onRevokeSessions: (user: ManagedUser) => void;
  onDisable: (user: ManagedUser) => void;
  onEnable: (user: ManagedUser) => void;
}

export default function UserRowActionsMenu({
  user,
  currentUser,
  onView,
  onEdit,
  onResetPassword,
  onRevokeSessions,
  onDisable,
  onEnable,
}: UserRowActionsMenuProps) {
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl);

  const fullName = getFullName(user);
  const permissions = getUserActionPermissions(currentUser, user);
  const isActive = user.account_status === "active";

  const handleOpen = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    setAnchorEl(e.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const runAction = (callback: (target: ManagedUser) => void) => {
    handleClose();
    callback(user);
  };

  return (
    <>
      <IconButton
        size="small"
        aria-label={`Actions for ${fullName}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleOpen}
        onKeyDown={(e) => e.stopPropagation()}
        sx={{ color: "text.secondary" }}
      >
        <MoreVertRoundedIcon fontSize="small" />
      </IconButton>

      <Menu
        anchorEl={anchorEl}
        open={open}
        onClose={handleClose}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{
          paper: {
            sx: {
              minWidth: 220,
              maxWidth: 300,
              borderRadius: 2,
            },
          },
        }}
      >
        <MenuItem onClick={() => runAction(onView)}>
          <ListItemIcon>
            <VisibilityOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="View details" />
        </MenuItem>

        <MenuItem
          disabled={!permissions.edit.allowed}
          onClick={() => permissions.edit.allowed && runAction(onEdit)}
        >
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="Edit"
            secondary={permissions.edit.reason}
            slotProps={{
              secondary: {
                sx: { whiteSpace: "normal", fontSize: "0.72rem" },
              },
            }}
          />
        </MenuItem>

        <MenuItem
          disabled={!permissions.resetPassword.allowed}
          onClick={() =>
            permissions.resetPassword.allowed && runAction(onResetPassword)
          }
        >
          <ListItemIcon>
            <LockResetOutlinedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="Reset password"
            secondary={permissions.resetPassword.reason}
            slotProps={{
              secondary: {
                sx: { whiteSpace: "normal", fontSize: "0.72rem" },
              },
            }}
          />
        </MenuItem>

        <MenuItem
          disabled={!permissions.revokeSessions.allowed}
          onClick={() =>
            permissions.revokeSessions.allowed && runAction(onRevokeSessions)
          }
        >
          <ListItemIcon>
            <LogoutRoundedIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="Sign out of all sessions"
            secondary={permissions.revokeSessions.reason}
            slotProps={{
              secondary: {
                sx: { whiteSpace: "normal", fontSize: "0.72rem" },
              },
            }}
          />
        </MenuItem>

        <Divider sx={{ my: 0.5 }} />

        {isActive ? (
          <MenuItem
            disabled={!permissions.disable.allowed}
            onClick={() => permissions.disable.allowed && runAction(onDisable)}
            sx={{
              color: permissions.disable.allowed ? "error.main" : undefined,
            }}
          >
            <ListItemIcon sx={{ color: "inherit" }}>
              <BlockOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary="Disable account"
              secondary={permissions.disable.reason}
              slotProps={{
                secondary: {
                  sx: { whiteSpace: "normal", fontSize: "0.72rem" },
                },
              }}
            />
          </MenuItem>
        ) : (
          <MenuItem
            disabled={!permissions.enable.allowed}
            onClick={() => permissions.enable.allowed && runAction(onEnable)}
            sx={{
              color: permissions.enable.allowed ? "success.main" : undefined,
            }}
          >
            <ListItemIcon sx={{ color: "inherit" }}>
              <HowToRegOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary="Enable account"
              secondary={permissions.enable.reason}
              slotProps={{
                secondary: {
                  sx: { whiteSpace: "normal", fontSize: "0.72rem" },
                },
              }}
            />
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
