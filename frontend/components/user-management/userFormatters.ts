import dayjs from "dayjs";
import type { SvgIconComponent } from "@mui/icons-material";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";

import type { User } from "@/context/AuthContext";
import { ROLE_CONFIGS, getDefaultRole } from "@/components/dashboard/types";
import type { StatusMeta } from "@/components/dashboard/admin/formatUtils";
import { formatDashboardTimestamp } from "@/components/dashboard/staff/dateUtils";
import type { AccountStatus, ManagedUser } from "@/lib/userManagementApi";

export type UserRoleKind = "superadmin" | "admin" | "staff";

export interface BadgeMeta extends StatusMeta {
  Icon: SvgIconComponent;
}

export interface ActionPermission {
  allowed: boolean;
  reason?: string;
}

export interface UserActionPermissions {
  view: ActionPermission;
  edit: ActionPermission;
  changeRole: ActionPermission;
  disable: ActionPermission;
  enable: ActionPermission;
  resetPassword: ActionPermission;
  revokeSessions: ActionPermission;
}

export function getFullName(
  user: Pick<ManagedUser, "first_name" | "middle_name" | "last_name" | "username">
): string {
  const parts = [user.first_name, user.middle_name, user.last_name]
    .map((part) => part?.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : user.username;
}

export function getInitials(
  user: Pick<ManagedUser, "first_name" | "last_name" | "username">
): string {
  const first = user.first_name?.trim().charAt(0) ?? "";
  const last = user.last_name?.trim().charAt(0) ?? "";
  const combined = `${first}${last}`.toUpperCase();
  if (combined.length >= 2) return combined;
  if (combined.length === 1) {
    const second = user.first_name?.trim().charAt(1) || user.username.charAt(1) || "";
    return `${combined}${second}`.toUpperCase();
  }
  return user.username.slice(0, 2).toUpperCase();
}

export function getRoleKind(
  user: Pick<ManagedUser, "system_role_id" | "is_superuser">
): UserRoleKind {
  if (user.is_superuser) {
    return "superadmin";
  }
  if (user.system_role_id === 1) {
    return "admin";
  }
  return "staff";
}

export function getRoleMeta(
  user: Pick<ManagedUser, "system_role_id" | "is_superuser">
): BadgeMeta {
  const kind = getRoleKind(user);
  switch (kind) {
    case "superadmin":
      return {
        label: "Super Admin",
        color: ROLE_CONFIGS.developer.badgeColor,
        Icon: VerifiedUserOutlinedIcon,
      };
    case "admin":
      return {
        label: "Admin Officer",
        color: ROLE_CONFIGS.admin.badgeColor,
        Icon: AdminPanelSettingsOutlinedIcon,
      };
    case "staff":
    default:
      return {
        label: "Staff",
        color: ROLE_CONFIGS.staff.badgeColor,
        Icon: BadgeOutlinedIcon,
      };
  }
}

export function getStatusMeta(status: AccountStatus): BadgeMeta {
  if (status === "active") {
    return {
      label: "Active",
      color: "success",
      Icon: CheckCircleOutlineRoundedIcon,
    };
  }
  return {
    label: "Disabled",
    color: "default",
    Icon: PersonOffOutlinedIcon,
  };
}

export function formatLastLogin(iso: string | null): string {
  if (!iso) return "Never signed in";
  const formatted = formatDashboardTimestamp(iso);
  return formatted || "Never signed in";
}

export function formatCalendarDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = dayjs(value);
  if (!parsed.isValid()) return "—";
  return parsed.format("MMM D, YYYY");
}

export function formatOfficeDivision(office?: string | null, division?: string | null): string {
  const parts = [office?.trim(), division?.trim()].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

export function displayOrDash(value?: string | null): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : "—";
}

export function isSelf(
  target: Pick<ManagedUser, "username">,
  currentUser: User | null
): boolean {
  if (!currentUser?.username) return false;
  return target.username.trim().toLowerCase() === currentUser.username.trim().toLowerCase();
}

export function hasStatusFlagMismatch(
  user: Pick<ManagedUser, "account_status" | "is_active">
): boolean {
  const expectedActive = user.account_status === "active";
  return expectedActive !== user.is_active;
}

/**
 * Pure UI permission matrix (mirrors the rules the backend must enforce in Phase 2).
 * Shared by both the row action menu and the user details drawer.
 */
export function getUserActionPermissions(
  viewer: User | null,
  target: ManagedUser
): UserActionPermissions {
  const viewerRole = getDefaultRole(viewer);
  const viewerIsSuperAdmin = viewerRole === "developer";
  const targetIsSuperAdmin = getRoleKind(target) === "superadmin";
  const self = isSelf(target, viewer);

  const edit: ActionPermission =
    !viewerIsSuperAdmin && targetIsSuperAdmin
      ? { allowed: false, reason: "Only Super Admins can edit this account." }
      : { allowed: true };

  const changeRole: ActionPermission = self
    ? { allowed: false, reason: "You can't change your own role." }
    : !viewerIsSuperAdmin && targetIsSuperAdmin
    ? { allowed: false, reason: "Only Super Admins can edit this account." }
    : { allowed: true };

  const disable: ActionPermission = self
    ? { allowed: false, reason: "You can't disable your own account." }
    : targetIsSuperAdmin
    ? { allowed: false, reason: "Super Admin accounts can't be disabled here." }
    : { allowed: true };

  const enable: ActionPermission =
    !viewerIsSuperAdmin && targetIsSuperAdmin
      ? { allowed: false, reason: "Only Super Admins can enable this account." }
      : { allowed: true };

  const resetPassword: ActionPermission =
    !viewerIsSuperAdmin && targetIsSuperAdmin
      ? { allowed: false, reason: "Only Super Admins can reset this account's password." }
      : { allowed: true };

  const revokeSessions: ActionPermission =
    !viewerIsSuperAdmin && targetIsSuperAdmin
      ? { allowed: false, reason: "Only Super Admins can revoke sessions for this account." }
      : { allowed: true };

  return {
    view: { allowed: true },
    edit,
    changeRole,
    disable,
    enable,
    resetPassword,
    revokeSessions,
  };
}
