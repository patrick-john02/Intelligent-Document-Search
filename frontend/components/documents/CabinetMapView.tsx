"use client";

import React, { useMemo } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { ArchiveDocument } from "./types";
import { formatOrderNo, getClearanceChipColor } from "./documentsUtils";

interface CabinetMapViewProps {
  documents: ArchiveDocument[];
  selectedDocId?: string | number | null;
  onSelectDoc: (doc: ArchiveDocument | null) => void;
  onOpenPreview?: (doc: ArchiveDocument) => void;
}

const UNASSIGNED_KEY = "__UNASSIGNED__";

export default function CabinetMapView({
  documents,
  selectedDocId,
  onSelectDoc,
  onOpenPreview,
}: CabinetMapViewProps) {
  const cabinetGroups = useMemo(() => {
    const map = new Map<string, ArchiveDocument[]>();
    const unassigned: ArchiveDocument[] = [];

    documents.forEach((doc) => {
      const cab = doc.cabinet.trim();
      if (!cab) {
        unassigned.push(doc);
        return;
      }
      const list = map.get(cab) ?? [];
      list.push(doc);
      map.set(cab, list);
    });

    const sorted = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, docs]) => ({ key: name, title: name, subtitle: "Physical Storage Unit", docs }));

    if (unassigned.length > 0) {
      sorted.push({
        key: UNASSIGNED_KEY,
        title: "Unassigned Location",
        subtitle: "Records without parsed cabinet coordinates",
        docs: unassigned,
      });
    }

    return sorted;
  }, [documents]);

  return (
    <Box
      onClick={() => onSelectDoc(null)}
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
        gap: 2,
        width: "100%",
        overflowY: { xs: "visible", md: "auto" },
        pr: { md: 0.5 },
        pb: 4,
      }}
    >
      {cabinetGroups.map((group) => (
        <Paper
          key={group.key}
          variant="outlined"
          sx={{
            p: 2,
            borderRadius: 1.5,
            bgcolor: "background.paper",
            borderColor: "divider",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, mb: 1.5 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" noWrap sx={{ fontWeight: 800 }}>
                {group.title}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                {group.subtitle}
              </Typography>
            </Box>

            <Chip
              label={`${group.docs.length} ${group.docs.length === 1 ? "Document" : "Documents"}`}
              size="small"
              color="primary"
              variant="filled"
              sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700, borderRadius: 1, flexShrink: 0 }}
            />
          </Box>

          <Divider sx={{ mb: 1.5 }} />

          <Stack spacing={1.5} sx={{ flexGrow: 1 }}>
            {group.docs.map((doc) => {
              const isSelected = selectedDocId === doc.id;
              const displayOrderNo = formatOrderNo(doc.orderNo);
              const metaParts = [
                displayOrderNo ? `Order: ${displayOrderNo}` : "",
                doc.seriesYear ? `Series ${doc.seriesYear}` : "",
                doc.category,
              ].filter(Boolean);

              return (
                <Paper
                  key={doc.id}
                  variant="outlined"
                  sx={{
                    p: 1.5,
                    borderRadius: 1.5,
                    bgcolor: isSelected ? "action.selected" : "action.hover",
                    borderColor: isSelected ? "primary.main" : "divider",
                    borderLeft: isSelected ? "3px solid" : "1px solid",
                    borderLeftColor: isSelected ? "primary.main" : "divider",
                    transition: "border-color 0.15s ease",
                    "&:hover": { borderColor: "primary.main" },
                  }}
                >
                  <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start", justifyContent: "space-between", mb: 0.25 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.85rem", color: "text.primary" }}>
                      {doc.title}
                    </Typography>
                    <Chip
                      label={doc.clearance}
                      size="small"
                      color={getClearanceChipColor(doc.clearance)}
                      variant="outlined"
                      sx={{ height: 18, fontSize: "0.64rem", fontWeight: 700, borderRadius: 1, flexShrink: 0 }}
                    />
                  </Stack>

                  {metaParts.length > 0 && (
                    <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, display: "block", mb: 1 }}>
                      {metaParts.join(" · ")}
                    </Typography>
                  )}

                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
                      {[doc.shelf, doc.folder].filter(Boolean).join(" · ") || doc.shelfLocation || "Location not specified"}
                    </Typography>

                    <Stack direction="row" spacing={0.75}>
                      {onOpenPreview && (
                        <Button
                          size="small"
                          variant="text"
                          startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 15 }} />}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDoc(doc);
                            onOpenPreview(doc);
                          }}
                          sx={{ fontSize: "0.72rem", py: 0.25, px: 1 }}
                        >
                          Preview
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant={isSelected ? "contained" : "outlined"}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDoc(doc);
                        }}
                        sx={{ fontSize: "0.72rem", py: 0.25, px: 1 }}
                      >
                        {isSelected ? "Selected" : "Inspect"}
                      </Button>
                    </Stack>
                  </Box>
                </Paper>
              );
            })}
          </Stack>
        </Paper>
      ))}
    </Box>
  );
}
