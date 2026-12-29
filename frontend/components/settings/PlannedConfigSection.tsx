"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import DeleteSweepOutlinedIcon from "@mui/icons-material/DeleteSweepOutlined";
import NotificationsOutlinedIcon from "@mui/icons-material/NotificationsOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";

const PLANNED_SETTINGS_STREAMS = [
  {
    title: "Organization Identity & Branding",
    endpoint: "GET / PATCH /api/admin/settings",
    description:
      "Persisted agency name, office code, default intake clearance, date formatting, and fiscal cycle settings.",
    icon: <BusinessOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Live Runtime & AI Model Telemetry",
    endpoint: "GET /api/admin/settings/runtime",
    description:
      "Secret-free visibility into active LLM/vision models, embedding/reranker providers, and configurable OCR/duplicate review thresholds.",
    icon: <AutoAwesomeOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Retention & Vault Quarantine Schedules",
    endpoint: "office_settings · retention_policy",
    description:
      "Configurable statutory retention periods, soft-delete quarantine durations, and audited disposition workflows.",
    icon: <DeleteSweepOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Outgoing Webhooks & Event Delivery",
    endpoint: "SSRF-safe webhook registry + Celery delivery",
    description:
      "HMAC-signed outgoing notifications for archive proposals, duplicate warnings, and indexed records with retry logging.",
    icon: <NotificationsOutlinedIcon sx={{ fontSize: 18 }} />,
  },
] as const;

export default function PlannedConfigSection() {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 3 },
        borderRadius: 2,
        borderStyle: "dashed",
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      <Stack spacing={2.25}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
          <Stack
            aria-hidden="true"
            sx={{
              width: 38,
              height: 38,
              borderRadius: 1.5,
              alignItems: "center",
              justifyContent: "center",
              bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
              color: "primary.main",
              flexShrink: 0,
            }}
          >
            <TuneRoundedIcon sx={{ fontSize: 20 }} />
          </Stack>
          <Box>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                AI Pipeline, Retention &amp; Integrations
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                icon={<ScheduleOutlinedIcon sx={{ fontSize: 13 }} />}
                label="Pending Backend API"
                sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700 }}
              />
            </Stack>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
              Currently configured via backend environment variables (<code>core/configurations.py</code>)
            </Typography>
          </Box>
        </Stack>

        <Alert severity="info" sx={{ borderRadius: 1.5 }}>
          Temporary display: editable organization profile, AI threshold tuning, retention
          automation, and webhook delivery require persisted backend configuration endpoints (
          <code>GET/PATCH /api/admin/settings</code> and{" "}
          <code>GET /api/admin/settings/runtime</code>). Unpersisted controls have been removed so
          administrators are never shown false save confirmations.
        </Alert>

        <Divider />

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 1.5,
          }}
        >
          {PLANNED_SETTINGS_STREAMS.map((stream) => (
            <Paper
              key={stream.title}
              variant="outlined"
              sx={{
                p: 1.75,
                borderRadius: 1.5,
                bgcolor: "background.default",
                borderColor: "divider",
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
                <Box
                  aria-hidden="true"
                  sx={{
                    mt: 0.25,
                    color: "text.secondary",
                    display: "flex",
                    alignItems: "center",
                    flexShrink: 0,
                  }}
                >
                  {stream.icon}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                    {stream.title}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      color: "primary.main",
                      fontFamily: "monospace",
                      fontSize: "0.7rem",
                      display: "block",
                      mb: 0.5,
                    }}
                  >
                    {stream.endpoint}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    {stream.description}
                  </Typography>
                </Box>
              </Stack>
            </Paper>
          ))}
        </Box>
      </Stack>
    </Paper>
  );
}
