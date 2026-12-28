"use client";

import React, { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { BarChart } from "@mui/x-charts/BarChart";

import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import FilterAltOffRoundedIcon from "@mui/icons-material/FilterAltOffRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import {
  type AnalyticsSectionState,
  type OfficeAnalyticsRow,
  type OfficeSortKey,
  exportOfficeAnalyticsCsv,
} from "./useAdminAnalytics";

interface OfficeAnalyticsSectionProps {
  section: AnalyticsSectionState<OfficeAnalyticsRow[]>;
  allOfficeRows: OfficeAnalyticsRow[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortKey: OfficeSortKey;
  onSortChange: (value: OfficeSortKey) => void;
  onRetry: () => void;
}

function truncateLabel(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

export default function OfficeAnalyticsSection({
  section,
  allOfficeRows,
  searchQuery,
  onSearchChange,
  sortKey,
  onSortChange,
  onRetry,
}: OfficeAnalyticsSectionProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const palette = theme.vars ? theme.vars.palette : theme.palette;

  const topOfficesForChart = useMemo(
    () =>
      [...allOfficeRows]
        .sort((a, b) => b.uploadedVersions - a.uploadedVersions)
        .slice(0, 7),
    [allOfficeRows]
  );

  const maxUploads = useMemo(
    () => allOfficeRows.reduce((max, row) => Math.max(max, row.uploadedVersions), 0),
    [allOfficeRows]
  );

  const chartYAxis = useMemo(
    () => [
      {
        scaleType: "band" as const,
        data: topOfficesForChart.map((row) => truncateLabel(row.officeLabel, 18)),
        width: 128,
      },
    ],
    [topOfficesForChart]
  );

  const chartSeries = useMemo(
    () => [
      {
        id: "office-uploads",
        label: "Uploaded Versions",
        data: topOfficesForChart.map((row) => row.uploadedVersions),
      },
    ],
    [topOfficesForChart]
  );

  const chartColors = useMemo(() => [palette.primary.main], [palette.primary.main]);

  return (
    <Paper
      component="section"
      aria-label="Office adoption and upload productivity"
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.5 },
        borderRadius: 2,
        borderColor: "divider",
        bgcolor: "background.paper",
      }}
    >
      {/* Header & Controls */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "flex-start", md: "center" },
          gap: 1.5,
          mb: 2,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
            Office Adoption &amp; Upload Productivity
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Active personnel, visible uploaded versions, and uploads per active staff across offices
          </Typography>
        </Box>

        <Stack
          direction={{ xs: "column", sm: "row" }}
          spacing={1}
          sx={{ width: { xs: "100%", md: "auto" }, alignItems: { xs: "stretch", sm: "center" } }}
        >
          <TextField
            size="small"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter offices..."
            slotProps={{
              htmlInput: { "aria-label": "Filter offices by name" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon sx={{ fontSize: 17, color: "text.secondary" }} />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear office search"
                      onClick={() => onSearchChange("")}
                    >
                      <ClearRoundedIcon sx={{ fontSize: 15 }} />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
            sx={{
              minWidth: { sm: 185 },
              "& .MuiOutlinedInput-root": {
                borderRadius: 1.5,
                fontSize: "0.8rem",
                height: 34,
                bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
              },
            }}
          />

          <FormControl size="small" sx={{ minWidth: 165 }}>
            <Select
              value={sortKey}
              onChange={(e) => onSortChange(e.target.value as OfficeSortKey)}
              inputProps={{ "aria-label": "Sort offices by metric" }}
              sx={{ borderRadius: 1.5, fontSize: "0.8rem", height: 34 }}
            >
              <MenuItem value="uploads" sx={{ fontSize: "0.8rem" }}>
                Sort: Most Uploads
              </MenuItem>
              <MenuItem value="personnel" sx={{ fontSize: "0.8rem" }}>
                Sort: Active Staff
              </MenuItem>
              <MenuItem value="uploadsPerStaff" sx={{ fontSize: "0.8rem" }}>
                Sort: Uploads / Staff
              </MenuItem>
              <MenuItem value="office" sx={{ fontSize: "0.8rem" }}>
                Sort: Office Name (A–Z)
              </MenuItem>
            </Select>
          </FormControl>

          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={section.data.length === 0 || section.isLoading}
            onClick={() => exportOfficeAnalyticsCsv(section.data)}
            startIcon={<DownloadOutlinedIcon sx={{ fontSize: 15 }} />}
            sx={{ borderColor: "divider", color: "text.secondary", height: 34, fontSize: "0.75rem" }}
          >
            CSV
          </Button>
        </Stack>
      </Box>

      {/* Error */}
      {section.error && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 2 }}
          action={
            <Button
              color="inherit"
              size="small"
              startIcon={<RefreshRoundedIcon fontSize="small" />}
              onClick={onRetry}
            >
              Retry
            </Button>
          }
        >
          {section.error}
        </Alert>
      )}

