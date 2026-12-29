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

import DnsOutlinedIcon from "@mui/icons-material/DnsOutlined";
import HubOutlinedIcon from "@mui/icons-material/HubOutlined";
import MemoryOutlinedIcon from "@mui/icons-material/MemoryOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";

const PLANNED_TELEMETRY_MODULES = [
  {
    title: "PostgreSQL Connectivity, Pool & Schema Revision",
    endpoint: "postgres · pools.sqlalchemy · pools.langgraph_checkpointer",
    description:
      "Live SELECT 1 ping latency, active/idle connections, SQLAlchemy + LangGraph AsyncConnectionPool utilization, database size, and current Alembic migration revision.",
    icon: <DnsOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "PGVector Extension & Dimension Parity Check",
    endpoint: "pgvector · langchain_pg_embedding · vector_dims()",
    description:
      "Verifies pgvector extension version, HNSW/IVFFlat vector indexes, total embedding count, and flags 768-dim vs 1024-dim mismatches before search breaks.",
    icon: <HubOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Relational vs. Vector Index Parity",
    endpoint: "index_parity · document_chunks vs langchain_pg_embedding",
    description:
      "Detects indexed document versions missing chunks or vector embeddings as well as orphaned embeddings left behind after failed or superseded runs.",
    icon: <TableChartOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Core Table Footprint & Redis Broker Ping",
    endpoint: "tables[] (allowlisted) · redis.ping (Upstash-safe)",
    description:
      "Row estimates and total/index disk footprint for core archive tables plus a lightweight Redis broker PING without Celery remote-control broadcasts.",
    icon: <MemoryOutlinedIcon sx={{ fontSize: 18 }} />,
  },
] as const;

export default function DatabaseTelemetryPlaceholder() {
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
            <StorageOutlinedIcon sx={{ fontSize: 20 }} />
          </Stack>
          <Box>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                PostgreSQL, PGVector &amp; Redis Low-Level Telemetry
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
              Awaiting Super Admin read-only endpoint <code>GET /api/developer/database/health</code>
            </Typography>
          </Box>
        </Stack>

        <Alert severity="info" sx={{ borderRadius: 1.5 }}>
          Temporary display: live PostgreSQL connection pool metrics, <code>pgvector</code>{" "}
          dimension/orphan parity checks, table sizes, Alembic revision, and Redis broker ping will
          populate here once <code>GET /api/developer/database/health</code> is implemented. No
          synthetic latency numbers or mock chunk counts are shown.
        </Alert>

        <Divider />

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 1.5,
          }}
        >
          {PLANNED_TELEMETRY_MODULES.map((mod) => (
            <Paper
              key={mod.title}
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
                  {mod.icon}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                    {mod.title}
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
                    {mod.endpoint}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    {mod.description}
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
