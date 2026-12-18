"use client";

import React from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Skeleton from "@mui/material/Skeleton";
import Typography from "@mui/material/Typography";
import type { SvgIconComponent } from "@mui/icons-material";
import AdminPanelSettingsOutlinedIcon from "@mui/icons-material/AdminPanelSettingsOutlined";
import CheckCircleOutlineRoundedIcon from "@mui/icons-material/CheckCircleOutlineRounded";
import PeopleAltOutlinedIcon from "@mui/icons-material/PeopleAltOutlined";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";

import type { UserDirectoryKpis } from "./useUserManagement";

interface UserMetricsBarProps {
  kpis: UserDirectoryKpis;
  isLoading: boolean;
}

interface MetricCardItem {
  key: keyof UserDirectoryKpis;
  label: string;
  caption: string;
  color: string;
  Icon: SvgIconComponent;
}

const METRIC_CARDS: MetricCardItem[] = [
  {
    key: "total",
    label: "TOTAL ACCOUNTS",
    caption: "All registered personnel",
    color: "primary.main",
    Icon: PeopleAltOutlinedIcon,
  },
  {
    key: "active",
    label: "ACTIVE",
    caption: "Enabled for archive access",
    color: "success.main",
    Icon: CheckCircleOutlineRoundedIcon,
  },
  {
    key: "disabled",
    label: "DISABLED",
    caption: "Suspended or deactivated",
    color: "text.secondary",
    Icon: PersonOffOutlinedIcon,
  },
  {
    key: "adminOfficers",
    label: "ADMIN OFFICERS",
    caption: "Delegated directory admins",
    color: "info.main",
    Icon: AdminPanelSettingsOutlinedIcon,
  },
];

export default function UserMetricsBar({ kpis, isLoading }: UserMetricsBarProps) {
  return (
    <Box
      component="section"
      aria-label="User directory summary metrics"
      sx={{ mb: 2, flexShrink: 0 }}
    >
      <Grid container spacing={1.5}>
        {METRIC_CARDS.map(({ key, label, caption, color, Icon }) => (
          <Grid key={key} size={{ xs: 6, lg: 3 }}>
            <Card variant="outlined" sx={{ borderRadius: 2.5, height: "100%" }}>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, "&:last-child": { pb: { xs: 1.5, sm: 2 } } }}>
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 1,
                    mb: 0.75,
                  }}
                >
                  <Typography
                    variant="caption"
                    noWrap
                    sx={{ fontWeight: 700, color: "text.secondary", fontSize: "0.7rem" }}
                  >
                    {label}
                  </Typography>
                  <Icon fontSize="small" sx={{ color, flexShrink: 0 }} aria-hidden="true" />
                </Box>
                <Typography
                  variant="h5"
                  component="p"
                  sx={{ fontWeight: 800, lineHeight: 1.15, fontVariantNumeric: "tabular-nums" }}
                >
                  {isLoading ? <Skeleton width={48} /> : kpis[key].toLocaleString()}
                </Typography>
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ display: "block", color: "text.secondary", mt: 0.5, fontSize: "0.72rem" }}
                >
                  {caption}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  );
}
