"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import StorageOutlinedIcon from "@mui/icons-material/StorageOutlined";

import type { OfficeActivity } from "@/lib/adminDashboardApi";
import { ALLOWED_UPLOAD_EXTENSIONS, MAX_UPLOAD_BYTES } from "@/lib/documentsApi";
import type { SettingsSectionState } from "./useOfficeSettings";

interface OfficeOverviewSectionProps {
  officeActivity: SettingsSectionState<OfficeActivity[]>;
  onRetryOffices: () => void;
}

const MAX_UPLOAD_MIB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

export default function OfficeOverviewSection({
  officeActivity,
  onRetryOffices,
}: OfficeOverviewSectionProps) {
  const totalPersonnel = officeActivity.data.reduce((sum, row) => sum + row.active_personnel, 0);
  const totalUploads = officeActivity.data.reduce((sum, row) => sum + row.uploaded_versions, 0);

  return (
    <Stack spacing={2.5}>
      {/* 1. Enforced Ingestion & Runtime Guardrails */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={2}>
          <Box>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                Enforced Ingestion &amp; Regional Guardrails
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label="Server-Enforced · Read-Only"
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Stack>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
              Active upload limits and reporting parameters enforced by the FastAPI backend.
            </Typography>
          </Box>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
              gap: 1.5,
            }}
          >
            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "background.default" }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <CloudUploadOutlinedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", textTransform: "uppercase" }}>
                  Max File Ceiling
                </Typography>
              </Stack>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                {MAX_UPLOAD_MIB} MiB
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Per uploaded file (<code>MAX_UPLOAD_BYTES</code>)
              </Typography>
            </Paper>

            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "background.default" }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <PublicOutlinedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", textTransform: "uppercase" }}>
                  Reporting Timezone
                </Typography>
              </Stack>
              <Typography variant="h6" sx={{ fontWeight: 800 }}>
                Asia/Manila
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                UTC+08:00 for audit &amp; analytics rollups
              </Typography>
            </Paper>

            <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "background.default" }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.5 }}>
                <StorageOutlinedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", textTransform: "uppercase" }}>
                  Shelf Coordinate Format
                </Typography>
              </Stack>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, mt: 0.35 }}>
                Cabinet • Shelf • Binder
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Shared across Upload, Archive &amp; Locator
              </Typography>
            </Paper>
          </Box>

          <Box>
            <Typography
              variant="caption"
              sx={{
                fontWeight: 700,
                textTransform: "uppercase",
                color: "text.secondary",
                display: "block",
                mb: 0.85,
              }}
            >
              Accepted Upload File Extensions ({ALLOWED_UPLOAD_EXTENSIONS.length})
            </Typography>
            <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
              {ALLOWED_UPLOAD_EXTENSIONS.map((ext) => (
                <Chip
                  key={ext}
                  size="small"
                  variant="outlined"
                  label={`.${ext}`}
                  sx={{
                    height: 22,
                    fontSize: "0.72rem",
                    fontFamily: "monospace",
                    fontWeight: 700,
                    borderRadius: 1,
                  }}
                />
              ))}
            </Stack>
          </Box>
        </Stack>
      </Paper>

      {/* 2. Active Offices & Units Directory (Live API) */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={2}>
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
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Active Offices &amp; Operating Units
                </Typography>
                {!officeActivity.isLoading && !officeActivity.error && (
                  <Chip
                    size="small"
                    variant="outlined"
                    color="primary"
                    label={`${officeActivity.data.length} Offices · ${totalPersonnel} Active Personnel`}
                    sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                  />
                )}
              </Stack>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Live directory derived from registered personnel accounts and uploaded document
                versions ({totalUploads} total versions).
              </Typography>
            </Box>

            <Button
              size="small"
              variant="outlined"
              component={Link}
              href="/admin/users"
              endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
              sx={{ flexShrink: 0 }}
            >
              Manage Personnel
            </Button>
          </Box>

          {officeActivity.error && (
            <Alert
              severity="error"
              sx={{ borderRadius: 1.5 }}
              action={
                <Button color="inherit" size="small" onClick={onRetryOffices}>
                  Retry
                </Button>
              }
            >
              Could not load active office directory: {officeActivity.error}
            </Alert>
          )}

          {officeActivity.isLoading && officeActivity.data.length === 0 ? (
            <Stack spacing={1.25}>
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={42} />
              ))}
            </Stack>
          ) : officeActivity.error && officeActivity.data.length === 0 ? null : officeActivity.data.length === 0 ? (
            <Box
              sx={{
                p: 3.5,
                textAlign: "center",
                border: "1px dashed",
                borderColor: "divider",
                borderRadius: 1.5,
              }}
            >
              <BusinessOutlinedIcon sx={{ fontSize: 36, color: "text.disabled", mb: 0.75 }} />
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                No office assignments recorded yet.
              </Typography>
            </Box>
          ) : (
            <>
              {/* Mobile Cards */}
              <Stack
                spacing={1.25}
                role="list"
                aria-label="Active offices"
                sx={{ display: { xs: "flex", md: "none" } }}
              >
                {officeActivity.data.map((row) => (
                  <Paper
                    key={row.office ?? "__unspecified__"}
                    role="listitem"
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: 1.5, bgcolor: "background.default" }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                      {row.office || "Unspecified Office"}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.25 }}>
                      {row.active_personnel} active personnel · {row.uploaded_versions} uploaded
                      versions
                    </Typography>
                  </Paper>
                ))}
              </Stack>

              {/* Desktop Table */}
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{
                  display: { xs: "none", md: "block" },
                  borderRadius: 1.5,
                  borderColor: "divider",
                }}
              >
                <Table size="small" aria-label="Active offices table">
                  <TableHead>
                    <TableRow sx={{ bgcolor: "action.hover" }}>
                      <TableCell scope="col">Office / Unit</TableCell>
                      <TableCell scope="col" align="right">
                        Active Personnel
                      </TableCell>
                      <TableCell scope="col" align="right">
                        Uploaded Versions
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {officeActivity.data.map((row) => (
                      <TableRow key={row.office ?? "__unspecified__"} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                            {row.office || "Unspecified Office"}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {row.active_personnel}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {row.uploaded_versions}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </Stack>
      </Paper>
    </Stack>
  );
}
