"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useColorScheme } from "@mui/material/styles";

import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import PersonOutlineRoundedIcon from "@mui/icons-material/PersonOutlineRounded";
import SettingsBrightnessOutlinedIcon from "@mui/icons-material/SettingsBrightnessOutlined";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";

import type { User } from "@/context/AuthContext";
import { getIdleTimeoutMs } from "@/lib/session";

interface PersonalPreferencesCardProps {
  user: User | null;
  showAdminRestrictionNotice?: boolean;
}

const emptySubscribe = () => () => {};

export default function PersonalPreferencesCard({
  user,
  showAdminRestrictionNotice = false,
}: PersonalPreferencesCardProps) {
  const { mode, setMode } = useColorScheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const idleMinutes = Math.max(1, Math.round(getIdleTimeoutMs() / 60_000));
  const fullName = user
    ? [user.first_name, user.last_name].filter(Boolean).join(" ").trim() || user.username
    : "Signed-in user";

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 840 }}>
      {showAdminRestrictionNotice && (
        <Alert severity="info" sx={{ borderRadius: 2 }}>
          Office administration controls (category management, office directory, and system
          policies) are restricted to authorized administrators. You can manage your display
          preferences and account profile below.
        </Alert>
      )}

      {/* Appearance Preference */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={1.75}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
              Display &amp; Appearance
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
              Choose how the workspace theme appears on this device. Saved locally in your browser.
            </Typography>
          </Box>

          <Box>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={mounted ? mode || "system" : "system"}
              onChange={(_, next: "light" | "dark" | "system" | null) => {
                if (next) setMode(next);
              }}
              aria-label="Workspace color scheme"
              sx={{
                "& .MuiToggleButton-root": {
                  px: 1.75,
                  py: 0.75,
                  gap: 0.75,
                  fontSize: "0.8rem",
                  fontWeight: 600,
                },
              }}
            >
              <ToggleButton value="light">
                <LightModeOutlinedIcon sx={{ fontSize: 16 }} />
                Light
              </ToggleButton>
              <ToggleButton value="dark">
                <DarkModeOutlinedIcon sx={{ fontSize: 16 }} />
                Dark
              </ToggleButton>
              <ToggleButton value="system">
                <SettingsBrightnessOutlinedIcon sx={{ fontSize: 16 }} />
                System
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        </Stack>
      </Paper>

      {/* Account & Session Info */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={1.75}>
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", sm: "center" },
              gap: 1.25,
            }}
          >
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                Account &amp; Active Session
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Signed in as {fullName}
                {user?.office ? ` · ${user.office}` : ""}
              </Typography>
            </Box>

            <Button
              size="small"
              variant="outlined"
              component={Link}
              href="/profile"
              startIcon={<PersonOutlineRoundedIcon sx={{ fontSize: 16 }} />}
            >
              Open My Profile
            </Button>
          </Box>

          <Paper
            variant="outlined"
            sx={{
              p: 1.5,
              borderRadius: 1.5,
              bgcolor: "background.default",
              display: "flex",
              alignItems: "center",
              gap: 1.25,
            }}
          >
            <TimerOutlinedIcon sx={{ fontSize: 18, color: "text.secondary", flexShrink: 0 }} />
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Your session automatically locks after{" "}
              <strong>{idleMinutes} minutes</strong> of inactivity with a 2-minute warning prompt.
            </Typography>
          </Paper>
        </Stack>
      </Paper>
    </Stack>
  );
}
