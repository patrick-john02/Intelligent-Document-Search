"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole, DashboardRole } from "./dashboard/types";
import { MAIN_NAV_ITEMS, SECONDARY_NAV_ITEMS } from "./dashboard/navigationConfig";
import { listQueue, ARCHIVE_REVIEW_CHANGED } from "@/lib/archiveReviewApi";
import { queryKeys, STALE_TIMES } from "@/lib/queryKeys";

interface MenuContentProps {
  currentRole?: DashboardRole;
}

export default function MenuContent({ currentRole }: MenuContentProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  // If role is passed as prop (e.g. from RoleSwitcherBar in design mode), use it;
  // otherwise determine from logged-in user!
  const effectiveRole: DashboardRole = currentRole || getDefaultRole(user);

  // Dynamic Section Labels based on Role
  const primaryHeader =
    effectiveRole === "admin"
      ? "Administration"
      : effectiveRole === "developer"
      ? "System Engineering"
      : "Records & Search";

  const secondaryHeader =
    effectiveRole === "staff" ? "My Workspace" : "System & Settings";

  // Share pending queue cache with NotificationPopover to avoid duplicate requests
  const canReview = Boolean(user) && (effectiveRole === "staff" || effectiveRole === "admin");
  const pendingQuery = useQuery({
    queryKey: queryKeys.archiveReview.queue("pending", 200),
    queryFn: () => listQueue("pending", 200),
    enabled: canReview,
    staleTime: STALE_TIMES.archiveReviewQueue,
  });
  const pendingCount = pendingQuery.data?.length ?? 0;

  useEffect(() => {
    if (!canReview) return;
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.archiveReview.all });
    };
    window.addEventListener(ARCHIVE_REVIEW_CHANGED, refresh);
    return () => window.removeEventListener(ARCHIVE_REVIEW_CHANGED, refresh);
  }, [canReview, queryClient]);

  // Filter items matching the effective role (+ live badge on "Archive Review")
  const visiblePrimary = MAIN_NAV_ITEMS.filter((item) =>
    item.roles.includes(effectiveRole)
  ).map((item) =>
    item.path === "/archive-review"
      ? { ...item, badge: pendingCount > 0 ? String(pendingCount) : undefined }
      : item
  );

  const visibleSecondary = SECONDARY_NAV_ITEMS.filter((item) =>
    item.roles.includes(effectiveRole)
  );

  return (
    <Stack sx={{ flexGrow: 1, p: 1, justifyContent: "space-between" }}>
      {/* 1. Primary Role-Based Navigation */}
      <List dense disablePadding>
        <ListSubheader
          sx={{
            bgcolor: "transparent",
            fontSize: "0.7rem",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
            color: "text.secondary",
            px: 1.5,
            py: 0.5,
            lineHeight: "24px",
          }}
        >
          {primaryHeader}
        </ListSubheader>

        {visiblePrimary.map((item) => {
          const isActive = pathname === item.path;
          return (
            <ListItem key={item.text} disablePadding sx={{ display: "block", mb: 0.5 }}>
              <ListItemButton
                component={Link}
                href={item.path}
                selected={isActive}
                sx={{
                  borderRadius: 2,
                  px: 1.5,
                  py: 0.75,
                  "&.Mui-selected": {
                    bgcolor: "action.selected",
                    color: "primary.main",
                    fontWeight: 700,
                    "& .MuiListItemIcon-root": {
                      color: "primary.main",
                    },
                  },
                }}
              >
                <ListItemIcon
                  sx={{
                    minWidth: 34,
                    color: isActive ? "primary.main" : "text.secondary",
                  }}
                >
                  {item.icon}
                </ListItemIcon>
                <ListItemText
                  primary={item.text}
                  slotProps={{
                    primary: {
                      sx: {
                        fontSize: "0.84rem",
                        fontWeight: isActive ? 700 : 500,
                      },
                    },
                  }}
                />
                {item.badge && (
                  <Chip
                    label={item.badge}
                    size="small"
                    color={item.badge === "AI" ? "primary" : "default"}
                    sx={{
                      height: 18,
                      fontSize: "0.65rem",
                      fontWeight: 700,
                      borderRadius: 1,
                    }}
                  />
                )}
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>

      {/* 2. Secondary Role-Based Navigation */}
      {visibleSecondary.length > 0 && (
        <List dense disablePadding sx={{ mt: 2 }}>
          <ListSubheader
            sx={{
              bgcolor: "transparent",
              fontSize: "0.7rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: "text.secondary",
              px: 1.5,
              py: 0.5,
              lineHeight: "24px",
            }}
          >
            {secondaryHeader}
          </ListSubheader>

          {visibleSecondary.map((item) => {
            const isActive = pathname === item.path;
            return (
              <ListItem key={item.text} disablePadding sx={{ display: "block", mb: 0.5 }}>
                <ListItemButton
                  component={Link}
                  href={item.path}
                  selected={isActive}
                  sx={{
                    borderRadius: 2,
                    px: 1.5,
                    py: 0.75,
                    "&.Mui-selected": {
                      bgcolor: "action.selected",
                      color: "primary.main",
                      fontWeight: 700,
                      "& .MuiListItemIcon-root": {
                        color: "primary.main",
                      },
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: 34,
                      color: isActive ? "primary.main" : "text.secondary",
                    }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={item.text}
                    slotProps={{
                      primary: {
                        sx: {
                          fontSize: "0.84rem",
                          fontWeight: isActive ? 700 : 500,
                        },
                      },
                    }}
                  />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      )}
    </Stack>
  );
}