"use client";

import React from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";

import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import HubOutlinedIcon from "@mui/icons-material/HubOutlined";
import MemoryOutlinedIcon from "@mui/icons-material/MemoryOutlined";
import RemoveCircleOutlineRoundedIcon from "@mui/icons-material/RemoveCircleOutlineRounded";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";

import type { RuntimeSettingsResponse } from "@/lib/adminDashboardApi";
import type { HealthSectionState } from "./useDatabaseHealth";

interface VectorTopologySectionProps {
  runtime: HealthSectionState<RuntimeSettingsResponse | null>;
  expectedDimensions: number | null;
  onRetry: () => void;
}

function ConfigRow({ label, value, monospace = false }: { label: string; value: string; monospace?: boolean }) {
  return (
    <Box
      sx={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 2,
      }}
    >
      <Typography variant="caption" sx={{ color: "text.secondary", flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography
        variant="caption"
        sx={{
          fontWeight: 700,
          textAlign: "right",
          wordBreak: "break-word",
          ...(monospace && { fontFamily: "monospace", fontSize: "0.74rem" }),
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

export default function VectorTopologySection({
  runtime,
  expectedDimensions,
  onRetry,
}: VectorTopologySectionProps) {
  const data = runtime.data;
  const ai = data?.ai_pipeline;

  if (runtime.error && !data) {
    return (
      <Alert
        severity="error"
        sx={{ borderRadius: 2 }}
        action={
          <Button color="inherit" size="small" onClick={onRetry}>
            Retry
          </Button>
        }
      >
        Could not load runtime vector and retrieval configuration: {runtime.error}
      </Alert>
    );
  }

  if (runtime.isLoading && !data) {
    return (
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          gap: 2,
        }}
      >
        {Array.from({ length: 4 }).map((_, idx) => (
          <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
            <Skeleton variant="text" width="55%" height={24} />
            <Skeleton variant="text" width="85%" height={16} sx={{ mb: 1.5 }} />
            <Stack spacing={1}>
              <Skeleton variant="rounded" height={24} />
              <Skeleton variant="rounded" height={24} />
              <Skeleton variant="rounded" height={24} />
            </Stack>
          </Paper>
        ))}
      </Box>
    );
  }

  if (!data || !ai) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: "center", borderRadius: 2 }}>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          No runtime configuration telemetry returned by the server.
        </Typography>
      </Paper>
    );
  }

  const maxUploadMiB = Math.round(data.max_upload_bytes / (1024 * 1024));

  return (
    <Stack spacing={2.5}>
      {runtime.error && (
        <Alert
          severity="warning"
          sx={{ borderRadius: 2 }}
          action={
            <Button color="inherit" size="small" onClick={onRetry}>
              Retry
            </Button>
          }
        >
          Showing cached runtime configuration — latest refresh failed: {runtime.error}
        </Alert>
      )}

      {/* Embedding Dimension Parity Safety Notice */}
      <Alert
        severity="warning"
        icon={<WarningAmberRoundedIcon sx={{ fontSize: 19 }} />}
        sx={{ borderRadius: 2, "& .MuiAlert-message": { fontSize: "0.8rem" } }}
      >
        <strong>PGVector Dimension Guardrail:</strong> Active embedding provider is{" "}
        <code>{ai.embedding_provider}</code> (<code>{ai.embedding_model}</code>, expected{" "}
        <strong>{expectedDimensions ?? "—"}-dim</strong> vectors in{" "}
        <code>langchain_pg_embedding</code>). Switching between Ollama (768-dim) and Cloudflare
        (1024-dim) requires re-embedding stored vectors first or hybrid semantic search will fail.
      </Alert>

      {/* 2x2 Runtime Stack Cards */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
          gap: 2,
        }}
      >
        {/* 1. PGVector & Embeddings */}
        <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2, bgcolor: "background.default" }}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", justifyContent: "space-between" }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Stack
                  aria-hidden="true"
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: 1.5,
                    alignItems: "center",
                    justifyContent: "center",
                    bgcolor: (t) => alpha(t.palette.info.main, 0.12),
                    color: "info.main",
                  }}
                >
                  <HubOutlinedIcon sx={{ fontSize: 18 }} />
                </Stack>
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                  PGVector &amp; Embedding Engine
                </Typography>
              </Stack>
              <Chip
                size="small"
                variant="outlined"
                color="info"
                label={`${expectedDimensions ?? "—"} dims`}
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Stack>
            <Divider />
            <Stack spacing={1}>
              <ConfigRow label="Vector Store Backend" value="PostgreSQL (langchain_postgres PGVector)" />
              <ConfigRow label="Embedding Provider" value={ai.embedding_provider} monospace />
              <ConfigRow label="Embedding Model" value={ai.embedding_model} monospace />
              <ConfigRow
                label="Expected Vector Size"
                value={expectedDimensions ? `${expectedDimensions} dimensions` : "—"}
              />
            </Stack>
          </Stack>
        </Paper>

        {/* 2. Reranker Stage */}
        <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2, bgcolor: "background.default" }}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", justifyContent: "space-between" }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Stack
                  aria-hidden="true"
                  sx={{
                    width: 32,
                    height: 32,
                    borderRadius: 1.5,
                    alignItems: "center",
                    justifyContent: "center",
                    bgcolor: (t) =>
                      alpha(
                        ai.reranker_enabled ? t.palette.success.main : t.palette.warning.main,
                        0.12
                      ),
                    color: ai.reranker_enabled ? "success.main" : "warning.main",
                  }}
                >
                  <MemoryOutlinedIcon sx={{ fontSize: 18 }} />
                </Stack>
                <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                  Hybrid Retrieval Reranker
                </Typography>
              </Stack>
              <Chip
                size="small"
                variant="outlined"
                color={ai.reranker_enabled ? "success" : "warning"}
                icon={
                  ai.reranker_enabled ? (
                    <CheckCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />
                  ) : (
                    <RemoveCircleOutlineRoundedIcon sx={{ fontSize: 13 }} />
                  )
                }
                label={ai.reranker_enabled ? "Enabled" : "Disabled"}
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Stack>
            <Divider />
            <Stack spacing={1}>
              <ConfigRow label="Reranker Provider" value={ai.reranker_provider} monospace />
              <ConfigRow label="Reranker Model" value={ai.reranker_model} monospace />
              <ConfigRow label="Lexical Search Index" value="PostgreSQL TSVECTOR (english)" />
              <ConfigRow label="Reporting Timezone" value={data.reporting_timezone} monospace />
            </Stack>
          </Stack>
        </Paper>

        {/* 3. Active LLM & Vision Models */}
        <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2, bgcolor: "background.default" }}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Stack
                aria-hidden="true"
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: 1.5,
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: (t) => alpha(t.palette.primary.main, 0.1),
                  color: "primary.main",
                }}
              >
                <AutoAwesomeOutlinedIcon sx={{ fontSize: 18 }} />
              </Stack>
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                Active Agent Models
              </Typography>
            </Stack>
            <Divider />
            <Stack spacing={1}>
              <ConfigRow label="Supervisor Model" value={ai.supervisor_model} monospace />
              <ConfigRow label="Chat / Analysis Model" value={ai.chat_model} monospace />
              <ConfigRow label="Vision / OCR Model" value={ai.vision_model} monospace />
              <ConfigRow
                label="Clearance Tiers Enforced"
                value={`${data.clearance_levels.length} hierarchical tiers`}
              />
            </Stack>
          </Stack>
        </Paper>

        {/* 4. Tool Routing & Ingestion Guardrails */}
        <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2, bgcolor: "background.default" }}>
          <Stack spacing={1.5}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <Stack
                aria-hidden="true"
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: 1.5,
                  alignItems: "center",
                  justifyContent: "center",
                  bgcolor: (t) => alpha(t.palette.primary.main, 0.1),
                  color: "primary.main",
                }}
              >
                <StorageOutlinedIcon sx={{ fontSize: 18 }} />
              </Stack>
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                Tool Sources &amp; Ingestion Limits
              </Typography>
            </Stack>
            <Divider />
            <Stack spacing={1}>
              <ConfigRow label="Default Tools Source" value={ai.tools_source} monospace />
              <ConfigRow label="Researcher Tools" value={ai.researcher_tools_source} monospace />
              <ConfigRow label="Document Analysis Tools" value={ai.doc_analysis_tools_source} monospace />
              <ConfigRow label="Duplicate Check Source" value={ai.duplicates_source} monospace />
              <ConfigRow
                label="Upload Ceiling"
                value={`${maxUploadMiB} MiB (${data.allowed_upload_extensions.length} formats)`}
              />
            </Stack>
          </Stack>
        </Paper>
      </Box>
    </Stack>
  );
}
