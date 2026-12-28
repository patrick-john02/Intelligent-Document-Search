"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import AutoGraphOutlinedIcon from "@mui/icons-material/AutoGraphOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import QueryStatsOutlinedIcon from "@mui/icons-material/QueryStatsOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import SpeedOutlinedIcon from "@mui/icons-material/SpeedOutlined";
import TravelExploreOutlinedIcon from "@mui/icons-material/TravelExploreOutlined";

const PLANNED_TELEMETRY_STREAMS = [
  {
    title: "Agent Latency & Model Telemetry",
    source: "agent_executions · GET /api/admin/analytics/agent-performance",
    description:
      "Execution time (ms), model breakdown, and success/error rates across archiving and retrieval agents.",
    icon: <SpeedOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Retrieval Evaluation Benchmarks",
    source: "evaluation_bench_marks_runs · GET /api/admin/analytics/benchmarks",
    description:
      "Historical Precision@K, Recall@K, MRR score, task completion rate, and benchmark dataset versions.",
    icon: <QueryStatsOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "ML Cluster Insights",
    source: "ml_analytics_insights · GET /api/admin/analytics/ml-insights",
    description:
      "Division-level thematic clusters, confidence scores, and actionable document gap findings.",
    icon: <AutoGraphOutlinedIcon sx={{ fontSize: 18 }} />,
  },
  {
    title: "Search Funnel & Active Sessions (DAU/MAU)",
    source: "GET /api/admin/analytics/search-metrics · /active-users",
    description:
      "Daily/weekly search query volume, zero-result search rates, and active researcher retention cohorts.",
    icon: <GroupsOutlinedIcon sx={{ fontSize: 18 }} />,
  },
] as const;

export default function PlannedTelemetrySection() {
  return (
    <Paper
      component="section"
      aria-label="Planned analytics telemetry pending backend API"
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 2,
        borderStyle: "dashed",
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      <Stack spacing={2}>
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
          <Stack
            aria-hidden="true"
            sx={{
              width: 36,
              height: 36,
              borderRadius: 1.5,
              alignItems: "center",
              justifyContent: "center",
              bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
              color: "primary.main",
              flexShrink: 0,
            }}
          >
            <TravelExploreOutlinedIcon sx={{ fontSize: 19 }} />
          </Stack>
          <Box>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
                Advanced AI &amp; Search Telemetry
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                icon={<ScheduleOutlinedIcon sx={{ fontSize: 13 }} />}
                label="Pending Backend API"
                sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700 }}
              />
            </Stack>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Upcoming analytics endpoints backed by existing telemetry tables
            </Typography>
          </Box>
        </Stack>

        <Alert severity="info" sx={{ borderRadius: 1.5 }}>
          Temporary display: the schema models <code>agent_executions</code>,{" "}
          <code>evaluation_bench_marks_runs</code>, and <code>ml_analytics_insights</code> exist in
          the backend, but dedicated read endpoints and search/DAU telemetry are not implemented
          yet. No synthetic latency or benchmark figures are fabricated here.
        </Alert>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
            gap: 1.5,
          }}
        >
          {PLANNED_TELEMETRY_STREAMS.map((stream) => (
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
                      fontSize: "0.69rem",
                      display: "block",
                      mb: 0.5,
                      wordBreak: "break-word",
                    }}
                  >
                    {stream.source}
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