      {/* Loading */}
      {section.isLoading && allOfficeRows.length === 0 ? (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Skeleton variant="rounded" height={260} />
          </Grid>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Stack spacing={1.25}>
              {Array.from({ length: 5 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={42} />
              ))}
            </Stack>
          </Grid>
        </Grid>
      ) : section.error && allOfficeRows.length === 0 ? null : allOfficeRows.length === 0 ? (
        <Box
          sx={{
            py: 5,
            px: 2,
            textAlign: "center",
            borderRadius: 2,
            border: "1px dashed",
            borderColor: "divider",
          }}
        >
          <BusinessOutlinedIcon
            sx={{ fontSize: 36, color: "text.disabled", mb: 1 }}
            aria-hidden="true"
          />
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
            No office activity recorded yet
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Office totals will appear once personnel and document versions are linked to offices.
          </Typography>
        </Box>
      ) : (
        <Grid container spacing={2.5} sx={{ alignItems: "stretch" }}>
          {/* Comparative Horizontal Bar Chart */}
          <Grid size={{ xs: 12, lg: 5 }} sx={{ minWidth: 0 }}>
            <Paper
              variant="outlined"
              sx={{
                p: 2,
                borderRadius: 1.5,
                height: "100%",
                bgcolor: "background.default",
                borderColor: "divider",
              }}
            >
              <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary", display: "block", mb: 1 }}>
                TOP OFFICES BY UPLOADED VERSIONS
              </Typography>
              {topOfficesForChart.every((o) => o.uploadedVersions === 0) ? (
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  No uploaded versions attributed to offices yet.
                </Typography>
              ) : (
                <Box sx={{ width: "100%", minWidth: 0, overflow: "hidden" }}>
                  <BarChart
                    layout="horizontal"
                    borderRadius={5}
                    colors={chartColors}
                    yAxis={chartYAxis}
                    series={chartSeries}
                    height={Math.max(210, topOfficesForChart.length * 36 + 36)}
                    margin={{ left: 0, right: 16, top: 8, bottom: 24 }}
                    grid={{ vertical: true }}
                    hideLegend
                  />
                </Box>
              )}
            </Paper>
          </Grid>

          {/* Searchable, Sortable Table / Cards */}
          <Grid size={{ xs: 12, lg: 7 }} sx={{ minWidth: 0 }}>
            {section.data.length === 0 ? (
              <Paper
                variant="outlined"
                sx={{ p: 4, textAlign: "center", borderRadius: 1.5, borderColor: "divider" }}
              >
                <FilterAltOffRoundedIcon sx={{ fontSize: 34, color: "text.disabled", mb: 0.75 }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  No matching offices
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 1.5 }}>
                  No offices match &ldquo;{searchQuery}&rdquo;.
                </Typography>
                <Button size="small" variant="outlined" onClick={() => onSearchChange("")}>
                  Clear Search
                </Button>
              </Paper>
            ) : isMobile ? (
              <Stack spacing={1.25} role="list" aria-label="Office productivity breakdown">
                {section.data.map((row) => (
                  <Paper
                    key={row.key}
                    role="listitem"
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: 1.5 }}
                  >
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                      {row.officeLabel}
                    </Typography>
                    <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: "wrap", mb: 0.75 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        Staff:{" "}
                        <Box component="strong" sx={{ color: "text.primary" }}>
                          {row.activePersonnel.toLocaleString()}
                        </Box>
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        Uploads:{" "}
                        <Box component="strong" sx={{ color: "text.primary" }}>
                          {row.uploadedVersions.toLocaleString()} ({row.uploadSharePercent}%)
                        </Box>
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        Uploads/Staff:{" "}
                        <Box component="strong" sx={{ color: "text.primary" }}>
                          {row.uploadsPerStaff !== null ? row.uploadsPerStaff.toFixed(2) : "—"}
                        </Box>
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={maxUploads > 0 ? Math.round((row.uploadedVersions * 100) / maxUploads) : 0}
                      aria-label={`${row.officeLabel}: ${row.uploadedVersions} uploads`}
                      sx={{ height: 5, borderRadius: 99 }}
                    />
                  </Paper>
                ))}
              </Stack>
            ) : (
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{ borderRadius: 1.5, borderColor: "divider", maxHeight: 340 }}
              >
                <Table size="small" stickyHeader aria-label="Office adoption and productivity table">
                  <TableHead>
                    <TableRow>
                      <TableCell scope="col">Office</TableCell>
                      <TableCell scope="col" align="right">
                        Active Staff
                      </TableCell>
                      <TableCell scope="col" align="right">
                        Uploads
                      </TableCell>
                      <TableCell scope="col" align="right">
                        Uploads / Staff
                      </TableCell>
                      <TableCell scope="col" align="right">
                        Share
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {section.data.map((row) => (
                      <TableRow key={row.key} hover>
                        <TableCell sx={{ fontWeight: 600, maxWidth: 220 }}>
                          <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: "0.82rem" }}>
                            {row.officeLabel}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">{row.activePersonnel.toLocaleString()}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700 }}>
                          {row.uploadedVersions.toLocaleString()}
                        </TableCell>
                        <TableCell align="right">
                          {row.uploadsPerStaff !== null ? row.uploadsPerStaff.toFixed(2) : "—"}
                        </TableCell>
                        <TableCell align="right" sx={{ color: "text.secondary" }}>
                          {row.uploadSharePercent}%
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Grid>
        </Grid>
      )}
    </Paper>
  );
}
