"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import TimerOutlinedIcon from "@mui/icons-material/TimerOutlined";
import VerifiedUserOutlinedIcon from "@mui/icons-material/VerifiedUserOutlined";

import type { ClearanceLevel } from "@/lib/adminDashboardApi";
import { getIdleTimeoutMs } from "@/lib/session";

const CLEARANCE_LADDER: {
  level: ClearanceLevel;
  rank: number;
  label: string;
  chipColor: "default" | "info" | "warning" | "secondary" | "error";
  description: string;
  icon: React.ReactElement;
}[] = [
  {
    level: "public",
    rank: 0,
    label: "Public",
    chipColor: "default",
    description: "Accessible to all authenticated personnel and public-read grants.",
    icon: <PublicOutlinedIcon sx={{ fontSize: 14 }} />,
  },
  {
    level: "internal",
    rank: 1,
    label: "Internal",
    chipColor: "info",
    description: "Standard operational tier for internal office staff and records.",
    icon: <ShieldOutlinedIcon sx={{ fontSize: 14 }} />,
  },
  {
    level: "confidential",
    rank: 2,
    label: "Confidential",
    chipColor: "warning",
    description: "Sensitive directives, HR filings, and restricted operational memoranda.",
    icon: <LockOutlinedIcon sx={{ fontSize: 14 }} />,
  },
  {
    level: "secret",
    rank: 3,
    label: "Secret",
    chipColor: "secondary",
    description: "Elevated clearance required; excluded from lower-tier search, RAG, and downloads.",
    icon: <LockOutlinedIcon sx={{ fontSize: 14 }} />,
  },
  {
    level: "top_secret",
    rank: 4,
    label: "Top Secret",
    chipColor: "error",
    description: "Highest hierarchical clearance tier; accessible only to top-cleared authorities and Super Admins.",
    icon: <SecurityOutlinedIcon sx={{ fontSize: 14 }} />,
  },
];

export default function SecurityPolicySection() {
  const idleMinutes = Math.max(1, Math.round(getIdleTimeoutMs() / 60_000));

  return (
    <Stack spacing={2.5}>
      {/* 1. Accurate 5-Tier Security Clearance Ladder */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={2}>
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              justifyContent: "space-between",
              alignItems: { xs: "flex-start", sm: "center" },
              gap: 1,
            }}
          >
            <Box>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Security Clearance Tier Hierarchy
                </Typography>
                <Chip
                  size="small"
                  variant="outlined"
                  label="Backend Enforced · 5 Tiers"
                  sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                />
              </Stack>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Hierarchical access control enforced across archive listing, hybrid search, AI
                citations, physical locator, and file downloads (higher tiers include subordinate
                levels).
              </Typography>
            </Box>

            <Button
              size="small"
              variant="outlined"
              component={Link}
              href="/admin/audit"
              endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
              sx={{ flexShrink: 0 }}
            >
              Open Audit Trail
            </Button>
          </Box>

          <Stack spacing={1.25} role="list" aria-label="Security clearance tiers">
            {CLEARANCE_LADDER.map((tier) => (
              <Paper
                key={tier.level}
                role="listitem"
                variant="outlined"
                sx={{
                  p: 1.5,
                  borderRadius: 1.5,
                  bgcolor: "background.default",
                  borderColor: "divider",
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  alignItems: { xs: "flex-start", sm: "center" },
                  justifyContent: "space-between",
                  gap: 1.25,
                }}
              >
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>
                  <Chip
                    size="small"
                    variant="outlined"
                    label={`Tier ${tier.rank}`}
                    sx={{
                      height: 22,
                      fontSize: "0.68rem",
                      fontWeight: 700,
                      fontFamily: "monospace",
                      borderRadius: 1,
                    }}
                  />
                  <Chip
                    size="small"
                    variant="outlined"
                    color={tier.chipColor}
                    icon={tier.icon}
                    label={tier.label}
                    sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700, borderRadius: 1 }}
                  />
                </Stack>

                <Typography
                  variant="caption"
                  sx={{
                    color: "text.secondary",
                    fontSize: "0.76rem",
                    textAlign: { xs: "left", sm: "right" },
                  }}
                >
                  {tier.description}
                </Typography>
              </Paper>
            ))}
          </Stack>
        </Stack>
      </Paper>

      {/* 2. Active Authentication & Session Policy */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={2}>
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
              Authentication &amp; Session Guardrails
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
              Live session timeout and token lifecycle currently enforced for this environment.
            </Typography>
          </Box>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              gap: 1.5,
            }}
          >
            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "background.default" }}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
                <Stack
                  aria-hidden="true"
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 1.5,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    bgcolor: (t) => alpha(t.palette.primary.main, 0.1),
                    color: "primary.main",
                  }}
                >
                  <TimerOutlinedIcon sx={{ fontSize: 18 }} />
                </Stack>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                    Inactivity Session Auto-Logout
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 800, my: 0.25 }}>
                    {idleMinutes} Minutes
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    Server-issued idle limit with a 2-minute warning dialog and cross-tab logout
                    sync.
                  </Typography>
                </Box>
              </Stack>
            </Paper>

            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "background.default" }}>
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
                <Stack
                  aria-hidden="true"
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: 1.5,
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                    bgcolor: (t) => alpha(t.palette.success.main, 0.1),
                    color: "success.main",
                  }}
                >
                  <VerifiedUserOutlinedIcon sx={{ fontSize: 18 }} />
                </Stack>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                    Token Storage &amp; Refresh Rotation
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 800, my: 0.25 }}>
                    In-Memory JWT + HttpOnly Cookie
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    Access tokens stay in memory only (never localStorage) and rotate via HttpOnly
                    refresh sessions.
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          </Box>

          <Alert
            severity="info"
            icon={<ScheduleOutlinedIcon sx={{ fontSize: 18 }} />}
            sx={{
              borderRadius: 1.5,
              borderStyle: "dashed",
              borderWidth: 1,
              borderColor: "divider",
              "& .MuiAlert-message": { fontSize: "0.78rem" },
            }}
          >
            <strong>Enterprise Hardening Controls (Pending Backend API):</strong> Configurable
            TOTP 2FA enforcement, dynamic confidential PDF watermarking, IP allowlists, and
            editable session timeout overrides are not yet exposed by the backend and are
            intentionally omitted until server-side enforcement is implemented.
          </Alert>
        </Stack>
      </Paper>
    </Stack>
  );
}
