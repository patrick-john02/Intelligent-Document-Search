"use client";

import React, { useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import CircularProgress from "@mui/material/CircularProgress";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import { alpha } from "@mui/material/styles";

import type { MentionableDocument } from "@/lib/chatApi";

export type { MentionableDocument };

interface DocumentMentionDropdownProps {
  open: boolean;
  query: string;
  docs: MentionableDocument[];
  loading: boolean;
  selectedIndex: number;
  selectedDocIds?: number[];
  maxTargetsReached?: boolean;
  onSelect: (doc: MentionableDocument) => void;
}

const getClearanceChipColor = (
  clearance: string
): "success" | "info" | "warning" | "error" | "default" => {
  const level = clearance.toLowerCase();
  if (level === "public") return "success";
  if (level === "internal") return "info";
  if (level === "confidential") return "warning";
  if (level === "secret" || level === "top_secret" || level === "restricted") return "error";
  return "default";
};

const formatDocType = (docType: string | null): string | null => {
  if (!docType || docType === "unknown") return null;
  return docType.replace(/_/g, " ");
};

export default function DocumentMentionDropdown({
  open,
  query,
  docs,
  loading,
  selectedIndex,
  selectedDocIds = [],
  maxTargetsReached = false,
  onSelect,
}: DocumentMentionDropdownProps) {
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[selectedIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, selectedIndex]);

  if (!open) return null;

  return (
    <Paper
      elevation={8}
      variant="elevation"
      sx={{
        position: "absolute",
        bottom: "100%",
        left: 0,
        right: 0,
        mb: 1,
        borderRadius: 2,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        boxShadow: "0 12px 32px rgba(0, 0, 0, 0.16)",
        zIndex: 1300,
        overflow: "hidden",
        maxHeight: { xs: "min(240px, 42dvh)", sm: 340 },
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Header */}
      <Box
        sx={{
          px: 1.5,
          py: 1,
          borderBottom: "1px solid",
          borderColor: "divider",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 700,
              color: "text.secondary",
              fontSize: "0.7rem",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Target a document
          </Typography>
          {loading && <CircularProgress size={12} />}
        </Stack>

        {maxTargetsReached && (
          <Typography variant="caption" sx={{ color: "warning.main", fontWeight: 600, fontSize: "0.7rem" }}>
            Max 3 documents selected
          </Typography>
        )}
      </Box>

      {/* Results */}
      <List
        dense
        role="listbox"
        aria-label="Targetable documents"
        sx={{ p: 0.75, overflowY: "auto", flexGrow: 1 }}
      >
        {docs.length > 0 ? (
          docs.map((doc, idx) => {
            const isHighlighted = idx === selectedIndex;
            const isAlreadySelected = selectedDocIds.includes(doc.id);
            const isDisabled = isAlreadySelected || maxTargetsReached;
            const docTypeLabel = formatDocType(doc.docType);
            const showFileName =
              doc.fileName && doc.fileName.toLowerCase() !== doc.title.toLowerCase();

            return (
              <ListItem key={doc.id} disablePadding sx={{ mb: 0.5 }}>
                <ListItemButton
                  ref={(node) => {
                    itemRefs.current[idx] = node;
                  }}
                  id={`mention-option-${doc.id}`}
                  role="option"
                  aria-selected={isHighlighted}
                  selected={isHighlighted}
                  disabled={isDisabled}
                  // Prevent blur on click so typing focus stays inside the composer.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    if (!isDisabled) onSelect(doc);
                  }}
                  sx={{
                    borderRadius: 1.5,
                    px: 1.25,
                    py: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 0.5,
                    "&.Mui-selected": {
                      bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
                      "&:hover": { bgcolor: (theme) => alpha(theme.palette.primary.main, 0.14) },
                    },
                  }}
                >
                  {/* Row 1: Title + Clearance / Selected state */}
                  <Box
                    sx={{
                      width: "100%",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      flexWrap: { xs: "wrap", sm: "nowrap" },
                      gap: 0.75,
                    }}
                  >
                    <Stack direction="row" spacing={0.85} sx={{ alignItems: "flex-start", minWidth: 0, flex: "1 1 180px" }}>
                      <DescriptionOutlinedIcon
                        sx={{
                          fontSize: 16,
                          mt: "2px",
                          flexShrink: 0,
                          color: isHighlighted ? "primary.main" : "text.secondary",
                        }}
                      />
                      <Typography
                        variant="subtitle2"
                        sx={{
                          fontWeight: 700,
                          fontSize: "0.84rem",
                          lineHeight: 1.35,
                          color: isHighlighted ? "primary.main" : "text.primary",
                          overflowWrap: "anywhere",
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {doc.title}
                      </Typography>
                    </Stack>

                    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", flexShrink: 0 }}>
                      {isAlreadySelected && (
                        <Chip
                          icon={<CheckRoundedIcon sx={{ fontSize: "13px !important" }} />}
                          label="Selected"
                          size="small"
                          color="primary"
                          variant="outlined"
                          sx={{ height: 20, fontSize: "0.66rem", fontWeight: 600 }}
                        />
                      )}
                      <Chip
                        label={doc.clearance.replace(/_/g, " ")}
                        size="small"
                        color={getClearanceChipColor(doc.clearance)}
                        variant="outlined"
                        sx={{
                          height: 20,
                          fontSize: "0.64rem",
                          fontWeight: 600,
                          textTransform: "capitalize",
                        }}
                      />
                    </Stack>
                  </Box>

                  {/* Row 2: Compact secondary metadata */}
                  <Stack
                    direction="row"
                    spacing={0.75}
                    useFlexGap
                    sx={{
                      pl: { xs: 0, sm: 3 },
                      width: "100%",
                      flexWrap: "wrap",
                      alignItems: "center",
                      color: "text.secondary",
                    }}
                  >
                    {docTypeLabel && (
                      <Typography variant="caption" sx={{ fontSize: "0.72rem", textTransform: "capitalize" }}>
                        {docTypeLabel}
                      </Typography>
                    )}
                    {doc.seriesYear && (
                      <Typography variant="caption" sx={{ fontSize: "0.72rem" }}>
                        {docTypeLabel ? `· ${doc.seriesYear}` : String(doc.seriesYear)}
                      </Typography>
                    )}
                    {doc.shelfLocation && (
                      <Stack direction="row" spacing={0.35} sx={{ alignItems: "center", minWidth: 0 }}>
                        {(docTypeLabel || doc.seriesYear) && (
                          <Typography variant="caption" sx={{ fontSize: "0.72rem" }}>
                            ·
                          </Typography>
                        )}
                        <PlaceOutlinedIcon sx={{ fontSize: 13, color: "text.secondary", flexShrink: 0 }} />
                        <Typography variant="caption" noWrap sx={{ fontSize: "0.72rem", maxWidth: 180 }}>
                          {doc.shelfLocation}
                        </Typography>
                      </Stack>
                    )}
                    {showFileName && (
                      <Typography
                        variant="caption"
                        noWrap
                        sx={{ fontSize: "0.7rem", color: "text.disabled", maxWidth: 220 }}
                      >
                        {docTypeLabel || doc.seriesYear || doc.shelfLocation ? `· ${doc.fileName}` : doc.fileName}
                      </Typography>
                    )}
                  </Stack>
                </ListItemButton>
              </ListItem>
            );
          })
        ) : (
          <Box sx={{ p: 2, textAlign: "center" }}>
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              {loading
                ? "Searching your documents…"
                : query
                ? `No indexed documents match "@${query}"`
                : "No indexed documents you can access yet"}
            </Typography>
          </Box>
        )}
      </List>

      {/* Footer Helper */}
      <Box
        sx={{
          display: { xs: "none", sm: "block" },
          px: 1.5,
          py: 0.75,
          borderTop: "1px solid",
          borderColor: "divider",
          bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(255, 255, 255, 0.02)" : "rgba(15, 23, 42, 0.02)"),
        }}
      >
        <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.68rem" }}>
          Use <b>↑ ↓</b> to navigate, <b>Enter</b> to select, <b>Esc</b> to close · up to 3 documents
        </Typography>
      </Box>
    </Paper>
  );
}
