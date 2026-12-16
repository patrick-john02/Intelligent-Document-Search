"use client";

import React from "react";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { RecentCitation } from "@/lib/dashboardApi";
import { formatDashboardTimestamp } from "./dateUtils";

interface RecentCitationsCardProps {
  citations: RecentCitation[];
  isLoading: boolean;
  error: string | null;
  previewingDocId: number | null;
  onRetry: () => void;
  onPreviewDocument: (documentId: number) => void;
}

export default function RecentCitationsCard({
  citations,
  isLoading,
  error,
  previewingDocId,
  onRetry,
  onPreviewDocument,
}: RecentCitationsCardProps) {
  return (
    <Card variant="outlined" sx={{ borderRadius: 2.5 }}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            mb: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }}>
            <AutoAwesomeOutlinedIcon fontSize="small" sx={{ color: "primary.main" }} aria-hidden="true" />
            <Typography component="h2" variant="subtitle2" sx={{ fontWeight: 800 }}>
              Verified AI Citations
            </Typography>
          </Box>
          <Button
            component={Link}
            href="/chat"
            size="small"
            sx={{ textTransform: "none", fontWeight: 700, flexShrink: 0 }}
          >
            Open Chat
          </Button>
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
          <Stack spacing={1.5}>
            {[1, 2, 3].map((item) => (
              <Box
                key={item}
                sx={{
                  p: 1.5,
                  borderRadius: 2,
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Skeleton variant="text" width="80%" height={20} />
                <Skeleton variant="text" width="50%" height={16} />
              </Box>
            ))}
          </Stack>
        ) : citations.length === 0 ? (
          <Box
            sx={{
              py: 3.5,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              border: "1px dashed",
              borderColor: "divider",
            }}
          >
            <AutoAwesomeOutlinedIcon
              sx={{ fontSize: 30, color: "text.disabled", mb: 0.75 }}
              aria-hidden="true"
            />
            <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
              No verified AI citations yet
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 1.5 }}>
              Sources cited by the AI assistant during your conversations will appear here.
            </Typography>
            <Button
              component={Link}
              href="/chat"
              size="small"
              variant="outlined"
              sx={{ textTransform: "none", borderRadius: 1.5 }}
            >
              Ask AI Assistant
            </Button>
          </Box>
        ) : (
          <Stack spacing={1.5}>
            {citations.map((cit) => {
              const timestamp = formatDashboardTimestamp(cit.created_at);
              const isPreviewing = previewingDocId === cit.document_id;

              return (
                <Box
                  key={cit.id}
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    bgcolor: "action.hover",
                    border: "1px solid",
                    borderColor: "divider",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75, mb: 1 }}>
                    <DescriptionOutlinedIcon
                      sx={{ fontSize: 16, color: "primary.main", mt: 0.25, flexShrink: 0 }}
                      aria-hidden="true"
                    />
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, color: "text.primary", overflowWrap: "anywhere" }}
                    >
                      {cit.title || `Document #${cit.document_id}`}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 1,
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={0.75}
                      sx={{ alignItems: "center", flexWrap: "wrap" }}
                    >
                      {cit.page_number !== null && (
                        <Chip
                          label={`Page ${cit.page_number}`}
                          size="small"
                          color="primary"
                          variant="outlined"
                          sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700 }}
                        />
                      )}
                      {timestamp && (
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          {timestamp}
                        </Typography>
                      )}
                    </Stack>

                    <Button
                      size="small"
                      variant="text"
                      disabled={isPreviewing}
                      startIcon={
                        isPreviewing ? (
                          <CircularProgress size={14} color="inherit" />
                        ) : (
                          <VisibilityOutlinedIcon fontSize="small" />
                        )
                      }
                      onClick={() => onPreviewDocument(cit.document_id)}
                      sx={{
                        textTransform: "none",
                        fontSize: "0.75rem",
                        minHeight: 30,
                        px: 1,
                      }}
                    >
                      {isPreviewing ? "Opening..." : "Preview"}
                    </Button>
                  </Box>
                </Box>
              );
            })}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}
