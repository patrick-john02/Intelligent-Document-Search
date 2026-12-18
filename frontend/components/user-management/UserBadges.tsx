"use client";

import React from "react";
import Chip from "@mui/material/Chip";
import type { AccountStatus, ManagedUser } from "@/lib/userManagementApi";
import { getRoleMeta, getStatusMeta } from "./userFormatters";

interface UserRoleChipProps {
  user: Pick<ManagedUser, "system_role_id" | "is_superuser">;
}

export function UserRoleChip({ user }: UserRoleChipProps) {
  const { label, color, Icon } = getRoleMeta(user);

  return (
    <Chip
      size="small"
      variant="outlined"
      color={color}
      icon={<Icon sx={{ fontSize: 14 }} aria-hidden="true" />}
      label={label}
      sx={{
        height: 22,
        fontSize: "0.72rem",
        fontWeight: 600,
        "& .MuiChip-icon": {
          fontSize: 14,
          ml: 0.5,
        },
      }}
    />
  );
}

interface UserStatusChipProps {
  status: AccountStatus;
}

export function UserStatusChip({ status }: UserStatusChipProps) {
  const { label, color, Icon } = getStatusMeta(status);

  return (
    <Chip
      size="small"
      variant="outlined"
      color={color}
      icon={<Icon sx={{ fontSize: 14 }} aria-hidden="true" />}
      label={label}
      sx={{
        height: 22,
        fontSize: "0.72rem",
        fontWeight: 600,
        "& .MuiChip-icon": {
          fontSize: 14,
          ml: 0.5,
        },
      }}
    />
  );
}

export function SelfUserChip() {
  return (
    <Chip
      size="small"
      variant="filled"
      color="primary"
      label="You"
      sx={{
        height: 18,
        fontSize: "0.66rem",
        fontWeight: 700,
        "& .MuiChip-label": {
          px: 0.75,
        },
      }}
    />
  );
}
