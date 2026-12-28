"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InsertDriveFileRoundedIcon from "@mui/icons-material/InsertDriveFileRounded";

import { ArchiveDocument } from "./types";
import CabinetMapView from "./CabinetMapView";
import DocumentCard from "./DocumentCard";
import DocumentListView from "./DocumentListView";
import DocumentsEmptyFolderState from "./DocumentsEmptyFolderState";

export interface DocumentsExplorerViewProps {
  viewMode: "grid" | "list" | "cabinet";
  filteredDocuments: ArchiveDocument[];
  selectedDoc: ArchiveDocument | null;
  isDeletedMode: boolean;
  isFilterActive: boolean;
  isLoading?: boolean;
  hasError?: boolean;
  mutatingDocIds?: Set<string | number>;
  onSelectDoc: (doc: ArchiveDocument | null) => void;
  onOpenPreview: (doc: ArchiveDocument) => void;
  onDocContextMenu: (event: React.MouseEvent<HTMLElement>, doc: ArchiveDocument) => void;
  onAskMayumi: (doc: ArchiveDocument) => void;
  onOpenUpload: () => void;
  onResetFilters: () => void;
}

export default function DocumentsExplorerView({
  viewMode,
  filteredDocuments,
  selectedDoc,
  isDeletedMode,
  isFilterActive,
  isLoading = false,
  hasError = false,
  mutatingDocIds,
  onSelectDoc,
  onOpenPreview,
  onDocContextMenu,
  onAskMayumi,
  onOpenUpload,
  onResetFilters,
}: DocumentsExplorerViewProps) {
  if (isLoading && filteredDocuments.length === 0) {
    return (
      <Box sx={{ flex: 1, minHeight: 0, overflowY: { xs: "visible", md: "auto" }, pr: { md: 0.75 }, pb: 4 }}>
        {viewMode === "list" ? (
          <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
            <Stack spacing={1.5}>
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={44} />
              ))}
            </Stack>
          </Paper>
        ) : viewMode === "cabinet" ? (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" },
              gap: 2,
            }}
          >
            {Array.from({ length: 4 }).map((_, idx) => (
              <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
                <Stack spacing={1.25}>
                  <Skeleton variant="text" width="40%" height={24} />
                  <Skeleton variant="rounded" height={68} />
                  <Skeleton variant="rounded" height={68} />
                </Stack>
              </Paper>
            ))}
          </Box>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "repeat(1, 1fr)",
                sm: "repeat(2, 1fr)",
                md: "repeat(auto-fill, minmax(280px, 1fr))",
              },
              gap: 2,
            }}
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 2, minHeight: 168 }}>
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                    <Skeleton variant="rounded" width={36} height={36} />
                    <Box sx={{ flex: 1 }}>
                      <Skeleton variant="text" width="80%" height={20} />
                      <Skeleton variant="text" width="45%" height={16} />
                    </Box>
                  </Stack>
                  <Skeleton variant="rounded" width={90} height={20} />
                  <Skeleton variant="text" width="60%" height={16} />
                </Stack>
              </Paper>
            ))}
          </Box>
        )}
      </Box>
    );
  }

  // Never stack an "empty" message underneath a fetch error alert
  if (hasError && filteredDocuments.length === 0) {
    return null;
  }

  if (filteredDocuments.length === 0) {
    return (
      <Box sx={{ flex: 1, minHeight: 0, overflowY: { xs: "visible", md: "auto" }, pb: 4 }}>
        <DocumentsEmptyFolderState
          isDeletedMode={isDeletedMode}
          isFilterActive={isFilterActive}
          onResetFilters={onResetFilters}
          onOpenUpload={onOpenUpload}
        />
      </Box>
    );
  }

  if (viewMode === "cabinet") {
    return (
      <CabinetMapView
        documents={filteredDocuments}
        selectedDocId={selectedDoc?.id}
        onSelectDoc={onSelectDoc}
        onOpenPreview={onOpenPreview}
      />
    );
  }

  return (
    <Box
      onClick={() => onSelectDoc(null)}
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: { xs: "visible", md: "auto" },
        pr: { md: 0.75 },
        pb: 4,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5, flexWrap: "wrap", gap: 1 }}>
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            color: "text.secondary",
            fontSize: "0.8rem",
            textTransform: "uppercase",
            letterSpacing: "0.04em",
            display: "flex",
            alignItems: "center",
            gap: 0.75,
          }}
        >
          <InsertDriveFileRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />
          {isDeletedMode ? "Retention Vault Records" : "Records"} ({filteredDocuments.length})
        </Typography>
      </Box>

      {viewMode === "grid" ? (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              xs: "repeat(1, 1fr)",
              sm: "repeat(2, 1fr)",
              md: "repeat(auto-fill, minmax(280px, 1fr))",
            },
            gap: 2,
          }}
        >
          {filteredDocuments.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              isSelected={selectedDoc?.id === doc.id}
              isMutating={Boolean(mutatingDocIds?.has(doc.id))}
              onSelect={() => onSelectDoc(doc)}
              onOpenPreview={() => {
                onSelectDoc(doc);
                onOpenPreview(doc);
              }}
              onContextMenu={onDocContextMenu}
            />
          ))}
        </Box>
      ) : (
        <DocumentListView
          documents={filteredDocuments}
          selectedDocId={selectedDoc?.id}
          mutatingDocIds={mutatingDocIds}
          onSelect={onSelectDoc}
          onOpenPreview={(doc) => {
            onSelectDoc(doc);
            onOpenPreview(doc);
          }}
          onAskAi={onAskMayumi}
          onContextMenu={onDocContextMenu}
        />
      )}
    </Box>
  );
}
