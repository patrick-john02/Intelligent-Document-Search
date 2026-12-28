"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Popover from "@mui/material/Popover";
import Drawer from "@mui/material/Drawer";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Badge from "@mui/material/Badge";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Tooltip from "@mui/material/Tooltip";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemAvatar from "@mui/material/ListItemAvatar";
import ListItemText from "@mui/material/ListItemText";
import Avatar from "@mui/material/Avatar";
import Alert from "@mui/material/Alert";
import Skeleton from "@mui/material/Skeleton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import ToggleButton from "@mui/material/ToggleButton";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { visuallyHidden } from "@mui/utils";

// MUI Icons
import NotificationsRoundedIcon from "@mui/icons-material/NotificationsRounded";
import NotificationsNoneRoundedIcon from "@mui/icons-material/NotificationsNoneRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import FactCheckRoundedIcon from "@mui/icons-material/FactCheckRounded";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import NotificationsOffOutlinedIcon from "@mui/icons-material/NotificationsOffOutlined";

import {
  AppNotification,
  useNotifications,
} from "./notifications/useNotifications";

export type { AppNotification };

export default function NotificationPopover() {
  const theme = useTheme();
  const router = useRouter();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));

  const {
    notifications,
    unreadCount,
    canReview,
    isLoading,
    isFetching,
    error,
    partialError,
    markAsRead,
    markAllAsRead,
    refresh,
  } = useNotifications();

  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  const open = Boolean(anchorEl);
  const panelId = open ? "notification-panel" : undefined;

  const handleOpen = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleMarkAllAsRead = () => {
    markAllAsRead();
    setStatusAnnouncement("All notifications marked as read.");
  };

  const handleRefresh = async () => {
    setStatusAnnouncement("Refreshing notifications.");
    await refresh();
    setStatusAnnouncement("Notifications updated.");
  };

  const handleNotificationClick = (notif: AppNotification) => {
    markAsRead(notif.id);
    if (notif.link) {
      handleClose();
      router.push(notif.link);
    }
  };

  const filteredNotifications =
    filter === "unread" ? notifications.filter((n) => n.unread) : notifications;

  const getNotificationIcon = (type: AppNotification["type"]) => {
    switch (type) {
      case "review":
        return {
          icon: <FactCheckRoundedIcon sx={{ fontSize: 18 }} />,
          color: theme.palette.warning.main,
          bg: alpha(theme.palette.warning.main, 0.12),
        };
      case "process":
        return {
          icon: <CheckCircleRoundedIcon sx={{ fontSize: 18 }} />,
          color: theme.palette.success.main,
          bg: alpha(theme.palette.success.main, 0.12),
        };
      case "warning":
        return {
          icon: <WarningAmberRoundedIcon sx={{ fontSize: 18 }} />,
          color: theme.palette.error.main,
          bg: alpha(theme.palette.error.main, 0.12),
        };
      case "system":
      default:
        return {
          icon: <AutoAwesomeOutlinedIcon sx={{ fontSize: 18 }} />,
          color: theme.palette.primary.main,
          bg: alpha(theme.palette.primary.main, 0.12),
        };
    }
  };

  const triggerLabel =
    unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications";

  const panelContent = (
    <Box
      id={panelId}
      role="region"
      aria-label="Notifications"
      sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}
    >
      {/* Mobile Bottom Sheet Handle */}
      {isMobile && (
        <Box sx={{ display: "flex", justifyContent: "center", pt: 1, pb: 0.25 }}>
          <Box
            aria-hidden="true"
            sx={{
              width: 36,
              height: 4,
              borderRadius: 2,
              bgcolor: "divider",
            }}
          />
        </Box>
      )}

      {/* Visually hidden live status announcements */}
      <Box component="span" role="status" aria-live="polite" sx={visuallyHidden}>
        {statusAnnouncement}
      </Box>

      {/* Header */}
      <Box sx={{ p: 2, pb: 1.5, flexShrink: 0 }}>
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: "center", justifyContent: "space-between", mb: 1.25 }}
        >
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.95rem" }}>
              Notifications
            </Typography>
            {unreadCount > 0 && (
              <Chip
                size="small"
                label={`${unreadCount} new`}
                color="primary"
                sx={{ height: 20, fontSize: "0.7rem", fontWeight: 700 }}
              />
            )}
          </Stack>

          <Stack direction="row" spacing={0.25} sx={{ alignItems: "center", flexShrink: 0 }}>
            {unreadCount > 0 && (
              <Button
                size="small"
                variant="text"
                onClick={handleMarkAllAsRead}
                startIcon={<DoneAllRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  textTransform: "none",
                  fontSize: "0.75rem",
                  py: 0.25,
                  px: 1,
                  fontWeight: 600,
                }}
              >
                Mark all read
              </Button>
            )}

            <Tooltip title="Refresh notifications">
              <span>
                <IconButton
                  size="small"
                  aria-label="Refresh notifications"
                  disabled={isFetching}
                  onClick={() => void handleRefresh()}
                  sx={{ color: "text.secondary" }}
                >
                  <RefreshRoundedIcon
                    sx={{
                      fontSize: 18,
                      animation: isFetching ? "notifSpin 1s linear infinite" : "none",
                      "@keyframes notifSpin": {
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

            <Tooltip title="Close notifications">
              <IconButton
                size="small"
                aria-label="Close notifications"
                onClick={handleClose}
                sx={{ color: "text.secondary" }}
              >
                <CloseRoundedIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        {/* Filter Toggle: All vs Unread */}
        <ToggleButtonGroup
          value={filter}
          exclusive
          aria-label="Filter notifications"
          onChange={(_, val: "all" | "unread" | null) => val && setFilter(val)}
          size="small"
          sx={{
            width: "100%",
            "& .MuiToggleButton-root": {
              flex: 1,
              py: 0.4,
              fontSize: "0.76rem",
              fontWeight: 600,
              textTransform: "none",
            },
          }}
        >
          <ToggleButton value="all">All ({notifications.length})</ToggleButton>
          <ToggleButton value="unread">Unread ({unreadCount})</ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <Divider />

      {/* Partial Failure Banner */}
      {partialError && !error && (
        <Alert
          severity="warning"
          sx={{ borderRadius: 0, py: 0.25, px: 2, fontSize: "0.74rem" }}
          action={
            <Button color="inherit" size="small" onClick={() => void handleRefresh()}>
              Retry
            </Button>
          }
        >
          {partialError}
        </Alert>
      )}

      {/* Notification List / Loading / Error / Empty States */}
      <Box sx={{ flexGrow: 1, overflowY: "auto", minHeight: 0 }}>
        {isLoading ? (
          <Stack spacing={1.5} sx={{ p: 2 }}>
            {Array.from({ length: 3 }).map((_, idx) => (
              <Stack key={idx} direction="row" spacing={1.5} sx={{ alignItems: "flex-start" }}>
                <Skeleton variant="circular" width={32} height={32} />
                <Box sx={{ flex: 1 }}>
                  <Skeleton variant="text" width="60%" height={18} />
                  <Skeleton variant="text" width="90%" height={15} />
                  <Skeleton variant="text" width="35%" height={13} />
                </Box>
              </Stack>
            ))}
          </Stack>
        ) : error ? (
          <Box sx={{ p: 2.5 }}>
            <Alert
              severity="error"
              action={
                <Button color="inherit" size="small" onClick={() => void handleRefresh()}>
                  Retry
                </Button>
              }
            >
              {error}
            </Alert>
          </Box>
        ) : filteredNotifications.length === 0 ? (
          <Box sx={{ py: 5, px: 3, textAlign: "center" }}>
            <NotificationsOffOutlinedIcon sx={{ fontSize: 36, color: "text.secondary", mb: 1 }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 600, fontSize: "0.85rem" }}>
              {filter === "unread" ? "No unread notifications" : "All caught up"}
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.5 }}>
              {filter === "unread"
                ? "You have reviewed all current notifications."
                : "No pending reviews or recent upload updates right now."}
            </Typography>
          </Box>
        ) : (
          <List disablePadding>
            {filteredNotifications.map((notif, index) => {
              const iconConfig = getNotificationIcon(notif.type);
              return (
                <React.Fragment key={notif.id}>
                  <ListItemButton
                    alignItems="flex-start"
                    onClick={() => handleNotificationClick(notif)}
                    sx={{
                      py: 1.5,
                      px: 2,
                      bgcolor: notif.unread
                        ? alpha(theme.palette.primary.main, 0.04)
                        : "transparent",
                      "&:hover": {
                        bgcolor: notif.unread
                          ? alpha(theme.palette.primary.main, 0.08)
                          : "action.hover",
                      },
                    }}
                  >
                    <ListItemAvatar sx={{ minWidth: 42, mt: 0.25 }}>
                      <Avatar
                        sx={{
                          width: 32,
                          height: 32,
                          bgcolor: iconConfig.bg,
                          color: iconConfig.color,
                        }}
                      >
                        {iconConfig.icon}
                      </Avatar>
                    </ListItemAvatar>

                    <ListItemText
                      slotProps={{
                        primary: { component: "div" },
                        secondary: { component: "div" },
                      }}
                      primary={
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ alignItems: "center", justifyContent: "space-between" }}
                        >
                          <Typography
                            variant="body2"
                            sx={{
                              fontWeight: notif.unread ? 700 : 500,
                              fontSize: "0.82rem",
                              color: "text.primary",
                            }}
                          >
                            {notif.unread && (
                              <Box component="span" sx={visuallyHidden}>
                                Unread:{" "}
                              </Box>
                            )}
                            {notif.title}
                          </Typography>
                          {notif.unread && (
                            <Box
                              aria-hidden="true"
                              sx={{
                                width: 7,
                                height: 7,
                                borderRadius: "50%",
                                bgcolor: "primary.main",
                                flexShrink: 0,
                              }}
                            />
                          )}
                        </Stack>
                      }
                      secondary={
                        <Box sx={{ mt: 0.5 }}>
                          <Typography
                            variant="caption"
                            sx={{
                              color: "text.secondary",
                              fontSize: "0.75rem",
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                              lineHeight: 1.35,
                            }}
                          >
                            {notif.message}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              color: "text.secondary",
                              fontSize: "0.7rem",
                              display: "block",
                              mt: 0.5,
                              opacity: 0.85,
                            }}
                          >
                            {notif.metaLabel}
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItemButton>
                  {index < filteredNotifications.length - 1 && <Divider component="li" />}
                </React.Fragment>
              );
            })}
          </List>
        )}
      </Box>

      {/* Footer */}
      <Divider />
      <Box
        sx={{
          p: 1,
          px: 2,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          bgcolor: "background.default",
          flexShrink: 0,
        }}
      >
        <Button
          size="small"
          color="inherit"
          onClick={() => {
            handleClose();
            router.push("/documents");
          }}
          sx={{
            textTransform: "none",
            fontSize: "0.75rem",
            color: "text.secondary",
          }}
        >
          Document Archive
        </Button>

        {canReview && (
          <Button
            size="small"
            onClick={() => {
              handleClose();
              router.push("/archive-review");
            }}
            sx={{
              textTransform: "none",
              fontSize: "0.75rem",
              fontWeight: 600,
            }}
          >
            Review Queue
          </Button>
        )}
      </Box>
    </Box>
  );

  return (
    <>
      <Tooltip title="Notifications">
        <IconButton
          aria-label={triggerLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={handleOpen}
          size="small"
          sx={{
            width: 34,
            height: 34,
            p: 0.75,
            color: "text.secondary",
            border: "1px solid",
            borderColor: open ? "primary.main" : "divider",
            bgcolor: open ? "action.selected" : "transparent",
            "&:hover": { bgcolor: "action.hover", color: "text.primary" },
          }}
        >
          <Badge
            color="error"
            badgeContent={unreadCount}
            max={99}
            sx={{
              "& .MuiBadge-badge": {
                fontSize: "0.66rem",
                height: 16,
                minWidth: 16,
                padding: "0 4px",
              },
            }}
          >
            {unreadCount > 0 ? (
              <NotificationsRoundedIcon sx={{ fontSize: 19, color: "text.primary" }} />
            ) : (
              <NotificationsNoneRoundedIcon sx={{ fontSize: 19 }} />
            )}
          </Badge>
        </IconButton>
      </Tooltip>

      {isMobile ? (
        <Drawer
          anchor="bottom"
          open={open}
          onClose={handleClose}
          slotProps={{
            paper: {
              sx: {
                maxHeight: "75dvh",
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                bgcolor: "background.paper",
                overflow: "hidden",
              },
            },
          }}
        >
          {panelContent}
        </Drawer>
      ) : (
        <Popover
          open={open}
          anchorEl={anchorEl}
          onClose={handleClose}
          anchorOrigin={{
            vertical: "bottom",
            horizontal: "right",
          }}
          transformOrigin={{
            vertical: "top",
            horizontal: "right",
          }}
          slotProps={{
            paper: {
              sx: {
                width: 380,
                maxWidth: "calc(100vw - 32px)",
                maxHeight: "min(520px, calc(100dvh - 88px))",
                mt: 1,
                borderRadius: 2,
                boxShadow: 8,
                border: "1px solid",
                borderColor: "divider",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              },
            },
          }}
        >
          {panelContent}
        </Popover>
      )}
    </>
  );
}
