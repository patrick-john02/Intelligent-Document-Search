"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import GppGoodOutlinedIcon from "@mui/icons-material/GppGoodOutlined";
import HistoryToggleOffOutlinedIcon from "@mui/icons-material/HistoryToggleOffOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PolicyOutlinedIcon from "@mui/icons-material/PolicyOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import VerifiedOutlinedIcon from "@mui/icons-material/VerifiedOutlined";

const PLANNED_AUDIT_STREAMS = [
  {
    title: "Access Granted & Denied Events",
    endpoint: "document_audit_logs · access_granted",
    description:
      "Append-only log of document previews, searches, and authorization denials with actor, timestamp, and request metadata.",
    icon: <LockOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "File Downloads & Custody Transfers",
    endpoint: "GET /api/documents/version/{id}/download",
    description:
      "Tracks every version download and physical shelf location update for chain-of-custody verification.",
    icon: <VerifiedOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Clearance & Declassification Approvals",
    endpoint: "clearance_request_id · records authority",
    description:
      "Records clearance tier promotions, declassification approvals, and per-document grant revocations.",
    icon: <GppGoodOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Soft-Delete, Restore & Legacy Recovery",
    endpoint: "conversation_id · retention lifecycle",
    description:
      "Captures Retention Vault deletions, restorations, and legacy AI conversation recovery actions.",
    icon: <HistoryToggleOffOutlinedIcon sx={{ fontSize: 18 }} />,
  },
] as const;

export default function AccessEventsPlaceholder() {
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
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "flex-start", sm: "center" },
            gap: 1.5,
          }}
        >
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
              <PolicyOutlinedIcon sx={{ fontSize: 20 }} />
            </Stack>
            <Box>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Access &amp; Security Event Trail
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
                Planned immutable feed from <code>document_audit_logs</code> (Phase 1 M4)
              </Typography>
            </Box>
          </Stack>

          <Tooltip title="Awaiting GET /api/admin/audit/logs/export">
            <span>
              <Button
                size="small"
                variant="outlined"
                disabled
                startIcon={<DownloadOutlinedIcon sx={{ fontSize: 16 }} />}
              >
                Export Audit Log
              </Button>
            </span>
          </Tooltip>
        </Box>

        <Alert severity="info" sx={{ borderRadius: 1.5 }}>
          Temporary display: the database table <code>document_audit_logs</code> exists, but event
          recording and query endpoints (<code>GET /api/admin/audit/logs</code> and{" "}
          <code>GET /api/admin/audit/logs/export</code>) are not implemented yet. No placeholder
          events or synthetic IP logs are shown here.
        </Alert>

        <Divider />

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 1.5,
          }}
        >
          {PLANNED_AUDIT_STREAMS.map((stream) => (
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
