"use client";

import React, { useMemo } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import LinearProgress from "@mui/material/LinearProgress";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import BusinessOutlinedIcon from "@mui/icons-material/BusinessOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import type { OfficeActivity } from "@/lib/adminDashboardApi";

interface AdminOfficeActivityCardProps {
  offices: OfficeActivity[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
}

export default function AdminOfficeActivityCard({
  offices,
  isLoading,
  error,
  onRetry,
}: AdminOfficeActivityCardProps) {
  const maxUploads = useMemo(
    () => offices.reduce((max, item) => Math.max(max, item.uploaded_versions), 0),
    [offices]
  );

  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box sx={{ mb: 2 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 800 }}>
            Office Activity
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Active personnel and visible uploaded versions grouped by current office
          </Typography>
        </Box>

        {error && (
          <Alert
            severity="error"
            sx={{ mb: 2, borderRadius: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                startIcon={<RefreshRoundedIcon fontSize="small" />}
                onClick={onRetry}
                sx={{ textTransform: "none", fontWeight: 600 }}
              >
                Retry
              </Button>
            }
          >
            {error}
          </Alert>
        )}

        {isLoading ? (
          <Stack spacing={1.25}>
            {[1, 2, 3].map((item) => (
              <Paper key={item} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                <Skeleton width="55%" height={20} />
                <Skeleton width="80%" height={16} sx={{ mt: 0.75 }} />
              </Paper>
            ))}
          </Stack>
        ) : offices.length === 0 ? (
          <Box
            sx={{
              py: 4,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <BusinessOutlinedIcon
              sx={{ fontSize: 32, color: "text.disabled", mb: 0.75 }}
              aria-hidden="true"
            />
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No office activity recorded yet
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              Totals will appear once personnel and document uploads are associated with offices.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.25}>
            {offices.map((item) => {
              const officeLabel = item.office?.trim() || "Unassigned Office";
              const progressValue =
                maxUploads > 0 ? Math.round((item.uploaded_versions * 100) / maxUploads) : 0;

              return (
                <Paper
                  key={item.office ?? "__unassigned__"}
                  variant="outlined"
                  sx={{ p: 1.5, borderRadius: 2 }}
                >
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    sx={{
                      justifyContent: "space-between",
                      alignItems: { xs: "flex-start", sm: "center" },
                      gap: 0.75,
                      mb: 1,
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, color: "text.primary", overflowWrap: "anywhere" }}
                    >
                      {officeLabel}
                    </Typography>

                    <Stack direction="row" spacing={1.5} sx={{ flexShrink: 0, flexWrap: "wrap" }}>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                        <PeopleAltOutlinedIcon
                          sx={{ fontSize: 15, color: "info.main" }}
                          aria-hidden="true"
                        />
                        <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>
                          {item.active_personnel.toLocaleString()} staff
                        </Typography>
                      </Stack>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                        <CloudUploadOutlinedIcon
                          sx={{ fontSize: 15, color: "primary.main" }}
                          aria-hidden="true"
                        />
                        <Typography variant="caption" sx={{ color: "text.primary", fontWeight: 700 }}>
                          {item.uploaded_versions.toLocaleString()} uploads
                        </Typography>
                      </Stack>
                    </Stack>
                  </Stack>

                  <LinearProgress
                    variant="determinate"
                    value={progressValue}
                    aria-label={`${officeLabel}: ${item.uploaded_versions} uploaded versions`}
                    sx={{ height: 6, borderRadius: 99 }}
                  />
                </Paper>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
