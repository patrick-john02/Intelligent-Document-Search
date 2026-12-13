"use client";

import React, { useMemo } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import { ArchiveDocument } from "./types";
import { formatOrderNo } from "./documentsUtils";

interface CabinetMapViewProps {
  documents: ArchiveDocument[];
  selectedDocId?: string | number | null;
  onSelectDoc: (doc: ArchiveDocument | null) => void;
}

const DEFAULT_CABINETS = ["Cabinet A", "Cabinet B", "Cabinet C", "Cabinet D"];

export default function CabinetMapView({
  documents,
  selectedDocId,
  onSelectDoc,
}: CabinetMapViewProps) {
  const cabinets = useMemo(() => {
    const discovered = Array.from(
      new Set(documents.map((d) => d.cabinet.trim()).filter(Boolean))
    );
    const merged = Array.from(new Set([...DEFAULT_CABINETS, ...discovered]));
    return merged;
  }, [documents]);

  return (
    <Box
      onClick={() => onSelectDoc(null)}
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
        gap: 2,
        width: "100%",
        overflowY: "auto",
        pr: 0.5,
      }}
    >
      {cabinets.map((cabinetName) => {
        const cabinetDocs = documents.filter((d) => d.cabinet === cabinetName);

        return (
          <Paper
            key={cabinetName}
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
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1.5 }}>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  {cabinetName}
                </Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  Physical Storage Unit
                </Typography>
              </Box>

              <Chip
                label={`${cabinetDocs.length} ${cabinetDocs.length === 1 ? "Document" : "Documents"}`}
                size="small"
                color={cabinetDocs.length > 0 ? "primary" : "default"}
                variant={cabinetDocs.length > 0 ? "filled" : "outlined"}
                sx={{ height: 22, fontSize: "0.72rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Box>

            <Divider sx={{ mb: 1.5 }} />

            <Stack spacing={1.5} sx={{ flexGrow: 1 }}>
              {cabinetDocs.length > 0 ? (
                cabinetDocs.map((doc) => {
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
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.85rem", color: "text.primary", mb: 0.25 }}>
                        {doc.title}
                      </Typography>

                      {metaParts.length > 0 && (
                        <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, display: "block", mb: 1 }}>
                          {metaParts.join(" · ")}
                        </Typography>
                      )}

                      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 1 }}>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: "primary.main" }}>
                          {[doc.shelf, doc.folder].filter(Boolean).join(" · ") || doc.shelfLocation}
                        </Typography>

                        <Button
                          size="small"
                          variant="outlined"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDoc(doc);
                          }}
                          sx={{ fontSize: "0.72rem", py: 0.25, px: 1 }}
                        >
                          Select Record
                        </Button>
                      </Box>
                    </Paper>
                  );
                })
              ) : (
                <Box
                  sx={{
                    p: 3,
                    textAlign: "center",
                    border: "1px dashed",
                    borderColor: "divider",
                    borderRadius: 1.5,
                    my: "auto",
                  }}
                >
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                    No documents currently filed in {cabinetName}.
                  </Typography>
                </Box>
              )}
            </Stack>
          </Paper>
        );
      })}
    </Box>
  );
}
