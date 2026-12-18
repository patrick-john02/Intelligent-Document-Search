"use client";

import React from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Skeleton from "@mui/material/Skeleton";

import { SearchViewLayout } from "./types";

export interface SmartSearchSkeletonProps {
  count?: number;
  layout?: SearchViewLayout;
}

export default function SmartSearchSkeleton({
  count = 4,
  layout = "split",
}: SmartSearchSkeletonProps) {
  if (layout === "split") {
    return (
      <Box
        aria-busy="true"
        aria-label="Loading search results"
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          borderRadius: 2,
          border: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
          overflow: "hidden",
          minHeight: { xs: "auto", md: 520 },
        }}
      >
        <Box
          sx={{
            width: { xs: "100%", md: 360, lg: 400 },
            borderRight: { xs: "none", md: "1px solid" },
            borderBottom: { xs: "1px solid", md: "none" },
            borderColor: "divider",
            p: 2,
          }}
        >
          <Stack spacing={2}>
            {Array.from({ length: 4 }).map((_, index) => (
              <Box key={index} sx={{ pb: 1.5, borderBottom: "1px solid", borderColor: "divider" }}>
                <Skeleton variant="text" width="45%" height={18} />
                <Skeleton variant="text" width="90%" height={22} />
                <Skeleton variant="text" width="75%" height={18} />
              </Box>
            ))}
          </Stack>
        </Box>
        <Box sx={{ flex: 1, p: { xs: 2, sm: 3 } }}>
          <Skeleton variant="text" width="35%" height={20} sx={{ mb: 1 }} />
          <Skeleton variant="text" width="75%" height={32} sx={{ mb: 2 }} />
          <Skeleton variant="rectangular" width="100%" height={72} sx={{ borderRadius: 1.5, mb: 2.5 }} />
          <Skeleton variant="rectangular" width="100%" height={120} sx={{ borderRadius: 1.5, mb: 2 }} />
          <Skeleton variant="text" width="60%" height={20} />
        </Box>
      </Box>
    );
  }

  return (
    <Stack spacing={2} sx={{ width: "100%" }} aria-busy="true" aria-label="Loading search results">
      {Array.from({ length: count }).map((_, index) => (
        <Card
          key={index}
          variant="outlined"
          sx={{
            borderRadius: 1.5,
            borderColor: "divider",
            bgcolor: "background.paper",
            width: "100%",
          }}
        >
          <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                mb: 1.25,
              }}
            >
              <Skeleton variant="text" width={160} height={20} />
              <Skeleton variant="rectangular" width={80} height={22} sx={{ borderRadius: 1 }} />
            </Box>
            <Skeleton variant="text" width="80%" height={28} sx={{ mb: 1 }} />
            <Skeleton variant="text" width="55%" height={20} sx={{ mb: 1.75 }} />
            <Skeleton variant="rectangular" width="100%" height={48} sx={{ borderRadius: 1, mb: 2 }} />
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                pt: 1.25,
                borderTop: "1px solid",
                borderColor: "divider",
              }}
            >
              <Skeleton variant="text" width={120} height={20} />
              <Box sx={{ display: "flex", gap: 1 }}>
                <Skeleton variant="rectangular" width={80} height={32} sx={{ borderRadius: 1 }} />
                <Skeleton variant="rectangular" width={96} height={32} sx={{ borderRadius: 1 }} />
              </Box>
            </Box>
          </CardContent>
        </Card>
      ))}
    </Stack>
  );
}
